// @vitest-environment jsdom
/** A secret chat is of the two people in it: whichever turns it on or off, it is for both (30 Dec 2026, the operator's decision). */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSecretChats, type SecretChats } from '@/hooks/useSecretChats';
import { SECRET_SIGNAL, readSecretSignal, secretSignal } from '@/lib/chat/secret-chat';
import { isSystemSignal } from '@/components/terminal/LedgerChatV2';

const ANA = `0x${'a1'.repeat(20)}`, BEN = `0x${'b2'.repeat(20)}`, GROUP = 'c'.repeat(32);
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function app() {
  const calls = { keep: vi.fn(), send: vi.fn(), told: vi.fn() };
  let now!: SecretChats; let drawn = 0;
  const App = () => { now = useSecretChats(calls); drawn += 1; return null; };
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(React.createElement(App)));
  return { ...calls, get chats() { return now; }, get drawn() { return drawn; }, do: (f: (c: SecretChats) => unknown) => act(async () => { f(now); }), end: () => act(async () => root.unmount()) };
}
beforeEach(() => localStorage.clear());

describe('a secret chat', () => {
  it('turned on by one, is on for the other', async () => {
    const ana = await app();
    await ana.do((c) => c.set(BEN, true));
    expect(ana.chats.has(BEN)).toBe(true);
    expect(ana.send.mock.calls).toEqual([[BEN, secretSignal(true)]]);
    localStorage.clear(); // the other person's device
    const ben = await app();
    const before = ben.drawn;
    await ben.do((c) => expect(c.hear(ANA, ana.send.mock.calls[0][1], Date.now(), { mine: false })).toBe(true));
    expect(ben.chats.has(ANA.toUpperCase().replace('0X', '0x'))).toBe(true);
    expect(ben.drawn).toBeGreaterThan(before);
    expect(ben.told.mock.calls).toEqual([[ANA, true]]);
    expect(ben.keep.mock.calls).toEqual([[ANA, true]]); // his other devices
    expect(ben.send).not.toHaveBeenCalled(); // it does not answer: they would never end
    await ben.do((c) => c.set(ANA, false));
    expect(ben.send.mock.calls).toEqual([[ANA, secretSignal(false)]]);
  });
  it('the last word counts, however late or often it arrives', async () => {
    const a = await app(), t = Date.now() - 60_000;
    await a.do((c) => { c.hear(BEN, secretSignal(true), t); c.hear(BEN, secretSignal(false), t + 10); c.hear(BEN, secretSignal(true), t); });
    expect(a.chats.has(BEN)).toBe(false);
    await a.do((c) => c.set(BEN, true));
    await a.do((c) => { c.hear(BEN, secretSignal(false), t + 10); }); // the history, read again when the chat is opened
    expect(a.chats.has(BEN)).toBe(true);
    await a.end();
    expect((await app()).chats.has(BEN)).toBe(true);
  });
  it('a clock a year ahead does not keep the last word for itself', async () => {
    const a = await app();
    await a.do((c) => c.hear(BEN, secretSignal(true), Date.now() + 365 * 86_400_000));
    await a.do((c) => c.hear(BEN, secretSignal(false), Date.now() + 6 * 60_000));
    expect(JSON.parse(localStorage.getItem('hl_secret_chats_at_v1')!)[BEN]).toBeLessThan(Date.now() + 6 * 60_000);
  });
  it('says nothing from the history, or from another device of the same person', async () => {
    const a = await app();
    await a.do((c) => c.hear(BEN, secretSignal(true), Date.now()));
    await a.do((c) => c.hear(BEN, secretSignal(false), Date.now() + 5, { mine: true }));
    expect(a.told).not.toHaveBeenCalled();
    expect(a.chats.has(BEN)).toBe(false);
  });
  it('in a group is of each one, and nobody decides for the others', async () => {
    const a = await app();
    await a.do((c) => c.set(GROUP, true));
    expect(a.chats.has(GROUP)).toBe(true);
    expect(a.send).not.toHaveBeenCalled();
    await a.do((c) => expect(c.hear(GROUP, secretSignal(false), Date.now(), { mine: false })).toBe(true));
    expect(a.chats.has(GROUP)).toBe(true);
  });
  it('travels as something that no version shows as a message', () => {
    expect(isSystemSignal(secretSignal(true))).toBe(true);
    expect([secretSignal(true), secretSignal(false), `${SECRET_SIGNAL}maybe`, 'on', null].map(readSecretSignal)).toEqual([true, false, null, null, null]);
  });
});
