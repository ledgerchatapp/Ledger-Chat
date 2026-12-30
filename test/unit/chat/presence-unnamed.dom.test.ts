// @vitest-environment jsdom
/** What the app sends about presence, with the real hook (30 Dec 2026): never which chat is open, and nothing from whoever chose Nobody. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useLedgerChatPresence, type PeerPresence } from '@/hooks/useLedgerChatPresence';
import { LAST_SEEN_CHANGED_EVENT, presenceKey } from '@/lib/chat/presencePolicy';

const ME = '0x' + 'a'.repeat(40), ANA = '0x' + '1a'.repeat(20), BEN = '0x' + '2b'.repeat(20);
let root: Root, host: HTMLElement, seen: PeerPresence, sent: Array<Record<string, unknown>>, answer: () => Response | Promise<Response>;
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

function Chat({ me, open }: { me: string; open: string | null }) {
  seen = useLedgerChatPresence(me, open).peerStatus;
  return null;
}
const show = async (open: string | null, me = ME) => { await act(async () => { root.render(React.createElement(Chat, { me, open })); }); };
const pass = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const choose = async (v: string) => { localStorage.setItem('ledger_privacy_last_seen', v); await act(async () => { window.dispatchEvent(new Event(LAST_SEEN_CHANGED_EVENT)); }); };
const visible = (v: 'visible' | 'hidden') => act(async () => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
});

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  sent = [];
  answer = () => ok({ people: { [presenceKey(ANA)]: [1_800_000_000, 1], [presenceKey(BEN)]: [1_700_000_000, 0] } });
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return answer(); }));
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('which chat is open', () => {
  it('opening, changing and closing chats sends nothing, and the line is there at once', async () => {
    await show(null);
    expect(sent).toHaveLength(1);
    await show(ANA);
    expect(seen).toEqual({ status: 'online', lastSeen: 1_800_000_000_000, isTyping: false, peer: ANA });
    await show(BEN);
    expect(seen).toMatchObject({ status: 'offline', lastSeen: 1_700_000_000_000, peer: BEN });
    await show(null);
    expect(seen).toMatchObject({ status: 'offline', lastSeen: null });
    expect(sent).toHaveLength(1);
  });

  it('what is sent is the same words, byte by byte, with a chat open or without one, and names nobody', async () => {
    await show(null); await pass(30_000);
    const without = sent.map((b) => JSON.stringify(b));
    sent.length = 0;
    await show(ANA); await pass(30_000);
    const withOne = sent.map((b) => JSON.stringify(b));
    expect(new Set([...without, ...withOne])).toEqual(new Set([JSON.stringify({ state: 'active', visibility: 'contacts', people: true })]));
  });

  it('leaving says that it leaves, and not from where', async () => {
    await show(ANA); sent.length = 0;
    await visible('hidden');
    expect(sent).toEqual([{ state: 'leaving', visibility: 'contacts' }]);
    await pass(120_000);
    expect(sent).toHaveLength(1);
  });

  it('a server that fails leaves no old «Online» on the screen', async () => {
    await show(ANA);
    expect(seen.status).toBe('online');
    answer = () => new Response('{}', { status: 503 });
    await pass(30_000);
    expect(seen).toMatchObject({ status: 'offline', lastSeen: null });
  });

  it('what one account could see is not shown to the next one, not even if its answer comes late', async () => {
    let late!: (r: Response) => void;
    answer = () => new Promise<Response>((r) => { late = r; });
    await show(ANA);
    const first = late;
    answer = () => ok({ people: {} });
    await show(ANA, '0x' + 'b'.repeat(40));
    await act(async () => { first(ok({ people: { [presenceKey(ANA)]: [1_800_000_000, 1] } })); });
    expect(seen).toMatchObject({ status: 'offline', lastSeen: null });
  });
});

describe('Nobody', () => {
  it('is said once, then silence: not while it is open, not when it leaves, not when it comes back', async () => {
    localStorage.setItem('ledger_privacy_last_seen', 'nobody');
    await show(ANA);
    expect(sent).toEqual([{ state: 'active', visibility: 'nobody' }]);
    await pass(300_000); await visible('hidden'); await visible('visible'); await pass(60_000);
    expect(sent).toHaveLength(1);
    expect(seen).toMatchObject({ status: 'offline', lastSeen: null });
  });

  it('counts at once when it is chosen, and is said again until the server has heard it', async () => {
    await show(ANA); sent.length = 0;
    answer = () => new Response('{}', { status: 503 });
    await choose('nobody');
    expect(sent).toEqual([{ state: 'active', visibility: 'nobody' }]);
    expect(seen.status).toBe('offline');
    answer = () => ok({ success: true });
    await pass(200_000);
    expect(sent).toHaveLength(2);
  });

  it('going back to «My contacts» tells it again', async () => {
    localStorage.setItem('ledger_privacy_last_seen', 'nobody');
    await show(ANA); sent.length = 0;
    await choose('contacts');
    expect(sent).toEqual([{ state: 'active', visibility: 'contacts', people: true }]);
    expect(seen.status).toBe('online');
    sent.length = 0;
    await choose('nobody');
    expect(sent).toEqual([{ state: 'active', visibility: 'nobody' }]);
  });

  it('what somebody else of this device chose does not count for another account', async () => {
    localStorage.setItem('ledger_privacy_last_seen', 'nobody');
    await show(ANA); sent.length = 0;
    await show(ANA, '0x' + 'b'.repeat(40));
    expect(sent).toEqual([{ state: 'active', visibility: 'nobody' }]);
  });
});
