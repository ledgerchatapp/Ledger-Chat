// @vitest-environment jsdom
/** Settings › Storage says whether the browser agreed to keep the chats, and what to do when it has not. */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeepChats } from '@/components/chat/settings/KeepChats';

let host: HTMLElement;
const show = async (storage: object | undefined, onBackup = vi.fn()) => {
  Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  const root = createRoot(host);
  await act(async () => root.render(createElement(KeepChats, { tr: (s: string) => s, onBackup })));
  return onBackup;
};
const press = async (n: number) => { await act(async () => { host.querySelectorAll('button')[n].click(); }); };

describe('KeepChats', () => {
  beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; host = document.body.appendChild(document.createElement('div')); });
  afterEach(() => { host.remove(); });

  it('warns, offers a backup, and changes when the browser agrees', async () => {
    let kept = false;
    const onBackup = await show({ persisted: async () => kept, persist: async () => (kept = true) });
    expect(host.textContent).toContain('This browser may delete your chats');
    await press(1);
    expect(onBackup).toHaveBeenCalledTimes(1);
    await press(0);
    expect(host.textContent).toContain('This browser has agreed to keep your chats');
  });
  it('says so when the browser refuses', async () => {
    await show({ persisted: async () => false, persist: async () => false });
    await press(0);
    expect(host.querySelector('[role=status]')!.textContent).toContain('The browser said no for now');
  });
  it('shows nothing when the browser does not answer', async () => {
    await show(undefined);
    expect(host.innerHTML).toBe('');
  });
});
