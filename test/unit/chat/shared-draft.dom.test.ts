// @vitest-environment jsdom
/**
 * 30 December 2026: what was sent from the computer stayed in the box of the phone, ready to go twice. Two devices with the real hook and
 * the real store; each one is an account of its own here, so that they share a page, and what one says is put in the store of the other.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSharedDraft } from '@/hooks/useSharedDraft';
import { makeComposeBox } from '@/lib/chat/compose-box';
import { DEVICE_SYNC_EVENT, getDeviceStore, getSynced, type DeviceSyncEventDetail } from '@/lib/sync/runtime';

const PHONE = `0x${'a'.repeat(40)}`, PC = `0x${'b'.repeat(40)}`, BEN = `0x${'c'.repeat(40)}`, EVA = `0x${'d'.repeat(40)}`;
type Box = { text: string; set: (t: string) => void; type: (t: string) => Promise<void>; open: (peer: string | null) => Promise<void> };
let root: Root, ops = 0;
const boxes: Record<string, Box> = {};
const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(600); });

function Device({ me }: { me: string }) {
  const [box] = React.useState(makeComposeBox), [peer, setPeer] = React.useState<string | null>(BEN);
  useSharedDraft(me, peer, box);
  boxes[me] = { get text() { return box.get(); }, set: box.set, type: async (t) => { await act(async () => box.set(t)); await tick(); }, open: async (p) => { await act(async () => setPeer(p)); await tick(); } };
  return null;
}
const travel = (e: Event) => {
  const { account, keys, source } = (e as CustomEvent<DeviceSyncEventDetail>).detail;
  if (source !== 'local') return;
  ops++;
  const said = getDeviceStore(account)!.snapshot().filter(([k]) => keys.includes(k));
  setTimeout(() => getDeviceStore(account === PC ? PHONE : PC)!.applyRemote(said), 100);
};
beforeEach(async () => {
  vi.useFakeTimers(); ops = 0;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.addEventListener(DEVICE_SYNC_EVENT, travel);
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(React.createElement(React.Fragment, null, React.createElement(Device, { me: PHONE }), React.createElement(Device, { me: PC }))));
  await tick();
});
afterEach(async () => {
  for (const d of [PHONE, PC]) for (const p of [BEN, EVA]) { await boxes[d].open(p); await boxes[d].type(''); }
  await act(async () => root.unmount()); window.removeEventListener(DEVICE_SYNC_EVENT, travel); vi.useRealTimers();
});
const both = () => [boxes[PHONE].text, boxes[PC].text];

it('sent from one, it leaves the other too, also the second time and in both directions', async () => {
  expect(ops).toBe(0); // opening a chat with nothing written says nothing
  for (const [from, words] of [[PHONE, 'hola'], [PC, 'y esto desde el ordenador'], [PC, 'otra'], [PHONE, 'adiós']] as const) {
    await boxes[from].type(words);
    expect(both()).toEqual([words, words]);
    await boxes[from].type(''); // sent, or deleted
    expect(both()).toEqual(['', '']);
    expect(getSynced(PHONE, `draft:${BEN}`) ?? null).toBeNull();
  }
});
it('written on one, finished and sent from the other: the first one does not keep the half that it had', async () => {
  await boxes[PC].type('nos vemos'); await boxes[PHONE].type('nos vemos mañana');
  expect(both()).toEqual(['nos vemos mañana', 'nos vemos mañana']);
  await boxes[PHONE].type('');
  expect(both()).toEqual(['', '']);
});
it('each chat has its own: opening another one neither carries the text over nor erases what waited there', async () => {
  await boxes[PC].open(EVA); await boxes[PC].type('para Eva');
  await boxes[PC].open(BEN);
  expect(boxes[PC].text).toBe('');
  await boxes[PC].type('para Ben'); await boxes[PC].open(EVA);
  expect(boxes[PC].text).toBe('para Eva');
  await boxes[PC].type(''); await boxes[PC].open(null); await boxes[PC].open(BEN);
  expect(both()).toEqual(['para Ben', 'para Ben']);
  await boxes[PHONE].open(EVA);
  expect(boxes[PHONE].text).toBe('');
});
it('sent at once after the last letter, it does not come back when the chat is opened again', async () => {
  await act(async () => boxes[PC].set('ya')); await act(async () => boxes[PC].set('')); await tick();
  await boxes[PC].open(EVA); await boxes[PC].open(BEN);
  expect(boxes[PC].text).toBe('');
});
