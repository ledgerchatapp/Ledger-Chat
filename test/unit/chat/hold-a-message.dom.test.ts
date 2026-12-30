// @vitest-environment jsdom
/**
 * 30 December 2026: two people on a touch screen held a message and nothing opened. Safari on the iPhone never fires `contextmenu`
 * (caniuse, «Element API: contextmenu event»), and the message and the row of a chat only listened to that. With the real bubble and row.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { ChatListRow } from '@/components/chat/list/ChatListRow';

let root: Root, box: HTMLElement;
const menu = vi.fn(), open = vi.fn();
beforeEach(() => {
  vi.useFakeTimers(); menu.mockReset(); open.mockReset();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  for (const k of ['IntersectionObserver', 'ResizeObserver']) (globalThis as any)[k] ??= class { observe() {} unobserve() {} disconnect() {} };
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.useRealTimers(); });

const finger = (el: Element, type: string, x = 40, y = 60) => act(async () => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }); Object.defineProperty(e, 'pointerType', { value: 'touch' }); el.dispatchEvent(e);
});
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const bubble = () => React.createElement(MessageBubble as any, {
  msg: { id: 'm1', content: 'a las cinco', senderInboxId: 'peer', sentAtNs: 1_766_500_000_000 }, isMe: false, showDate: false, dateStr: '', isSecretChat: false, bubbleTheme: 'classic', chatFont: 'system', fontSize: 'medium', readReceipts: true,
  clientInboxId: 'me', onReply() {}, onReact() {}, onContextMenu: menu, onOpenLightbox() {}, formatMessagePreview: (c: string) => c,
});
const row = () => React.createElement(ChatListRow as any, { displayLabel: 'Ben', preview: 'hola', timeLabel: '05:30', isDm: true, unreadCount: 0, avatar: null, onClick: open, onContextMenu: menu });

describe.each([['a message', bubble, () => box.querySelector('.hl-msg-text')!], ['a chat of the list', row, () => box.querySelector('[data-chat-row]')!]])('the finger held on %s', (_, draw, at) => {
  beforeEach(async () => { await act(async () => { root.render(draw()); }); });
  it('opens its menu there, with no help from the browser', async () => {
    await finger(at(), 'pointerdown'); await wait(450);
    expect(menu).not.toHaveBeenCalled();
    await wait(100);
    expect(menu).toHaveBeenCalledOnce();
    expect(menu.mock.calls[0][0]).toMatchObject({ clientX: 40, clientY: 60 });
  });
  it('does not open it for a tap, nor when the list is being scrolled', async () => {
    await finger(at(), 'pointerdown'); await wait(200); await finger(at(), 'pointerup'); await wait(600);
    await finger(at(), 'pointerdown'); await finger(at(), 'pointermove', 40, 90); await wait(600);
    expect(menu).not.toHaveBeenCalled();
  });
  it('is not undone by the click with which some browsers end that press, and the next tap counts', async () => {
    const behind = vi.fn(); document.body.addEventListener('click', behind);
    await finger(at(), 'pointerdown'); await wait(550); await finger(at(), 'pointerup'); await finger(at(), 'click');
    expect(behind).not.toHaveBeenCalled(); expect(open).not.toHaveBeenCalled();
    await wait(400); await finger(at(), 'click');
    expect(behind).toHaveBeenCalledOnce();
    document.body.removeEventListener('click', behind);
  });
  it('and the right button still opens it', async () => {
    await act(async () => { at().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 7, clientY: 8 })); });
    expect(menu).toHaveBeenCalledOnce();
    expect(menu.mock.calls[0][0]).toMatchObject({ clientX: 7, clientY: 8 });
  });
});
