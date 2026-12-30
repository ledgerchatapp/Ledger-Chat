// @vitest-environment jsdom
/**
 * The Requests panel in a page (29 Dec 2026): what it says after a tap is what the server did.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const h = vi.hoisted(() => ({ said: [] as string[], events: [] as Array<() => void> }));
vi.mock('sonner', () => { const say = (k: string) => (t: string) => { h.said.push(`${k}: ${t}`); }; return { toast: { success: say('ok'), error: say('error'), message: say('note') } }; });
vi.mock('@/lib/events/client', () => ({ userEvents: { on: (_k: string, fn: () => void) => { h.events.push(fn); return () => { h.events = h.events.filter((f) => f !== fn); }; } } }));
vi.mock('@/components/personhood/GoldTick', () => ({ GoldTickFor: () => null }));
vi.mock('@/components/chat/UserAvatar', () => ({ UserAvatar: () => null }));

import { ContactRequestsPanel } from '@/components/chat/ContactRequestsPanel';

const ME = '0x' + '1'.repeat(40), ANA = '0x' + 'a'.repeat(40);
const request = (id = 'r1', name = 'Ana Ruiz') => ({ id, fromAddress: ANA, toAddress: ME, status: 'PENDING', createdAt: new Date().toISOString(), user: { address: ANA, nickname: name, avatarUrl: null, isVerified: false, tier: 'FREE' } });
let list: any, answer: (body: any) => Response | Promise<Response>, answers: number;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
let root: Root, box: HTMLElement, opened = 0;
const accepted = vi.fn(), pending = vi.fn();
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); });
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t || b.textContent?.includes(t))!;
const open = async () => {
  await act(async () => { root.render(React.createElement(ContactRequestsPanel, { key: ++opened, myAddress: ME, onClose: () => {}, onAccepted: accepted, onPendingCount: pending })); });
  await flush();
};
const openRequest = async () => { await open(); await act(async () => { button('Ana Ruiz').click(); }); };

beforeEach(() => {
  h.said = []; h.events = []; answers = 0; accepted.mockReset(); pending.mockReset();
  list = () => json({ requests: [request()], total: 1 });
  answer = () => json({ ok: true, status: 'ACCEPTED' });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
    if (String(url).includes('/request/')) { answers += 1; return answer(JSON.parse(init.body)); }
    if (String(url).includes('contacts/request')) return list();
    return json({ notifications: [] });
  }));
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => { root.unmount(); }); document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('Requests', () => {
  it('names the person when they are accepted', async () => {
    await openRequest();
    await act(async () => { button('Accept').click(); }); await flush();
    expect(h.said).toEqual(["ok: You're now connected with Ana Ruiz!"]);
    expect(accepted).toHaveBeenCalledWith(ANA, 'Ana Ruiz');
    expect(pending).toHaveBeenLastCalledWith(0);
  });
  it('two quick taps are one answer', async () => {
    await openRequest();
    await act(async () => { const b = button('Accept'); b.click(); b.click(); }); await flush();
    expect(answers).toBe(1); expect(accepted).toHaveBeenCalledTimes(1);
  });
  it('declined on another device, or gone: it does not say «connected»', async () => {
    for (const r of [json({ ok: true, status: 'REJECTED' }), json({ error: 'Request not found' }, 404)]) {
      h.said = []; answer = () => r; list = () => json({ requests: [request()], total: 1 });
      await openRequest();
      list = () => json({ requests: [], total: 0 });
      await act(async () => { button('Accept').click(); }); await flush();
      expect(h.said).toEqual(['note: This request no longer waits for an answer.']);
      expect(accepted).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain('No pending requests');
    }
  });
  it('a list that could not be read is not «No pending requests», and can be asked for again', async () => {
    list = () => json({ error: 'x' }, 503);
    await open();
    expect(document.body.textContent).not.toContain('No pending requests');
    expect(document.querySelector('[data-testid="requests-failed"]')).toBeTruthy();
    list = () => json({ requests: [request()], total: 1 });
    await act(async () => { button('Try again').click(); }); await flush();
    expect(document.body.textContent).toContain('Ana Ruiz');
    expect(document.querySelector('[data-testid="requests-failed"]')).toBeNull();
  });
  it('one that arrives while it is open shows at once, and the count is the one of the server', async () => {
    list = () => json({ requests: [], total: 0 });
    await open();
    list = () => json({ requests: [request()], total: 240 });
    await act(async () => { h.events.forEach((f) => f()); }); await flush();
    expect(document.body.textContent).toContain('Ana Ruiz');
    expect(document.body.textContent).toContain('New · 240');
    expect(pending).toHaveBeenLastCalledWith(240);
  });
});
