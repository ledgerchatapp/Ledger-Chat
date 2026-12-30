// @vitest-environment jsdom
/** 30 December 2026: a key sent for five minutes said «4m 54s» for as long as the chat was open, and a call on Saturday was «in 4 days» on a Wednesday. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { describeCountdown, type MeetingInvite } from '@/lib/chat/meeting';
import { onceRead } from '@/lib/chat/burn';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 6, 6) });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  for (const k of ['IntersectionObserver', 'ResizeObserver']) (globalThis as any)[k] ??= class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(() => { vi.useRealTimers(); });

describe('the time left of a message that disappears', () => {
  const draw = async (seconds: number) => {
    const box = document.body.appendChild(document.createElement('div')), root = createRoot(box), now = Date.now();
    await act(async () => { root.render(React.createElement(MessageBubble as any, {
      msg: { id: 'm1', content: 'la clave es 4417', senderInboxId: 'peer', sentAtNs: now, burnAtNs: now + seconds * 1000 }, isMe: false, showDate: false, dateStr: '', isSecretChat: false, bubbleTheme: 'classic', chatFont: 'system', fontSize: 'medium', readReceipts: true,
      clientInboxId: 'me', onReply() {}, onReact() {}, onContextMenu() {}, onOpenLightbox() {}, formatMessagePreview: (c: string) => c,
    })); });
    return { left: () => box.querySelector('[aria-label^="Disappears in"]')!.textContent, end: async () => { await act(async () => root.unmount()); box.remove(); } };
  };
  const wait = async (s: number) => { for (let i = 0; i < s; i++) await act(async () => { await vi.advanceTimersByTimeAsync(1_000); }); };
  it('goes down while it is looked at', async () => {
    const m = await draw(300);
    expect(m.left()).toBe('5m');
    await wait(1); expect(m.left()).toBe('4m 59s');
    await wait(89); expect(m.left()).toBe('3m 30s');
    await wait(400); expect(m.left()).toBe('0s');
    await m.end();
  });
  it('and leaves no timer behind when the chat is closed', async () => {
    const m = await draw(300), before = vi.getTimerCount();
    expect(before).toBeGreaterThan(0);
    await m.end();
    expect(vi.getTimerCount()).toBeLessThan(before);
  });
});

describe('a message that waits to be read', () => {
  const draw = async (onSeen: (m: any) => void, over: () => Element | null = () => null) => {
    let look!: (all: { isIntersecting: boolean }[]) => void;
    (globalThis as any).IntersectionObserver = class { constructor(f: typeof look) { look = f; } observe() {} disconnect() {} unobserve() {} };
    (document as any).elementFromPoint = over;
    const box = document.body.appendChild(document.createElement('div')), root = createRoot(box);
    await act(async () => { root.render(React.createElement(MessageBubble as any, {
      msg: { id: 'm1', content: 'la clave es 4417', senderInboxId: 'peer', sentAtNs: Date.now(), burnAtNs: onceRead(15) }, isMe: false, showDate: false, dateStr: '', isSecretChat: true, bubbleTheme: undefined,
      clientInboxId: 'me', onReply() {}, onReact() {}, onContextMenu() {}, onOpenLightbox() {}, onSeen, formatMessagePreview: (c: string) => c,
    })); });
    return { text: () => box.querySelector('[aria-label^="Disappears in"]')!.textContent, on: (yes: boolean) => act(async () => look([{ isIntersecting: yes }])), end: async () => { await act(async () => root.unmount()); box.remove(); delete (document as any).elementFromPoint; } };
  };
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  it('says how long it will last, and its time starts once, when it is on the screen', async () => {
    const seen = vi.fn(), m = await draw(seen);
    await wait(60_000);
    expect(m.text()).toBe('15s');
    expect(seen).not.toHaveBeenCalled();
    await m.on(false); expect(seen).not.toHaveBeenCalled();
    await m.on(true); await wait(5_000);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0]).toMatchObject({ id: 'm1' });
    await m.end();
  });
  it('not while something covers it, like a call or the lock, nor with the page behind another', async () => {
    const lid = document.createElement('div'); let covered = true;
    const seen = vi.fn(), m = await draw(seen, () => (covered ? lid : null));
    await m.on(true); await wait(20_000);
    expect(seen).not.toHaveBeenCalled();
    const behind = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    covered = false; await wait(2_000);
    expect(seen).not.toHaveBeenCalled();
    behind.mockRestore(); await wait(1_000);
    expect(seen).toHaveBeenCalledTimes(1);
    await m.end();
  });
});

describe('how long until a call', () => {
  const call = (...at: [number, number, number, number, number]) => ({ kind: 'voice', title: 'x', startsAt: new Date(...at).getTime(), minutes: 30 }) as unknown as MeetingInvite;
  const on = (hour: number, c: MeetingInvite) => describeCountdown(c, new Date(2026, 11, 30, hour, 6).getTime());
  it('counts the days as people do', () => {
    expect(on(6, call(2027, 0, 2, 18, 0))).toBe('In 3 days');
    expect(on(23, call(2027, 0, 2, 0, 30))).toBe('In 3 days');
    expect(on(6, call(2027, 0, 1, 9, 0))).toBe('In 2 days');
  });
  it('and nearer than two days, the hours', () => {
    expect(on(6, call(2026, 11, 31, 18, 0))).toBe('In 36 h');
  });
});
