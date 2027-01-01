// @vitest-environment jsdom
/** The operator's panel keeps itself up to date (components/operator/live.ts). The panel is the real one; the server and the stream are made here. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => React.createElement('a', p) }));

class Stream {
  static all: Stream[] = []; static get last() { return Stream.all[Stream.all.length - 1]; }
  readyState = 0; onerror: (() => void) | null = null; closed = false; private on = new Map<string, ((e: unknown) => void)[]>();
  constructor(public url: string) { Stream.all.push(this); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, [...(this.on.get(k) ?? []), f]); }
  say(k: string, data: unknown = {}) { for (const f of this.on.get(k) ?? []) f({ data: JSON.stringify(data) }); }
  close() { this.closed = true; this.readyState = 2; }
}
type Ticket = { id: string; ref: string; subject: string; status: string; category: string; priority: string; email: string; updatedAt: string; messages: { id: string; author: string; body: string; createdAt: string }[] };
const NOW = '2027-01-01T10:00:00.000Z';
const ticket = (n: number, more: Partial<Ticket> = {}): Ticket => ({ id: `id-${n}`, ref: `LC-AAAAA${n}`, subject: `Asunto ${n}`, status: 'OPEN', category: 'other', priority: 'normal', email: 'ana@example.org', updatedAt: NOW, messages: [{ id: `m-${n}`, author: 'user', body: `Hola ${n}`, createdAt: NOW }], ...more });
let server: { tickets: Ticket[]; reports: number; review: number; down: boolean; operator: boolean }, asked: string[], hold: (() => void)[] | null, root: Root, box: HTMLElement, seen: DocumentVisibilityState;

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date(NOW)); Stream.all = []; asked = []; hold = null; seen = 'visible';
  server = { tickets: [ticket(1)], reports: 0, review: 0, down: false, operator: true };
  window.history.replaceState(null, '', '/operator?tab=tickets'); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => seen });
  vi.stubGlobal('EventSource', Stream); vi.stubGlobal('scrollTo', vi.fn()); Element.prototype.scrollTo = (() => undefined) as never;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    asked.push(`${init.method ?? 'GET'} ${url}`); const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (server.down) throw new TypeError('offline');
    const answer = (): Response => {
      if (url.endsWith('/me')) return json({ operator: server.operator });
      if (url.endsWith('/summary')) return json({ reports: server.reports, review: server.review, tickets: server.tickets.filter((t) => t.status === 'OPEN').length });
      const one = url.match(/tickets\/(id-\d+)$/); const t = one && server.tickets.find((x) => x.id === one[1]);
      if (t && init.method === 'POST') { t.messages = [...t.messages, { id: `r${t.messages.length}`, author: 'operator', body: JSON.parse(String(init.body)).body, createdAt: NOW }]; t.status = 'WAITING_USER'; return json({ ok: true }); }
      if (t) return json({ ticket: t }); if (url.includes('/tickets')) return json({ tickets: server.tickets }); if (url.includes('/reports')) return json({ groups: [] });
      return json({});
    };
    const now = answer(); if (hold) await new Promise<void>((ok) => hold!.push(ok)); return now;
  });
});
afterEach(async () => { await act(async () => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = ''; });

const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
async function open(live = true) {
  const { OperatorPanel } = await import('@/components/operator/OperatorPanel');
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
  await act(async () => { root.render(React.createElement(OperatorPanel)); }); await settle();
  if (live) { await act(async () => { Stream.last.say('hello', { mode: 'live' }); }); await settle(); }
  asked.length = 0;
}
const event = async () => { await act(async () => { Stream.last.say('operator'); }); await settle(); };
const text = () => box.textContent ?? ''; const press = (label: string) => act(async () => { [...box.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!.click(); });
const type = (v: string) => act(async () => { const a = box.querySelector('textarea')!; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(a, v); a.dispatchEvent(new Event('input', { bubbles: true })); });

describe('a ticket arrives with the panel open', () => {
  it('it is on the screen, and in the numbers, with two small questions and no «Loading…»', async () => {
    await open(); expect(text()).toContain('Updates on its own'); expect(text()).not.toContain('Asunto 2');
    const painted: string[] = []; const watch = new MutationObserver(() => painted.push(text())); watch.observe(box, { childList: true, subtree: true, characterData: true });
    server.tickets = [ticket(2), ticket(1)]; await event(); watch.disconnect();
    expect(text()).toContain('Asunto 2'); expect(document.title).toBe('(2) Operator | Ledger Chat'); expect(painted.join()).not.toContain('Loading');
    expect(asked.sort()).toEqual(['GET /api/operator/summary', 'GET /api/operator/tickets?status=active']);
  });
  it('an event that changes nothing paints nothing', async () => {
    await open(); let changes = 0; const watch = new MutationObserver((m) => { changes += m.length; }); watch.observe(box, { childList: true, subtree: true, characterData: true, attributes: true });
    await event(); watch.disconnect(); expect(changes).toBe(0);
  });
  it('a burst while one question is on its way is one more question, and the last state is shown', async () => {
    await open(); hold = []; await event(); server.tickets = [ticket(3), ticket(2), ticket(1)]; await event(); await event(); await event();
    const wait = hold; expect(asked.filter((a) => a.includes('/tickets?'))).toHaveLength(1); hold = null; await act(async () => { wait.forEach((ok) => ok()); }); await settle();
    expect(asked.filter((a) => a.includes('/tickets?'))).toHaveLength(2); expect(text()).toContain('Asunto 3');
  });
});

describe('with a conversation open', () => {
  it('the reply of the person appears, and what the operator was writing stays', async () => {
    await open(); await press('Asunto 1'); await settle(); await type('Estoy mirándolo'); asked.length = 0;
    server.tickets[0] = { ...server.tickets[0], messages: [...server.tickets[0].messages, { id: 'm-9', author: 'user', body: 'Ya funciona', createdAt: NOW }] }; await event();
    expect(text()).toContain('Ya funciona'); expect(box.querySelector('textarea')!.value).toBe('Estoy mirándolo'); expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(asked.sort()).toEqual(['GET /api/operator/summary', 'GET /api/operator/tickets/id-1']); // not the list behind it
    server.tickets = [ticket(2), server.tickets[0]]; await event(); await press('Back to tickets'); await settle(); expect(text()).toContain('Asunto 2');
  });
  it('the answer is sent once, appears, and empties the box; if it fails, the words stay', async () => {
    await open(); await press('Asunto 1'); await settle(); await type('Hola, Ana'); asked.length = 0;
    await act(async () => { const b = [...box.querySelectorAll('button')].find((x) => x.textContent === 'Send answer')!; b.click(); b.click(); }); await settle();
    expect(asked.filter((a) => a.startsWith('POST'))).toHaveLength(1); expect(box.querySelector('[role=log]')!.textContent).toContain('Hola, Ana'); expect(box.querySelector('textarea')!.value).toBe('');
    await type('Otra cosa'); server.down = true; await press('Send answer'); await settle(); expect(box.querySelector('textarea')!.value).toBe('Otra cosa'); expect(text()).toContain('Not saved. Try again.');
  });
  it('each ticket keeps its own draft', async () => {
    server.tickets = [ticket(2), ticket(1)]; await open(); await press('Asunto 1'); await settle(); await type('para el uno'); await press('Back to tickets'); await press('Asunto 2'); await settle();
    expect(box.querySelector('textarea')!.value).toBe(''); await press('Back to tickets'); await press('Asunto 1'); await settle(); expect(box.querySelector('textarea')!.value).toBe('para el uno');
  });
});

describe('what it costs', () => {
  it('connected and quiet: one connection, and a look every five minutes', async () => {
    await open(); const pings = async (ms: number) => { for (let at = 0; at < ms; at += 25_000) { await act(async () => { Stream.last.say('ping'); }); await settle(25_000); } };
    await pings(4 * 60_000); expect(asked).toEqual([]); await pings(75_000); expect(asked).toHaveLength(2);
    expect(Stream.all.filter((s) => !s.closed).length).toBeLessThanOrEqual(1);
  });
  it('out of sight: only the number of the tab; in sight again: the list, once', async () => {
    await open(); seen = 'hidden'; server.tickets = [ticket(2), ticket(1)]; await event(); expect(asked).toEqual(['GET /api/operator/summary']); expect(document.title).toContain('(2)');
    seen = 'visible'; await act(async () => { document.dispatchEvent(new Event('visibilitychange')); }); await settle(); expect(text()).toContain('Asunto 2'); expect(asked.filter((a) => a.includes('/tickets?'))).toHaveLength(1);
  });
  it('without the stream it asks by itself every twenty seconds, and says that it is not connected', async () => {
    await open(false); expect(text()).toContain('Connecting…'); server.tickets = [ticket(2), ticket(1)]; await settle(25_000); expect(text()).toContain('Asunto 2');
    seen = 'hidden'; asked.length = 0; await settle(120_000); expect(asked).toEqual([]);
  });
  it('offline for a while: what was on the screen stays, and it catches up', async () => {
    await open(); server.down = true; await event(); expect(text()).toContain('Asunto 1'); server.down = false; server.tickets = [ticket(2), ticket(1)]; await event(); expect(text()).toContain('Asunto 2');
  });
  it('who is not the operator opens no connection and asks for nothing', async () => { server.operator = false; await open(false); expect(Stream.all).toEqual([]); expect(asked).toEqual([]); expect(text()).toContain('This page is for the Ledger Chat operator.'); });
  it('leaving the page closes the connection', async () => { await open(); await act(async () => root.unmount()); expect(Stream.all.every((s) => s.closed)).toBe(true); root = createRoot(document.createElement('div')); });
});
