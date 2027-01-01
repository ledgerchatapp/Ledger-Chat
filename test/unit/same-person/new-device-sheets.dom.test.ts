// @vitest-environment jsdom
/**
 * 28 December 2026: on the phone, after «Yes, it is mine» and «Done», the question stayed on the screen, over a second sheet about the
 * same computer, and there was no button to leave. What the question does, with the real hook, the real layer and the real notice.
 */
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ME = `0x${'a'.repeat(40)}`, client = { id: 'client' };
const s = vi.hoisted(() => ({
  devices: vi.fn(), answer: vi.fn(), toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: s.toast }));
vi.mock('@/lib/same-person/service', () => ({
  SAME_PERSON_EVENT: 'hl:same-person', samePersonOn: () => true, setCurrent: () => {}, askDocument: async () => {}, checkPeer: async () => null, confirmPeer: async () => null,
  lastStatus: () => null, shareWith: async () => {}, finishTelling: async () => {}, refusedHere: () => false, myDevices: s.devices, answerFor: s.answer,
}));
import { useSamePerson } from '@/hooks/useSamePerson';
import { SamePersonLayer } from '@/components/chat/same-person/SamePersonSheets';
import { NewDeviceNotice } from '@/components/link/NewDeviceNotice';
import { HistoryRequestSheet } from '@/components/link/HistoryRequestSheet';
import { BETWEEN_MS } from '@/lib/chat/sheet-turn';
import { SEEN_LINKED_KEY } from '@/lib/link/new-device-notice';
import { LATER_MS } from '@/lib/same-person/later';

const found = (...ids: string[]) => ({ asks: ids.map((id) => ({ id, at: Date.now() })), self: null, passport: false });
function Phone({ notice = false, unlock = async () => {} }: { notice?: boolean; unlock?: () => Promise<unknown> }) {
  const person = useSamePerson(client, ME, null, (a) => a);
  return React.createElement(React.Fragment, null,
    notice ? React.createElement(NewDeviceNotice, { wallet: ME }) : null,
    React.createElement(SamePersonLayer, { person, nameOf: (a: string) => a, asking: null, onAsked: () => {}, onCompare: () => {}, unlock }));
}
let root: Root, box: HTMLElement;
const sheets = () => [...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.querySelector('h2')!.textContent);
const press = async (name: string) => { const b = [...document.body.querySelectorAll('button')].find((x) => x.textContent === name); if (!b) throw new Error(`no «${name}» in: ${document.body.textContent}`); await act(async () => { b.click(); }); };
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async (p: Parameters<typeof Phone>[0] = {}) => { await act(async () => { root.render(React.createElement(Phone, p)); }); await wait(0); };
const MINE = 'Is this new device yours?', LINKED = 'New device on your account';

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  s.devices.mockReset(); s.answer.mockReset().mockResolvedValue(undefined); Object.values(s.toast).forEach((f) => f.mockReset());
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); await vi.advanceTimersByTimeAsync(BETWEEN_MS); box.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('«Is this new device yours?»', () => {
  it('leaves with the yes, even if the devices never finish being looked at again', async () => {
    s.devices.mockResolvedValueOnce(found('one')).mockReturnValue(new Promise(() => {}));
    await open();
    expect(sheets()).toEqual([MINE]);
    await press('Yes, it is mine');
    expect(s.answer).toHaveBeenCalledWith(client, ME, 'one', true);
    expect(s.toast.success).toHaveBeenCalledOnce();
    expect(sheets()).toEqual([]);
  });
  it('does not come back because a slower look, from before the answer, ends after it', async () => {
    let late = (_: unknown) => {};
    s.devices.mockResolvedValueOnce(found('one')).mockReturnValueOnce(new Promise((r) => { late = r; })).mockResolvedValue(found());
    await open();
    await act(async () => { window.dispatchEvent(new Event('hl:same-person')); });
    await press('Yes, it is mine');
    await act(async () => { late(found('one')); });
    expect(sheets()).toEqual([]);
  });
  it('always has a way out, also while the answer is on its way', async () => {
    s.devices.mockResolvedValue(found('one')); s.answer.mockReturnValue(new Promise(() => {}));
    await open();
    await press('Yes, it is mine');
    expect(sheets()).toEqual([MINE]);
    await press('Not now');
    expect(sheets()).toEqual([]);
  });
  it('«Not now» lasts a day, also when the chat is opened again, and only for that device', async () => {
    const again = async () => { await act(async () => root.unmount()); await wait(BETWEEN_MS); root = createRoot(box); await open(); };
    s.devices.mockResolvedValueOnce(found('one')).mockResolvedValueOnce(found('one')).mockResolvedValueOnce(found('one', 'two')).mockResolvedValue(found('one'));
    await open(); await press('Not now');
    await again();
    expect(sheets()).toEqual([]);
    await again();
    await press('Yes, it is mine');
    expect(s.answer).toHaveBeenCalledExactlyOnceWith(client, ME, 'two', true);
    await wait(LATER_MS - 60_000);
    expect(sheets()).toEqual([]);
    await wait(10 * 60_000); // with the chat open all the time, it asks again too
    expect(sheets()).toEqual([MINE]);
  });
  it('stays when the device could not be removed, and removes it at the second try', async () => {
    s.devices.mockResolvedValueOnce(found('one')).mockResolvedValue(found()); // it was answered: the devices say nothing more about it
    s.answer.mockRejectedValueOnce(new Error('user rejected'));
    await open();
    await press('It is not mine'); await press('Remove it');
    expect(s.toast.error).toHaveBeenCalledOnce();
    expect(sheets().length).toBe(1);
    await press('Remove it');
    expect(s.answer).toHaveBeenCalledTimes(2);
    expect(sheets()).toEqual([]);
  });
  it('without Face ID nobody is vouched for, and the question stays', async () => {
    s.devices.mockResolvedValue(found('one'));
    await open({ unlock: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } });
    await press('Yes, it is mine');
    expect(s.answer).not.toHaveBeenCalled();
    expect(sheets()).toEqual([MINE]);
  });
  it('with two devices it says so, and asks about each', async () => {
    s.devices.mockResolvedValueOnce(found('one', 'two')).mockResolvedValue(found('two'));
    await open();
    expect(document.body.textContent).toContain('2 new devices are waiting for your answer');
    await press('Yes, it is mine');
    // Not under the finger that has just answered: a double tap would let in both (30 Dec 2026).
    expect(sheets()).toEqual([]);
    await wait(BETWEEN_MS + 50);
    expect(sheets()).toEqual([MINE]);
    expect(document.body.textContent).not.toContain('waiting for your answer');
  });
});

