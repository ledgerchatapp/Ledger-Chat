/** @vitest-environment jsdom */
/**
 * 1 January 2027, on the operator's iPhone: with the keyboard open, 75 px of page stood empty between the field and the keys, and the
 * messages had 71. The room for the bar at the bottom was left twice, and with the keyboard open it is not there at all.
 */
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeyboardViewport } from '@/components/layout/KeyboardViewport';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const css = readFileSync('app/globals.css', 'utf8'), chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('the room around the keyboard', () => {
  it('the field leaves the room of the bottom bar once, and none with the keyboard open', () => {
    expect(css).toContain(':root { --hl-safe-b: env(safe-area-inset-bottom, 0px); }');
    expect(css).toContain('html.hl-kb-open { --hl-safe-b: 0px; }');
    expect(css).toMatch(/\.hl-composer-dock \{ padding-bottom: max\(8px, var\(--hl-safe-b\)\); \}/);
    expect(css).toContain('html.hl-kb-open[data-hl-device] [data-hl-list-col] .overflow-y-auto { padding-bottom: 12px; }');
    const dock = chat.slice(chat.indexOf('<ComposerDock>'), chat.indexOf('</ComposerDock>'));
    expect(dock).toContain('lg-composer-row');
    expect(dock).not.toMatch(/safe-area-inset-bottom|--hl-safe-b/);
  });

  it('nothing of the chat asks for that room by itself: then it would stay with the keyboard open', () => {
    for (const f of ['components/communities/CommunityReader.tsx', 'components/communities/reader-room.module.css', 'components/chat/ui/kit.tsx', 'components/chat/PrivateNotesView.tsx', 'components/assistant/agent.module.css', 'app/ledger-ds.css']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/env\(safe-area-inset-bottom(, ?0px)?\)/);
    }
  });

  it('says how much the keyboard covers and how far the page went up, and takes it all back when it closes', async () => {
    const on: Record<string, () => void> = {}; const vv = { height: 844, offsetTop: 0, addEventListener: (n: string, f: () => void) => { on[n] = f; }, removeEventListener: () => {} };
    vi.stubGlobal('visualViewport', vv); vi.stubGlobal('innerHeight', 844); vi.stubGlobal('requestAnimationFrame', (f: () => void) => { f(); return 1; }); vi.stubGlobal('cancelAnimationFrame', () => {}); vi.stubGlobal('scrollTo', () => {});
    const root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => root.render(React.createElement(KeyboardViewport)));
    const de = document.documentElement, v = (n: string) => de.style.getPropertyValue(n);
    expect(de.classList.contains('hl-kb-open')).toBe(false);
    vv.height = 400; vv.offsetTop = 46; on.resize();
    expect(de.classList.contains('hl-kb-open')).toBe(true);
    expect([v('--hl-vv-h'), v('--hl-vv-top'), v('--hl-kb')]).toEqual(['400px', '46px', '398px']);
    vv.height = 844; vv.offsetTop = 0; on.resize();
    expect(de.classList.contains('hl-kb-open')).toBe(false);
    await act(async () => root.unmount());
    expect([v('--hl-vv-h'), v('--hl-vv-top'), v('--hl-kb')]).toEqual(['', '', '']);
  });

  it('a sheet stands on the keyboard, what covers the screen covers what is seen, and the island goes with the page', () => {
    expect(css).toMatch(/html\.hl-kb-open \.ld-sheet \{ bottom: var\(--hl-kb, 0px\);/);
    expect(css).toContain('html.hl-kb-open .fixed.inset-0:not(.pointer-events-none) { top: var(--hl-vv-top, 0px) !important; bottom: auto !important; height: var(--hl-vv-h, 100%) !important; }');
    expect(readFileSync('components/activities/activities.module.css', 'utf8')).toContain(':global(html.hl-kb-open) .layer { top: var(--hl-vv-top, 0px); }');
  });
});
