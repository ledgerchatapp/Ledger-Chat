// @vitest-environment jsdom
/** What the person sees when something of the old network may be missing (lib/wire/import/news.ts). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OldMessagesBanner } from '@/components/chat/OldMessagesBanner';
import { tellOld } from '@/lib/wire/import/news';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, page: HTMLElement;
beforeEach(async () => { page = document.body.appendChild(document.createElement('div')); root = createRoot(page); await act(async () => root.render(React.createElement(OldMessagesBanner))); });
afterEach(async () => { await act(async () => { tellOld(null); root.unmount(); }); page.remove(); });
const button = (text: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === text);
const press = (text: string) => act(async () => { button(text)!.click(); });
const banner = () => page.querySelector('[data-testid="old-messages-banner"]');

describe('the notice about what may be missing', () => {
  it('is not there while all is well', () => { expect(banner()).toBeNull(); });

  it('while it can still be brought, it offers to try again', async () => {
    const again = vi.fn();
    await act(async () => tellOld({ what: 'missing', again }));
    expect([banner()!.getAttribute('role'), banner()!.getAttribute('data-what')]).toEqual(['status', 'missing']);
    await press('Try again');
    expect(again).toHaveBeenCalledOnce();
  });

  it('afterwards it says so without promising anything, and whoever has read it is remembered', async () => {
    const read = vi.fn();
    await act(async () => tellOld({ what: 'late' }, read));
    expect(button('Try again')).toBeUndefined();
    expect(banner()!.textContent).toContain('1 February 2027');
    await press('Got it');
    expect(read).toHaveBeenCalledOnce();
    expect(banner()).toBeNull();
  });
});
