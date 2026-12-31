// @vitest-environment jsdom
/** The text being written, out of the state of the whole chat (lib/chat/compose-box.ts, 31 Dec 2026). */
import fs from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComposerField } from '@/components/chat/ComposerField';
import { makeComposeBox, useComposeBox, type BoxLook, type ComposeBox } from '@/lib/chat/compose-box';

let root: Root, host: HTMLElement, box: ComposeBox, look: BoxLook, drawn = 0;
const ref = React.createRef<HTMLTextAreaElement>(), wrote = vi.fn();
function Chat() {
  [box, look] = useComposeBox(); drawn++;
  return React.createElement(ComposerField, { box, fieldRef: ref, uploading: false, onWrite: wrote, onKeyDown: () => {} });
}
beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  wrote.mockReset(); host = document.body.appendChild(document.createElement('div')); root = createRoot(host);
  await act(async () => root.render(React.createElement(Chat))); drawn = 0;
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const field = () => host.querySelector('textarea')!;
/** A letter from the keyboard, where the cursor is. */
const type = (t: string) => act(async () => { const el = field(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, t); el.dispatchEvent(new Event('input', { bubbles: true })); });

describe('writing', () => {
  it('twenty letters draw the chat once, and not twenty times', async () => {
    const words = 'twenty letters typed';
    for (let i = 1; i <= words.length; i++) await type(words.slice(0, i));
    expect(field().value).toBe(words); expect(box.get()).toBe(words); expect(wrote).toHaveBeenCalledTimes(20);
    expect(drawn).toBe(1); // there is something written: the Send button comes
    await act(async () => box.set('')); expect(drawn).toBe(2); expect(field().value).toBe(''); expect(field().style.height).toBe('44px');
  });
  it('the chat hears what it shows: something written, more than a line, and the «/» command', async () => {
    await type(' '); expect(look).toEqual({ has: false, tall: false, command: '' });
    await type('/pa'); expect(look).toEqual({ has: true, tall: false, command: '/pa' });
    await type('/pay 10'); expect(look.command).toBe('');
    await type('one\ntwo'); expect(look.tall).toBe(true);
  });
  it('the field is as high as a text that nobody typed', async () => {
    Object.defineProperty(field(), 'scrollHeight', { configurable: true, value: 120 });
    await act(async () => box.set('a draft\nof three\nlines')); expect(field().style.height).toBe('120px');
  });
});

describe('an emoji of the panel', () => {
  it('goes where the cursor was, and the next one after it', async () => {
    await type('hello, how are you'); field().setSelectionRange(5, 5);
    await act(async () => { field().dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    let at = 0; await act(async () => { at = box.insert('👋'); }); expect(box.get()).toBe('hello👋, how are you'); expect(at).toBe(7);
    await act(async () => { box.insert('🙂'); }); expect(field().value).toBe('hello👋🙂, how are you');
  });
  it('goes at the end when nobody has touched the field, or the text is another one by now', () => {
    const b = makeComposeBox(); b.set('hola'); b.insert('🙂'); expect(b.get()).toBe('hola🙂');
    b.left(1); b.set('another'); b.insert('🙂'); expect(b.get()).toBe('another🙂');
    b.left(99); b.insert('!'); expect(b.get()).toBe('another🙂!');
  });
  it('takes nothing away from a long message: it was cut at 1,000 letters', () => {
    const b = makeComposeBox(); b.set('x'.repeat(2_289)); b.insert('🙂'); expect(b.get()).toHaveLength(2_291);
  });
});

it('no part of the chat keeps the text as a state of the screen again', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  expect(chat).not.toMatch(/const \[inputText/); expect(chat).not.toContain('slice(0, 1000))');
});