describe('a computer that has just been linked', () => {
  beforeEach(() => {
    localStorage.setItem(SEEN_LINKED_KEY, JSON.stringify({ [ME]: { ids: [], since: Date.now() - 1000, at: Date.now() - 1000 } }));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ primary: true, devices: [{ id: `dev_${'1'.repeat(24)}`, label: 'Chrome on Windows', createdAt: Date.now() }] }))));
  });
  it('never opens two sheets at once, and a double tap on the first does not answer the second', async () => {
    s.devices.mockResolvedValueOnce(found('one')).mockResolvedValue(found());
    await open({ notice: true });
    await wait(BETWEEN_MS * 3);
    expect(sheets()).toHaveLength(1);
    const first = sheets()[0];
    await press(first === MINE ? 'Yes, it is mine' : 'It was me');
    expect(sheets()).toEqual([]);
    await wait(BETWEEN_MS - 50);
    expect(sheets()).toEqual([]);
    await wait(100);
    expect(sheets()).toEqual([first === MINE ? LINKED : MINE]);
    await press('Not now');
    await wait(BETWEEN_MS * 3);
    expect(sheets()).toEqual([]);
  });
});

describe('a device that signs in and asks for the history', () => {
  // 30 December 2026: with the same account on two devices, «Send your chat history…» opened over «Is this new device yours?».
  it('is asked about first, and the history comes after the answer', async () => {
    s.devices.mockResolvedValueOnce(found('one')).mockResolvedValue(found());
    const respond = vi.fn(), all = () => [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].map((d) => d.querySelector('h2')!.textContent);
    await act(async () => { root.render(React.createElement(React.Fragment, null, React.createElement(Phone), React.createElement(HistoryRequestSheet))); });
    await wait(0);
    await act(async () => { window.dispatchEvent(new CustomEvent('hl:history-request', { detail: { inst: 'ab'.repeat(16), at: Date.now(), respond } })); });
    expect(all()).toEqual([MINE]);
    await press('Yes, it is mine');
    await wait(BETWEEN_MS + 50);
    expect(all()).toEqual(['Send your chat history to your other device?']);
    expect(respond).not.toHaveBeenCalled();
  });
});

describe('with Settings open, which covers the whole phone', () => {
  // The question was drawn inside the chat, behind Settings, and held back «Send your chat history…», which ends as a no in ten minutes.
  it('the question is on the page itself, over Settings and under the lock of the application', async () => {
    s.devices.mockResolvedValue(found('one'));
    await open();
    const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(box.contains(sheet)).toBe(false);
    // Every sheet has the same layer since 1 Jan 2027, and it is in the style of its class.
    expect(sheet.classList.contains('ld-sheet')).toBe(true);
    const layer = Number(/\.ld-sheet \{[^}]*z-index: (\d+)/.exec(readFileSync('app/ledger-ds.css', 'utf8'))![1]);
    expect(layer).toBeGreaterThan(1000);
    expect(layer).toBeLessThan(99_999);
  });
});

describe('the bar at the top of a sheet', () => {
  const touch = (type: string, x: number, y: number) => { const e = new Event(type, { bubbles: true }) as Event & Record<string, unknown>, t = [{ clientX: x, clientY: y }]; e.touches = type === 'touchend' ? [] : t; e.changedTouches = t; act(() => { document.body.querySelector('[role="dialog"]')!.dispatchEvent(e); }); };
  it('can be pulled down, and what is below it can be scrolled', async () => {
    s.devices.mockResolvedValue(found('one'));
    await open();
    touch('touchstart', 100, 300); touch('touchend', 100, 500);
    touch('touchstart', 100, 10); touch('touchend', 100, 40);
    touch('touchstart', 100, 10); touch('touchend', 300, 100);
    expect(sheets()).toEqual([MINE]);
    touch('touchstart', 100, 10); touch('touchend', 110, 120);
    expect(sheets()).toEqual([]);
  });
});
