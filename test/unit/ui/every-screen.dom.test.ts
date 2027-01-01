// @vitest-environment jsdom
/**
 * Every screen on every device (1 Jan 2027, docs/audit/VERIFICATION_2027-01-01_PANTALLAS_TODAS.md). What a person saw, and what holds it:
 * scripts/ui/estructura.mjs measures it in a browser; here is the part that needs none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { MoreButton } from '@/components/chat/ui/ContextMenu';
import { PWAInstallBanner } from '@/components/mobile/PWAInstallBanner';

const read = (p: string) => readFileSync(p, 'utf8');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let box: HTMLElement, root: Root;
beforeEach(() => { box = document.createElement('div'); document.body.append(box); root = createRoot(box); });
afterEach(async () => { await act(async () => { root.unmount(); }); document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });

describe('«⋯», what can be done with a row', () => {
  it('opens its menu, does what is chosen and closes', async () => {
    const archive = vi.fn();
    await act(async () => { root.render(React.createElement(MoreButton, { label: 'Actions for #eventos', items: [{ label: 'Archive', onSelect: archive }, { label: 'Delete', danger: true, onSelect: vi.fn() }] })); });
    const button = box.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Actions for #eventos'); expect(button.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { button.click(); });
    const items = [...document.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];
    expect(items.map((i) => i.textContent)).toEqual(['Archive', 'Delete']);
    await act(async () => { items[0].click(); });
    expect(archive).toHaveBeenCalledOnce(); expect(document.querySelector('[role=menu]')).toBeNull();
  });
  it('with nothing to do there is no button', async () => {
    await act(async () => { root.render(React.createElement(MoreButton, { label: 'Actions', items: [] })); });
    expect(box.querySelector('button')).toBeNull();
  });
});

describe('the notice to install', () => {
  const at = (top: number, left = 0) => () => ({ top, left, right: left + 348, bottom: top + 60, width: 348, height: 60, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  const bar = (top: number, left = 0) => { const e = document.createElement('div'); e.className = 'hl-composer-dock'; e.getBoundingClientRect = at(top, left); document.body.append(e); return e; };
  const notice = () => document.querySelector<HTMLElement>('[data-testid=pwa-install]');
  beforeEach(() => {
    vi.useFakeTimers(); localStorage.setItem('system_session_v2', '1'); window.innerWidth = 348; window.innerHeight = 711;
    window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1');
  });
  const open = async () => { await act(async () => { root.render(React.createElement(PWAInstallBanner)); }); await act(async () => { vi.advanceTimersByTime(4_000); }); };
  it('stands over the message field, and comes down when it goes', async () => {
    const field = bar(640); await open();
    expect(notice()!.style.bottom).toBe('79px'); // 711 - 640 + 8
    field.remove(); await act(async () => { vi.advanceTimersByTime(500); });
    expect(notice()!.style.bottom).not.toBe('79px'); expect(notice()).not.toBeNull();
  });
  it('a pane that is out of the screen and the column of a computer do not count', async () => {
    bar(640, -400); bar(10); await open();
    expect(notice()!.style.bottom).not.toMatch(/^\d{2,}px$/);
  });
  it('waits while one writes, or with the phone sideways', async () => {
    window.innerHeight = 316; await open(); expect(notice()).toBeNull();
    window.innerHeight = 711; document.documentElement.classList.add('hl-kb-open'); await act(async () => { vi.advanceTimersByTime(500); }); expect(notice()).toBeNull();
    document.documentElement.classList.remove('hl-kb-open'); await act(async () => { vi.advanceTimersByTime(500); }); expect(notice()).not.toBeNull();
  });
});

describe('one structure for all', () => {
  const ds = read('app/ledger-ds.css'), site = read('app/globals.css');
  it('a sheet is a card in the middle where there is room, and a lone action is not as wide as the window', () => {
    expect(ds).toMatch(/@media \(min-width: 640px\) \{\s*\.ld-sheet \{[^}]*width: min\(520px/);
    expect(ds).toMatch(/\.ld-bar > \* \{ max-width: 560px/);
    expect(ds).not.toMatch(/\.ld-btn--[a-z]+ \{[^}]*[; ]height: \d/); // the least, never fixed
  });
  it('what covers the screen keeps clear of the camera of a phone held sideways', () => {
    expect(site).toMatch(/\[data-chat-root\], \.hl-safe-x \{ padding-left: env\(safe-area-inset-left/);
    for (const f of ['chat/LedgerSettingsFull', 'chat/ContactInfoPanel', 'chat/PrivateNotesView', 'chat/MediaViewer', 'chat/LedgerChatOnboarding', 'scan/ScanScreen', 'link/LinkComputerScanner']) expect(read(`components/${f}.tsx`), f).toMatch(/hl-safe-x[^'"`]*fixed inset-0/);
  });
  it('no way back is written with a letter', () => {
    const files = execFileSync('git', ['grep', '-l', '‹', '--', 'components', 'app'], { encoding: 'utf8' }).trim().split('\n');
    // The phones drawn in the landing, the name of a button of Safari, and the private wallet, which is not touched.
    expect(files.filter((f) => !/landing\/site\/Phones|connect\/ConnectView|zk\/wallet\//.test(f))).toEqual([]);
  });
  it('a name or a mention among words is a word of the line, not a button as tall as one alone', () => {
    expect(site).toMatch(/button\.in-line \{ min-height: 0;/);
    expect(read('components/communities/CommunityReader.tsx')).toMatch(/className="in-line tap [^"]*"[^>]*>\{author\.name\}/);
    expect(read('components/communities/PostBody.tsx')).toMatch(/`in-line inline /);
  });
  it('the sign-up told by scrolling leaves room for its words on a phone, and shows the card whole', () => {
    expect(read('components/landing/site/immersive.module.css')).toMatch(/@media \(max-width: 600px\) \{\s*\.stage \{ height: clamp\(276px, 45svh, 380px\)/);
    expect(read('components/landing/site/IdentityShowcase.tsx')).toMatch(/'--fit', Math\.min\(1, high \/ card\.offsetHeight, wide \/ card\.offsetWidth\)/);
  });
  it('the measure that opens a phone says that it is a phone', () => {
    for (const f of ['visual-audit', 'estructura', 'alcance', 'large-text']) expect(read(`scripts/ui/${f}.mjs`), f).toMatch(/Mobile Safari\/537\.36/);
  });
});
