'use client';
/** lib/nearby in React: the account's nearby messages, their contacts and one chat, kept up to date. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppState } from '@/lib/nearby/bridge';
import type { Contact, NearMessage } from '@/lib/nearby/store';
import type { NearWith } from '@/lib/nearby/live';
import { appHasNear } from '@/lib/edition/play';
import { nearHere } from '@/lib/nearby/mark';

const OFF: AppState = { on: false, why: 'off', near: 0, carried: 0, waiting: 0 };
const live = () => import('@/lib/nearby/live');

export interface NearView { ready: boolean; here: boolean; state: AppState; contacts: Contact[]; thread: NearMessage[] }

/** `account` null: the last one that used it here, which is what there is with no network. */
export function useNear(account: string | null, peer: string | null): NearView & { account: string | null } {
  const [view, setView] = useState<NearView>({ ready: false, here: false, state: OFF, contacts: [], thread: [] });
  const [who, setWho] = useState<string | null>(account);
  useEffect(() => {
    let alive = true, stop = () => {}, clock: ReturnType<typeof setTimeout> | undefined;
    void live().then(async (l) => {
      const mine = account ?? l.nearAccount();
      if (!alive) return;
      setWho(mine);
      if (!mine) { setView((v) => ({ ...v, ready: true })); return; }
      const n = l.startNear(mine);
      let turn = 0;
      const read = async () => {
        const t = ++turn;
        const [contacts, thread] = await Promise.all([n.contacts(), peer ? n.thread(peer) : []]);
        if (!alive || t !== turn) return;
        setView({ ready: true, here: n.here || nearHere(), state: n.state, contacts, thread });
        // A disappearing message goes when its time is up, also with the screen open.
        clearTimeout(clock);
        if (thread.length) clock = setTimeout(() => void read().catch(() => {}), Math.min(Math.max(200, Math.min(...thread.map(l.endsAt)) - Date.now() + 50), 3600_000));
      };
      const off = n.onChange(() => void read().catch(() => {}));
      stop = () => { off(); clearTimeout(clock); };
      await read();
    }).catch(() => { if (alive) setView((v) => ({ ...v, ready: true })); });
    return () => { alive = false; stop(); };
  }, [account, peer]);
  return { ...view, account: who };
}

export interface NearContactRow { with: NearWith | 'turn-on'; tap: () => Promise<'ready' | 'asked' | 'off' | 'open' | 'error'> }
/** The row of a contact's info. Null outside the Android app, in a group, and for whoever has no address. */
export function useNearContact(client: unknown, account: string, peer: string, name: string, group: boolean): NearContactRow | null {
  const usable = typeof window !== 'undefined' && appHasNear() && !group && /^0x[0-9a-f]{40}$/i.test(peer) && !!account;
  const near = useNear(usable ? account : null, null);
  const [state, setState] = useState<NearWith>('off');
  const contact = near.contacts.find((c) => c.peer === peer.toLowerCase());
  useEffect(() => { let alive = true; void live().then((l) => { if (alive) setState(contact ? l.nearWith(contact) : 'off'); }); return () => { alive = false; }; }, [contact]);
  const tap = useCallback(async () => {
    if (!near.here || !near.state.on) return 'open' as const;
    try {
      const l = await live();
      if (state === 'ready' || state === 'asked') { await l.near()?.disable(peer); return 'off' as const; }
      return await l.enableNear(client as never, peer, name);
    } catch { return 'error' as const; }
  }, [near.here, near.state.on, state, client, peer, name]);
  if (!usable) return null;
  return { with: near.here && near.state.on ? state : 'turn-on', tap };
}

type Bubble = { id: string; senderInboxId?: string; content?: unknown; sentAtNs?: number };
/**
 * Nearby messages in the chat. `send` writes one nearby and says whether it went; `became` tells the number its bubble has now;
 * `reaches`, whether the person of the open chat can be written to by Bluetooth now.
 * Outside the Android app it does nothing.
 */
export function useNearChat(o: { account: string | null | undefined; client: unknown; open: string | null; offline: boolean; show: (m: Bubble) => void; delivered: (id: string) => void }) {
  const { account, client, open, offline } = o;
  const latest = useRef(o);
  latest.current = o;
  const [reaches, setReaches] = useState(false);
  useEffect(() => {
    if (!account || !appHasNear()) return;
    let stop = () => {}, alive = true;
    void live().then((l) => {
      const n = l.startNear(account);
      const look = () => { const to = latest.current.open; void (to ? n.can(to) : Promise.resolve('off')).then((r) => { if (alive) setReaches(r === 'sent'); }).catch(() => {}); };
      if (alive) { stop = n.onChange(look); look(); }
    }).catch(() => {});
    return () => { alive = false; stop(); };
  }, [account, open]);
  // Its page has to open with no network: the service worker keeps it while there is one.
  useEffect(() => { if (!offline && nearHere()) void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'NEARBY' })).catch(() => {}); }, [offline, reaches]);
  useEffect(() => {
    const came = (e: Event) => latest.current.show((e as CustomEvent<Bubble>).detail);
    const arrived = (e: Event) => latest.current.delivered((e as CustomEvent<{ id: string }>).detail.id);
    window.addEventListener('hl:near-in', came);
    window.addEventListener('hl:near-delivered', arrived);
    return () => { window.removeEventListener('hl:near-in', came); window.removeEventListener('hl:near-delivered', arrived); };
  }, []);
  useEffect(() => { if (client && open && !offline && nearHere()) void live().then((l) => l.renewNear(client as never, open)).catch(() => {}); }, [client, open, offline]);
  const send = useCallback(async (peer: string, text: string, bubble: string, at: number): Promise<boolean> => {
    if (!nearHere()) return false;
    try { return (await (await live()).sendNear(peer, text, at, bubble)) === 'sent'; } catch { return false; }
  }, []);
  /** The bubble that had `from` has `to`: its copy went out by the internet. */
  const became = useCallback((peer: string, from: string, to: string) => {
    if (nearHere()) void live().then((l) => l.sentTwice(peer, from, to)).catch(() => {});
  }, []);
  return { send, became, reaches };
}
