/** @vitest-environment jsdom */
/**
 * 31 Dec 2026: with the keyboard open on a phone, a channel of a community had 29 px of 508 for its posts. How it looks is measured in a
 * browser (scripts/ui/alcance.mjs, «room»); here, what it rests on: the pane says how much height it has, and who can read is never hidden.
 */
import React, { act, useRef } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { roomFor, useRoom } from '@/lib/ui/room';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('the room of a pane', () => {
  it.each([[900, 'ample'], [844, 'ample'], [832, 'ample'], [754, 'short'], [740, 'short'], [667, 'short'], [568, 'short'], [508, 'tight'], [390, 'tight'], [315, 'least'], [190, 'least']])('%i px is «%s»', (h, room) => { expect(roomFor(h)).toBe(room); });
  it('a laptop of 768 px has room: in a wide pane the words take fewer lines', () => { expect([roomFor(768, true), roomFor(690, true), roomFor(768)]).toEqual(['ample', 'short', 'short']); });

  it('is said again each time the keyboard comes and goes, without drawing the pane again', async () => {
    let tell = () => {}; const stop = vi.fn(); let drawn = 0; let height = 844;
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { tell = f; } observe() {} disconnect = stop; });
    const Pane = () => { const ref = useRef<HTMLDivElement>(null); useRoom(ref); drawn++; return React.createElement('div', { ref: (el: HTMLDivElement | null) => { if (el) { Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => height }); Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => 390 }); } ref.current = el; }, id: 'pane' }); };
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root.render(React.createElement(Pane)));
    const pane = document.getElementById('pane')!; const before = drawn;
    expect([pane.dataset.room, pane.dataset.wide]).toEqual(['ample', 'false']);
    height = 508; tell(); expect(pane.dataset.room).toBe('tight');
    height = 0; tell(); expect(pane.dataset.room).toBe('tight'); // hidden behind another tab: it is not a small screen
    height = 844; tell(); expect(pane.dataset.room).toBe('ample');
    expect(drawn).toBe(before);
    await act(async () => root.unmount()); expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe('who can read what is written in a channel', () => {
  const css = readFileSync('components/communities/reader-room.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('is always on the screen: whole, or in one line that opens it', () => {
    // The whole one leaves only where the line comes, by the same condition; and nothing takes the line away.
    const where = (cls: string, says: RegExp) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel, body]) => new RegExp(`\\.${cls}\\b`).test(sel) && says.test(body)).map(([, sel]) => sel.trim());
    expect(where('whole', /display: none/)).toEqual([".pane[data-room]:not([data-room='ample']) .whole:not([data-open])"]);
    expect(where('line', /display: flex/)).toEqual([".pane[data-room]:not([data-room='ample']) .line"]);
    expect(where('line', /display: none/)).toEqual(['.line']);
  });
  it('and in the five languages', () => {
    const reader = readFileSync('components/communities/CommunityReader.tsx', 'utf8') + readFileSync('lib/communities/open.ts', 'utf8');
    const lines = [...reader.matchAll(/VISIBILITY_LINE = '([^']+)'/g)].map((m) => m[1]);
    expect(lines).toHaveLength(4);
    for (const lang of ['es', 'de', 'ru', 'zh']) { const t = JSON.parse(readFileSync(`lib/i18n/messages/${lang}.d/claude-s2-pantallas.json`, 'utf8')); for (const l of lines) expect(t[l], `${lang}: ${l}`).toBeTruthy(); }
  });
});
