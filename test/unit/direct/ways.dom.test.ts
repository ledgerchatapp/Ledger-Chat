// @vitest-environment jsdom
/** The direct link in the rest of the app: kept while there is internet, and offered when there is none (lib/direct/keep.ts, components/direct/DirectWay.tsx). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { directHere, keepDirect, mayFetch } from '@/lib/direct/keep';
import { NearbyWayIn } from '@/components/nearby/NearbyWayIn';
import { SyncStatusStrip } from '@/components/chat/SyncStatusStrip';

let root: Root, box: HTMLElement, online = true, kept: string[] = [];
const said = vi.fn();
const set = (o: object, k: string, value: unknown) => Object.defineProperty(o, k, { value, configurable: true });
const show = async (c: React.ComponentType) => { await act(async () => root.render(React.createElement(c))); await act(async () => { await Promise.resolve(); }); };
const network = (on: boolean) => act(async () => { online = on; window.dispatchEvent(new Event(on ? 'online' : 'offline')); await Promise.resolve(); });
const links = () => [...box.querySelectorAll('a')].map((a) => a.getAttribute('href'));
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  online = true; kept = ['/direct']; said.mockClear(); localStorage.clear();
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  vi.stubGlobal('RTCPeerConnection', class {}); vi.stubGlobal('caches', { match: async (p: string) => (kept.includes(p) ? {} : undefined) });
  set(navigator, 'mediaDevices', { getUserMedia: vi.fn() }); set(navigator, 'serviceWorker', { ready: Promise.resolve({ active: { postMessage: said } }), register: vi.fn(async () => ({})) });
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('kept while there is internet', () => {
  it('the chat asks for it once it has opened, and not on mobile data or a slow network', async () => {
    vi.useFakeTimers();
    await show(SyncStatusStrip); expect(said).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); }); expect(said).toHaveBeenCalledWith({ type: 'NEARBY', page: '/direct' });
    expect([undefined, {}, { effectiveType: '4g', type: 'wifi' }].map((c) => mayFetch(c))).toEqual([true, true, true]);
    expect([{ saveData: true }, { type: 'cellular' }, { effectiveType: 'slow-2g' }, { effectiveType: '3g' }].map((c) => mayFetch(c))).toEqual([false, false, false, false]);
  });
  it('nothing is asked for with no network, nor in a browser that cannot make the link', async () => {
    online = false; await keepDirect(); expect(said).not.toHaveBeenCalled();
    online = true; vi.stubGlobal('RTCPeerConnection', undefined); await keepDirect(); expect(said).not.toHaveBeenCalled(); expect(await directHere()).toBe(false);
  });
  it('the service worker answers to that message with that page', () => { expect(readFileSync('public/sw.js', 'utf8')).toMatch(/event\.data\.page === DIRECT \? DIRECT : NEARBY/); });
});
describe('offered with no internet', () => {
  it('in the chat, only when it would open', async () => {
    await show(SyncStatusStrip); expect(links()).toEqual([]);
    await network(false); expect(links()).toEqual(['/direct']);
    await network(true); expect(links()).toEqual([]);
    kept = []; await network(false); expect(links()).toEqual([]);
  });
  it('in the bar of a conversation too', () => { expect(readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toMatch(/Messages will be sent when you reconnect\."\)\}<\/>\}<DirectWay offline \/>/); });
  it('where the chat cannot open: Bluetooth first for whoever has it', async () => {
    online = false; await show(NearbyWayIn); expect(links()).toEqual(['/direct']); expect(box.textContent).toContain('somebody next to you');
    localStorage.setItem((await import('@/lib/nearby/mark')).HERE, '1'); await network(false); expect(links()).toEqual(['/nearby', '/direct']);
    kept = []; localStorage.clear(); await network(true); await network(false); expect(box.innerHTML).toBe('');
  });
  it('Settings has its row, in every browser', () => { expect(readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8')).toMatch(/\{ id: 'direct', label: 'Direct link'[^\n]*href: '\/direct' \}/); });
});
