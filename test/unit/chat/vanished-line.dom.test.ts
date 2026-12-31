// @vitest-environment jsdom
/** The list went on saying «Disappearing message» after the message had gone from the chat (30 December 2026). */
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onceRead } from '@/lib/chat/burn';
import { BURN_READ_EVENT, FIRST_LOOK_MS, useVanishedLines, type StoredLine } from '@/lib/chat/vanished-line';
import { DISAPPEARING_PREVIEW } from '@/lib/chat/unwrap-message';

const T = 1_800_000_000_000, before = { content: 'nos vemos', sentAtNs: T - 400 };
let root: Root, rows: StoredLine[] | null, over: ReturnType<typeof vi.fn>;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function List({ line, at }: { line: string; at: number }) {
  useVanishedLines([{ peerAddress: '0xAB', lastMessage: line, lastAt: new Date(at).toISOString() }], async () => { if (!rows) throw new Error('blocked'); return rows; }, over as never);
  return null;
}
const show = (line = DISAPPEARING_PREVIEW, at = T) => act(async () => { root.render(React.createElement(List, { line, at })); });
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ now: T }); over = vi.fn(); root = createRoot(document.createElement('div'));
});
afterEach(async () => { await act(async () => root.unmount()); vi.useRealTimers(); });

it('the line stays while the message is there and gives way to the last one left when it goes', async () => {
  rows = [{ content: 'la clave', sentAtNs: T, burnAtNs: T + 60_000 }, before];
  await show(); await wait(59_000);
  expect(over).not.toHaveBeenCalled();
  await wait(1_100);
  expect(over).toHaveBeenCalledExactlyOnceWith('0xab', T, before);
});
it('also when it went with the app closed, and nothing is left', async () => {
  rows = [{ content: 'la clave', sentAtNs: T - 10_000, burnAtNs: T - 5_000 }];
  await show(DISAPPEARING_PREVIEW, T - 10_000); await wait(FIRST_LOOK_MS);
  expect(over).toHaveBeenCalledExactlyOnceWith('0xab', T - 10_000, null);
});
it('waits for one that nobody has read, and counts from when it is', async () => {
  rows = [{ content: 'la clave', sentAtNs: T, burnAtNs: onceRead(15) }, before];
  await show(); await wait(3 * 3_600_000);
  expect(over).not.toHaveBeenCalled();
  rows = [{ content: 'la clave', sentAtNs: T, burnAtNs: Date.now() + 15_000 }, before];
  await act(async () => { window.dispatchEvent(new Event(BURN_READ_EVENT)); });
  await wait(14_000); expect(over).not.toHaveBeenCalled();
  await wait(2_000); expect(over).toHaveBeenCalledExactlyOnceWith('0xab', T, before);
});
it('nothing changes when the store cannot be read, or for any other line', async () => {
  rows = null; await show(); await wait(60_000);
  rows = []; await show('hola'); await wait(60_000);
  expect(over).not.toHaveBeenCalled();
});
it('the chat list uses it, and the look at the network does not write a line for a message that went', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  expect(chat).toContain('useVanishedLines(conversations, async (peer) => {');
  expect(chat.match(/if \(okClear && !gone && msgMs > curMs \+ 500/g)).toHaveLength(2);
  expect(chat.match(/new Event\(BURN_READ_EVENT\)/g)).toHaveLength(2);
});
