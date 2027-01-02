"use client";
/**
 * The operator's panel keeps itself up to date (1 Jan 2027), and so does Support for who opened a ticket (2 Jan 2027).
 *
 * One connection to the event channel of the app (/api/chat/events). Its «operator» event is a word with no data: the panel
 * then asks again, only for the numbers of the tabs and for the section on the screen. While it is connected nothing is asked
 * on a timer but every five minutes; without it, every twenty seconds, and only with the panel in sight.
 *
 * What changes on its own never touches what the operator is doing: no «Loading…», no scroll, no lost answer or selection,
 * and if the answer is the same nothing is painted.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { UserEventsClient } from '@/lib/events/client';
import type { UserEventKind } from '@/lib/events/kinds';

export const LIVE_EVERY_MS = 5 * 60_000;
export const ALONE_EVERY_MS = 20_000;

export async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...init });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}

export interface Live { /** Moves when something changed, or in case it did. */ pulse: number; /** The same, and waits until the panel is in sight. */ tick: number; connected: boolean }

/** `on`: the server said that there is something to listen to: this is the operator, or the person is signed in. */
export function useLiveEvents(kind: UserEventKind, on: boolean, make: () => UserEventsClient = () => new UserEventsClient(undefined, () => typeof EventSource === 'function', () => undefined)): Live {
  const [live, setLive] = useState<Live>({ pulse: 0, tick: 0, connected: false });
  const maker = useRef(make);
  useEffect(() => {
    if (!on) return;
    const client = maker.current(); let owed = false, last = Date.now();
    const hidden = () => document.visibilityState === 'hidden';
    const beat = () => {
      last = Date.now(); owed = hidden();
      setLive((l) => ({ ...l, pulse: l.pulse + 1, tick: owed ? l.tick : l.tick + 1 }));
    };
    const offs = [client.on(kind, beat), client.onState((s) => setLive((l) => (l.connected === (s === 'live') ? l : { ...l, connected: s === 'live' })))];
    client.start(kind);
    const timer = setInterval(() => { if (!hidden() && Date.now() - last >= (client.isLive() ? LIVE_EVERY_MS : ALONE_EVERY_MS)) beat(); }, 5_000);
    // Back in sight: what changed meanwhile, or a look if nobody was listening.
    const seen = () => { if (!hidden() && (owed || (!client.isLive() && Date.now() - last >= 5_000))) beat(); };
    document.addEventListener('visibilitychange', seen); window.addEventListener('online', seen);
    return () => { offs.forEach((off) => off()); client.stop(); clearInterval(timer); document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', seen); };
  }, [on, kind]);
  return live;
}

/**
 * What a section shows. Loads when `url` changes, saying so, and again in silence each time `tick` moves. One question at a
 * time: what arrives while one is on its way is asked once, when it ends. The answer to an old question is thrown away.
 */
export function useLive<T>(url: string | null, pick: (data: any) => T, tick: number): { data: T | null; error: string | null; again: () => Promise<void> } {
  const [shown, setShown] = useState<{ url: string | null; data: T | null; error: string | null }>({ url, data: null, error: null });
  const picker = useRef(pick); picker.current = pick;
  const s = useRef({ url: null as string | null, text: '', busy: null as Promise<void> | null, more: false });

  const ask = useCallback((target: string): Promise<void> => {
    const now = s.current;
    if (now.busy && now.url === target) { now.more = true; return now.busy; }
    const fresh = now.url !== target; if (fresh) { now.url = target; now.text = ''; now.more = false; }
    const run = (async () => {
      do {
        now.more = false;
        const r = await call(target).catch(() => ({ ok: false, status: 0, data: null as any }));
        if (now.url !== target) return;
        if (r.ok) {
          const data = picker.current(r.data), text = JSON.stringify(data) ?? '';
          if (text !== now.text) { now.text = text; setShown({ url: target, data, error: null }); } else setShown((was) => (was.error ? { ...was, error: null } : was));
        } else if (!now.text) setShown({ url: target, data: null, error: typeof r.data?.error === 'string' ? r.data.error : 'Error' });
        // With something on the screen, a silent question that fails changes nothing: the next one will say.
      } while (now.more && now.url === target);
    })().finally(() => { if (now.busy === run) now.busy = null; });
    now.busy = run;
    return run;
  }, []);

  useEffect(() => { if (url) void ask(url); else { s.current.url = null; s.current.text = ''; } }, [url, ask]);
  const first = useRef(tick);
  useEffect(() => { if (first.current === tick) return; first.current = tick; if (url) void ask(url); }, [tick, url, ask]);

  const mine = shown.url === url;
  return { data: mine ? shown.data : null, error: mine ? shown.error : null, again: useCallback(() => (url ? ask(url) : Promise.resolve()), [url, ask]) };
}
