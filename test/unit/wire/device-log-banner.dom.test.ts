// @vitest-environment jsdom
/** What the person sees when the log of accounts is not as it should be (lib/wire/log.ts). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceLogBanner } from '@/components/chat/DeviceLogBanner';
import type { WireLink, WireNote } from '@/lib/wire/core';
import { logNews, tellLog } from '@/lib/wire/log';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, page: HTMLElement;
beforeEach(async () => { page = document.body.appendChild(document.createElement('div')); root = createRoot(page); await act(async () => root.render(React.createElement(DeviceLogBanner))); });
afterEach(async () => { await act(async () => { logNews.read(); root.unmount(); }); page.remove(); });
const button = (text: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === text);
const press = (text: string) => act(async () => { button(text)!.click(); });
const NOWHERE = '0'.repeat(64);
const head = (size: number) => ({ era: 1, size, root: 'aa', at: 1, signature: 'bb' });
/** The engine says that something of the log is not as it should be, and this is what it answers when it is asked. */
async function engineSays(two: unknown, what = 'a proof that does not hold') {
  let said = (_: WireNote) => {};
  await act(async () => {
    tellLog({ call: async (n: string) => (n === 'log' ? { seen: null, two } : [{ group: NOWHERE, seq: 0, what }]), onNote: (l: typeof said) => { said = l; return () => {}; }, close() {} } as unknown as WireLink);
    said({ kind: 'log' });
    await new Promise((r) => setTimeout(r, 0));
  });
}
const banner = () => page.querySelector('[data-testid="device-log-banner"]');

describe('the notice about the devices', () => {
  it('is not there while all is well', () => { expect(banner()).toBeNull(); });

  it('something not proven is told calmly, and goes when it is read', async () => {
    await engineSays(null);
    expect(banner()!.getAttribute('role')).toBe('status');
    expect(banner()!.textContent).toContain('has not proven which devices');
    expect(button('Copy the evidence')).toBeUndefined();
    await press('Got it');
    expect(banner()).toBeNull();
  });

  it('a log that began again is another thing', async () => {
    await engineSays(null, 'the server began its log of accounts again');
    expect(banner()!.textContent).toContain('put back from a copy');
  });

  it('two lists that cannot both be true are an alarm, with the proof to take away', async () => {
    const writeText = vi.fn(async (_: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await engineSays([head(1), head(2)]);
    expect(banner()!.getAttribute('role')).toBe('alert');
    await press('Copy the evidence');
    expect(JSON.parse(writeText.mock.calls[0]![0])).toEqual([head(1), head(2)]);
    expect(button('Copied')).toBeDefined();
  });
});
