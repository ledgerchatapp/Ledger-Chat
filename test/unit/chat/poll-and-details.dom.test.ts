// @vitest-environment jsdom
/** The new poll and the details of a message, each in its own file since 30 December 2026: they do what they did inside LedgerChatV2. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PollComposerSheet } from '@/components/chat/PollComposerSheet';
import { MessageDetailsSheet } from '@/components/chat/MessageDetailsSheet';

let root: Root, box: HTMLElement;
beforeEach(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; box = document.body.appendChild(document.createElement('div')); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });
const draw = (el: React.ReactElement) => act(async () => { root.render(el); });
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)!.trim() === name)!;
const press = (name: string) => act(async () => { button(name).click(); });
const write = (el: HTMLInputElement, v: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });

describe('a new poll', () => {
  it('needs a question and two answers, takes up to five, and goes once', async () => {
    const send = vi.fn(), close = vi.fn(), fields = () => [...box.querySelectorAll('input')];
    await draw(React.createElement(PollComposerSheet, { onClose: close, onSend: send }));
    expect(button('Send poll').disabled).toBe(true);
    await write(fields()[0], '¿Cenamos?'); await write(fields()[1], 'sí|claro'); expect(button('Send poll').disabled).toBe(true);
    await write(fields()[2], 'no');
    for (let i = 0; i < 3; i++) await press('Add an option');
    expect(fields().length).toBe(6); expect(button('Add an option')).toBeUndefined();
    await press('Remove option 5'); expect(fields().length).toBe(5);
    await press('Send poll');
    expect(send).toHaveBeenCalledOnce(); expect(send.mock.calls[0][0]).toMatch(/^__POLL__poll_\d+__::¿Cenamos\?__::síclaro\|no$/);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('the details of a message', () => {
  const at = Date.UTC(2026, 11, 30, 7, 0);
  it('says only what is known, and how far my own got', async () => {
    const close = vi.fn();
    await draw(React.createElement(MessageDetailsSheet, { details: { id: 'm1', sender: '0xabc', sentAt: at, mine: true, status: 'delivered', content: 'hola' }, preview: 'hola', onClose: close }));
    const d = document.querySelector('[role="dialog"]')!;
    for (const w of ['hola', '0xabc', 'm1']) expect(d.textContent).toContain(w);
    expect([...d.querySelectorAll('li')].map((l) => /Not yet/.test(l.textContent!))).toEqual([false, false, true]);
    await press('Close'); expect(close).toHaveBeenCalledOnce();
  });
  it('says nothing of delivery about the messages of others', async () => {
    await draw(React.createElement(MessageDetailsSheet, { details: { id: 'm1', sentAt: at }, preview: '', onClose() {} }));
    expect(document.querySelectorAll('[role="dialog"] li').length).toBe(1);
  });
});
