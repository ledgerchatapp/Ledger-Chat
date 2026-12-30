/**
 * Your name reaches the server (29 Dec 2026, lib/chat/profileSync.ts): in order, and again when it could not go.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pushPublicProfile, sendUnsentProfile, unsentFields } from '@/lib/chat/profileSync';

const ME = '0x' + '1'.repeat(40);
const g = globalThis as any;
const before = { localStorage: g.localStorage, fetch: g.fetch };
let m: Map<string, string>;
beforeEach(() => { m = new Map(); g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; });
afterEach(() => { Object.assign(g, before); });
const ok = (body: unknown = {}) => new Response(JSON.stringify(body), { status: 200 });

describe('a name change', () => {
  it('two in a row end in the second, even when the first is slow', async () => {
    const got: string[] = [];
    g.fetch = vi.fn(async (_u: string, i: any) => { const n = JSON.parse(i.body).displayName; await new Promise((r) => setTimeout(r, n === 'Uno' ? 40 : 1)); got.push(n); return ok(); });
    await Promise.all([pushPublicProfile(ME, { displayName: 'Uno' }), pushPublicProfile(ME, { displayName: 'Dos' })]);
    expect(got).toEqual(['Uno', 'Dos']);
  });
  it('with no signal it waits, and goes later with the name of that moment', async () => {
    g.fetch = vi.fn(async () => { throw new TypeError('offline'); });
    expect(await pushPublicProfile(ME, { displayName: 'Uno' })).toEqual({ ok: false, error: 'offline' });
    expect(unsentFields(ME)).toEqual(['displayName']);
    expect(m.get(`ledger_profile_unsent_${ME}`)).not.toContain('Uno');
    const sent: any[] = [];
    g.fetch = vi.fn(async (_u: string, i: any) => { sent.push(JSON.parse(i.body)); return ok(); });
    expect(await sendUnsentProfile(ME, () => ({ displayName: 'Dos', bio: 'x' }))).toMatchObject({ ok: true });
    expect(sent).toEqual([{ walletAddress: ME, displayName: 'Dos' }]);
    expect(await sendUnsentProfile(ME, () => ({ displayName: 'Dos' }))).toBeNull();
  });
  it('waits when the server is busy or down, not when it says no', async () => {
    for (const [status, waits] of [[500, 1], [503, 1], [429, 1], [400, 0], [403, 0], [409, 0]] as const) {
      m.clear();
      g.fetch = vi.fn(async () => new Response('{"error":"x"}', { status }));
      expect((await pushPublicProfile(ME, { displayName: 'Uno' })).ok).toBe(false);
      expect(unsentFields(ME), String(status)).toHaveLength(waits);
    }
  });
  it('a later save that arrives takes the waiting one off, and leaves the others', async () => {
    g.fetch = vi.fn(async () => { throw new TypeError('offline'); });
    await pushPublicProfile(ME, { displayName: 'Uno', bio: 'b' });
    g.fetch = vi.fn(async () => ok({ data: { avatarUrl: '/a' } }));
    expect(await pushPublicProfile(ME, { displayName: 'Dos' })).toEqual({ ok: true, avatarUrl: '/a' });
    expect(unsentFields(ME)).toEqual(['bio']);
  });
});
