// @vitest-environment jsdom
/** Who opened a ticket in the app sees the answer arrive (components/support/SupportCenter.tsx, lib/support/tell-person.ts). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const h = vi.hoisted(() => ({ query: '', told: [] as unknown[][], pushed: [] as unknown[][] }));
vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => React.createElement('a', p) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(h.query) }));
vi.mock('@/lib/events/publish', () => ({ publishUserEvent: async (...a: unknown[]) => { h.told.push(a); } }));
vi.mock('@/lib/push/notifyOwnDevices', () => ({ notifyOwnDevices: async (...a: unknown[]) => { h.pushed.push(a); return true; } }));

class Stream { static last: Stream | null = null; readyState = 1; on = new Map<string, (e: unknown) => void>(); onerror = null; constructor() { Stream.last = this; } addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); } say(k: string) { this.on.get(k)?.({ data: '{"mode":"live"}' }); } close() { this.readyState = 2; } }
const ID = '00000000-0000-4000-8000-000000000001', NOW = '2027-01-02T08:00:00.000Z';
let ticket: { id: string; ref: string; category: string; subject: string; status: string; priority: string; createdAt: string; updatedAt: string; messages: { id: string; author: string; body: string; createdAt: string }[] }, has: boolean, asked: string[], root: Root, box: HTMLElement;
beforeEach(() => {
  h.query = ''; h.told = []; h.pushed = []; asked = []; has = true; Stream.last = null;
  ticket = { id: ID, ref: 'LC-7KQ2MD', category: 'account', subject: 'No puedo entrar', status: 'OPEN', priority: 'normal', createdAt: NOW, updatedAt: NOW, messages: [{ id: 'a', author: 'user', body: 'Hola, no puedo entrar.', createdAt: NOW }] };
  vi.stubGlobal('EventSource', Stream);
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => { asked.push(`${init.method ?? 'GET'} ${url}`); const j = (b: unknown) => new Response(JSON.stringify(b)); if (init.method === 'POST') { has = true; return j({ ticket, ok: true }); } return url.endsWith(ID) ? j({ ticket }) : j({ tickets: has ? [ticket] : [] }); });
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); document.body.innerHTML = ''; });
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((ok) => setTimeout(ok, 0)); });
async function open() { const { SupportCenter } = await import('@/components/support/SupportCenter'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box); await act(async () => root.render(React.createElement(SupportCenter))); await settle(); }
const type = (sel: string, v: string) => act(async () => { const a = box.querySelector(sel) as HTMLTextAreaElement; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(a), 'value')!.set!.call(a, v); a.dispatchEvent(new Event('input', { bubbles: true })); });
const button = (label: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

describe('the answer of Ledger Chat', () => {
  it('the notification opens its ticket, and the answer appears without losing what is being written', async () => {
    h.query = `ticket=${ID}`; await open(); expect(box.textContent).toContain('LC-7KQ2MD'); await type('#support-reply', 'Se me olvidó decir');
    ticket = { ...ticket, status: 'WAITING_USER', messages: [...ticket.messages, { id: 'b', author: 'operator', body: 'Prueba con tu passkey.', createdAt: NOW }] };
    await act(async () => Stream.last!.say('support')); await settle();
    expect(box.querySelector('[role=log]')!.textContent).toContain('Prueba con tu passkey.'); expect((box.querySelector('#support-reply') as HTMLTextAreaElement).value).toBe('Se me olvidó decir');
  });
  it('two quick taps are one ticket, and one message', async () => {
    h.query = 'category=account'; has = false; await open(); await type('input', 'No puedo entrar'); await type('textarea', 'Hola, no puedo entrar.');
    await act(async () => { button('Send ticket').click(); button('Send ticket').click(); }); await settle(); expect(asked.filter((a) => a.startsWith('POST'))).toEqual(['POST /api/support/tickets']);
    await type('#support-reply', 'Hola'); await act(async () => { button('Send').click(); button('Send').click(); }); await settle(); expect(asked.filter((a) => a.startsWith('POST'))).toHaveLength(2);
  });
  it('who has no ticket opens no connection', async () => { has = false; await open(); expect(Stream.last).toBeNull(); });
  it('the notification says the reference and not the words, waits a day, and is not for a ticket that came by email', async () => {
    const { tellPerson } = await import('@/lib/support/tell-person'); const wallet = `0x${'A'.repeat(40)}`;
    await tellPerson({ id: ID, ref: 'LC-7KQ2MD', wallet }, 'answer'); expect(h.told).toEqual([[[wallet.toLowerCase()], 'support']]);
    expect(h.pushed).toEqual([[wallet, { title: 'Ledger Chat answered you', body: 'Ticket LC-7KQ2MD', url: `/support?ticket=${ID}`, ttl: 86_400 }]]);
    await tellPerson({ id: ID, ref: 'x', wallet }, 'state'); expect(h.pushed).toHaveLength(1); await tellPerson({ id: ID, ref: 'x', wallet: 'mail:abc' }, 'answer'); expect(h.told).toHaveLength(2);
  });
});
