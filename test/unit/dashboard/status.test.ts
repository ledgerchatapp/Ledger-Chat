/**
 * lib/dashboard/status.ts: the live status board. Every tile has a word for its state and a tone for
 * its sign; nothing is "working" that was not read; failures say when the next try is and how old
 * the last value is; the wallet's reads are paused, not failed, while it is closed.
 */
import { describe, expect, it } from 'vitest';
import { boardSummary, phraseText, statusTiles, type BoardInput } from '@/lib/dashboard/status';
import type { LiveState } from '@/lib/dashboard/live';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const idle = { status: 'idle', failures: 0 } as LiveState<never>;
const live = <T,>(value: T, okAt = NOW - 2000): LiveState<T> => ({ status: 'live', value, okAt, failures: 0 });

function base(over: Partial<BoardInput> = {}): BoardInput {
  return {
    now: NOW, online: true,
    service: live({ overall: 'operational', maintenance: false, commit: 'abc', checkedAt: NOW }),
    identity: live({ required: true, verified: true, method: 'zkpassport', since: NOW, name: 'Ana G.', needsName: false }),
    phase: 'ready', walletOpen: true, busy: false,
    node: live({ blockNumber: 31205, provenBlockNumber: 31181 }), notes: live(NOW - 12_000, NOW - 12_000), fee: live(1), mainnet: true, feeEnough: true,
    ...over,
  };
}
const tile = (i: BoardInput, id: string) => statusTiles(i).find((x) => x.id === id)!;
const en = (k: string, v?: Record<string, string | number>) => (v ? k.replace(/\{(\w+)\}/g, (_, x) => String(v[x])) : k);

describe('status board', () => {
  it('all seven tiles, each with a word, when everything works', () => {
    const tiles = statusTiles(base());
    expect(tiles.map((x) => x.id)).toEqual(['service', 'account', 'wallet', 'node', 'notes', 'fee', 'device']);
    for (const x of tiles) expect(x.state.key.length).toBeGreaterThan(0);
    expect(boardSummary(tiles).key).toBe('All working');
    expect(phraseText(en, tile(base(), 'node').state)).toBe(`Block ${(31205).toLocaleString()}`);
    expect(tile(base(), 'node').detail!.map((p) => phraseText(en, p))).toEqual([`proven ${(31181).toLocaleString()}`, 'read just now']);
    expect(phraseText(en, tile(base(), 'notes').detail![0])).toBe('12 s ago');
  });

  it('gold only for ZKPassport; a checked document or no verification is not gold', () => {
    expect(tile(base(), 'account').tone).toBe('id');
    expect(tile(base({ identity: live({ required: true, verified: true, method: 'chip', since: null, name: null, needsName: false }) }), 'account')).toMatchObject({ tone: 'wait', state: { key: 'Document checked' } });
    expect(tile(base({ identity: live({ required: true, verified: false, method: null, since: null, name: null, needsName: false }) }), 'account')).toMatchObject({ tone: 'wait', state: { key: 'Not verified' } });
  });

  it('nothing is called working before it is read', () => {
    const i = base({ service: idle, identity: idle, node: idle as never, notes: idle as never });
    expect(tile(i, 'service')).toMatchObject({ tone: 'wait', state: { key: 'reading' } });
    expect(tile(i, 'node')).toMatchObject({ tone: 'wait', state: { key: 'reading' } });
    expect(tile(i, 'notes')).toMatchObject({ tone: 'wait', state: { key: 'Syncing' } });
  });

  it('a read that fails: the word, when it tries again and how old the last value is', () => {
    const node: LiveState<{ blockNumber: number }> = { status: 'retrying', value: { blockNumber: 1 }, okAt: NOW - 120_000, nextAt: NOW + 6_000, failures: 2 };
    const t = tile(base({ node }), 'node');
    expect(t.tone).toBe('bad');
    expect(t.state.key).toBe('Not answering');
    expect(t.detail!.map((p) => phraseText(en, p))).toEqual(['next try in 6 s', 'last read 2 min ago']);
    expect(boardSummary(statusTiles(base({ node }))).vars).toEqual({ n: 1 });
  });

  it('maintenance and a degraded service, as /status said them', () => {
    expect(tile(base({ service: live({ overall: 'operational', maintenance: true, commit: null, checkedAt: null }) }), 'service')).toMatchObject({ tone: 'bad', state: { key: 'In maintenance' } });
    expect(tile(base({ service: live({ overall: 'limited', maintenance: false, commit: null, checkedAt: null }) }), 'service')).toMatchObject({ tone: 'wait', state: { key: 'Limited' } });
  });

  it('with the wallet closed, its reads are paused, not failed, and the board is not red for it', () => {
    const i = base({ walletOpen: false, phase: 'idle', node: idle as never, notes: idle as never, fee: idle });
    expect(tile(i, 'wallet')).toMatchObject({ tone: 'off', state: { key: 'Closed' } });
    for (const id of ['node', 'notes', 'fee']) expect(tile(i, id)).toMatchObject({ tone: 'off', state: { key: 'Paused' } });
    expect(boardSummary(statusTiles(i)).key).not.toMatch(/not working/);
  });

  it('opening, failing to open, and a transaction in progress', () => {
    expect(tile(base({ walletOpen: false, phase: 'starting', step: 'Syncing your notes' }), 'wallet')).toMatchObject({ tone: 'wait', state: { key: 'Opening' }, detail: [{ key: 'Syncing your notes' }] });
    expect(tile(base({ walletOpen: false, phase: 'error' }), 'wallet')).toMatchObject({ tone: 'bad', state: { key: 'Did not open' } });
    const busy = base({ busy: true, step: 'Proving the payment' });
    expect(tile(busy, 'wallet')).toMatchObject({ tone: 'wait', detail: [{ key: 'Proving the payment' }] });
    expect(tile(busy, 'notes')).toMatchObject({ tone: 'wait', state: { key: 'Waiting' } });
  });

  it('Fee Juice only on Aztec Alpha, and never "enough" without knowing', () => {
    expect(statusTiles(base({ mainnet: false })).some((x) => x.id === 'fee')).toBe(false);
    expect(tile(base({ feeEnough: false }), 'fee')).toMatchObject({ tone: 'bad', state: { key: 'Not enough' } });
    expect(tile(base({ feeEnough: undefined }), 'fee').state.key).toBe('Not known');
  });

  it('offline is said on the device tile', () => {
    expect(tile(base({ online: false }), 'device')).toMatchObject({ tone: 'bad', state: { key: 'Offline' } });
    expect(tile(base(), 'device')).toMatchObject({ tone: 'ok', state: { key: 'Online' } });
  });
});
