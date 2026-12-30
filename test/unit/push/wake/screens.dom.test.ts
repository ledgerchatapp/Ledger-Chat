// @vitest-environment jsdom
/** What a person sees of it: the card that asks, «Will it ring?», the guide of the iPhone, and the ring inside the app (30 Dec 2026). */
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALERTS_CARD_KEY, AlertsCard, asksForAlerts } from '@/components/push/AlertsCard';
import { TryAlerts } from '@/components/push/TryAlerts';
import { GIVE_UP_MS, lookTrial } from '@/lib/push/wake/trial';
import { mayAlreadyUse } from '@/lib/calls/call-notification';

const heard = vi.hoisted(() => ({ list: [] as { k: string; at: number; seen: boolean }[], answer: 201 as number | null, start: { wait: 10 } as unknown }));
vi.mock('@/lib/push/wake/book', () => ({ heardLately: async () => heard.list }));
vi.mock('@/lib/push/wake/mine', () => ({ tryAlert: async () => heard.start, tryAnswer: async () => heard.answer }));
const DAY = 86_400_000;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (e: React.ReactElement) => { const at = document.body.appendChild(document.createElement('div')); root = createRoot(at); act(() => root!.render(e)); };
const cleanup = () => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; };
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
const says = () => document.querySelector('[role="status"]')!.textContent;
beforeEach(() => { heard.list = []; heard.answer = 201; heard.start = { wait: 10 }; localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('who is asked for the alerts', () => {
  const phone = { supported: true, permission: 'default', app: true, apple: true, coarse: true, restedAt: 0, now: 100 * DAY };
  it('an iPhone in the app of the Home Screen, a phone with Chrome; not in a tab of Safari, nor who answered already', () => {
    expect(asksForAlerts(phone)).toBe(true);
    expect(asksForAlerts({ ...phone, apple: false, app: false })).toBe(true);
    expect(asksForAlerts({ ...phone, app: false })).toBe(false);
    expect(asksForAlerts({ ...phone, apple: false, app: false, coarse: false })).toBe(false);
    for (const permission of ['granted', 'denied', null]) expect(asksForAlerts({ ...phone, permission })).toBe(false);
    expect(asksForAlerts({ ...phone, supported: false })).toBe(false);
  });
  it('who says «not now» is left alone two weeks', () => {
    expect(asksForAlerts({ ...phone, restedAt: phone.now - 13 * DAY })).toBe(false);
    expect(asksForAlerts({ ...phone, restedAt: phone.now - 15 * DAY })).toBe(true);
  });
  it('the permission is asked for inside the tap, with nothing before it: an iPhone takes no other', async () => {
    vi.stubGlobal('PushManager', class {}); vi.stubGlobal('Notification', { permission: 'default' });
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    let asked = false;
    render(React.createElement(AlertsCard, { turnOn: () => { asked = true; return Promise.resolve(true); } }));
    act(() => { button('Turn on').click(); expect(asked).toBe(true); }); // in the same turn, not after a promise
    await act(async () => {});
    expect(document.querySelector('[data-testid="alerts-card"]')).toBeNull();
    expect(Number(localStorage.getItem(ALERTS_CARD_KEY))).toBeGreaterThan(0);
  });
});

describe('«Will it ring?»', () => {
  it('says how long it took, or where it stopped', async () => {
    const due = 1_000_000;
    expect(await lookTrial('0xa', due, due + 1_000)).toBeNull();
    heard.list = [{ k: 'x', at: due - 60_000, seen: true }, { k: 'm', at: due + 500, seen: true }];
    expect(await lookTrial('0xa', due, due + 6_000)).toBeNull(); // the one of before, and a message, are not it
    expect(await lookTrial('0xa', due, due + GIVE_UP_MS)).toEqual({ at: 'failed', why: 'lost' });
    heard.answer = 403; expect(await lookTrial('0xa', due, due + 6_000)).toEqual({ at: 'failed', why: 'refused' });
    heard.list.push({ k: 'x', at: due + 1_240, seen: true });
    expect(await lookTrial('0xa', due, due + 60_000)).toEqual({ at: 'came', seconds: 1.2 });
  });
  it('from the tap to the answer, with the phone locked in between: the page was frozen and reads it when it is back', async () => {
    vi.useFakeTimers({ now: 5_000_000 });
    render(React.createElement(TryAlerts, { account: '0xa' }));
    await act(async () => { button('Try it').click(); });
    expect(says()).toMatch(/Lock the phone now\. The alert leaves in 10 s/);
    expect(button('Try it').disabled).toBe(true);
    heard.list = [{ k: 'x', at: 5_000_000 + 11_500, seen: true }];
    vi.setSystemTime(5_000_000 + 300_000); // five minutes in a pocket
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(says()).toMatch(/It arrived 1\.5 s after it left/);
  });
  it('a relay that does not answer, or was asked too much, is said', async () => {
    for (const [start, words] of [['none', /Our server did not answer/], ['unknown', /Our server did not answer/], ['later', /Too many tests/]] as const) {
      heard.start = start; render(React.createElement(TryAlerts, { account: '0xa' }));
      await act(async () => { button('Try it').click(); });
      expect(says()).toMatch(words); cleanup();
    }
  });
});

describe('answering by itself', () => {
  it('only where the microphone was allowed before, and the camera too for a video call', async () => {
    const with_ = (o: Record<string, string>) => ({ query: async ({ name }: { name: string }) => ({ state: o[name] ?? 'prompt' }) });
    expect(await mayAlreadyUse(false, with_({ microphone: 'granted' }))).toBe(true);
    expect(await mayAlreadyUse(true, with_({ microphone: 'granted' }))).toBe(false);
    expect(await mayAlreadyUse(true, with_({ microphone: 'granted', camera: 'granted' }))).toBe(true);
    expect(await mayAlreadyUse(false, with_({ microphone: 'denied' }))).toBe(false);
    expect(await mayAlreadyUse(false, { query: async () => { throw new TypeError('not known'); } })).toBe(false);
  });
});

describe('the ring inside the app', () => {
  const param = () => ({ setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  it('uses the sound that a tap woke, one for the whole page, and is cut at once', async () => {
    vi.resetModules();
    let made = 0; const cut = vi.fn(); let ctx: any;
    class Ctx { state = 'suspended'; currentTime = 0; destination = {}; constructor() { made++; ctx = this; } resume = vi.fn(async () => { this.state = Ctx.may ? 'running' : 'suspended'; }); createGain = () => ({ gain: param(), connect: vi.fn(), disconnect: cut }); createOscillator = () => ({ frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() }); static may = false; }
    vi.stubGlobal('AudioContext', Ctx); (window as any).AudioContext = Ctx;
    const { keepSoundAwake, ringVoice } = await import('@/lib/utils/sounds');
    const stop = keepSoundAwake();
    const silent = ringVoice(); await Promise.resolve();
    expect(silent.audible()).toBe(false); // opened by an alert, nobody touched it yet: the chat lets the system sound instead
    Ctx.may = true; window.dispatchEvent(new Event('pointerup')); await Promise.resolve(); await Promise.resolve();
    expect(silent.audible()).toBe(true);
    const next = ringVoice(); next.beat(); await next.close();
    expect(made).toBe(1); expect(cut).toHaveBeenCalledTimes(1);
    // An iPhone leaves it «interrupted» after a phone call or the lock: coming back wakes it.
    ctx.state = 'interrupted'; document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); await Promise.resolve();
    expect(ctx.state).toBe('running');
    stop(); ctx.state = 'suspended'; window.dispatchEvent(new Event('pointerup')); await Promise.resolve();
    expect(ctx.state).toBe('suspended');
  });
});
