'use client';
/** "Is it still the same person?" for the chat that is open, and "is this new device yours?" (docs/design/SAME_PERSON.md). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isPasskeySession } from '@/lib/g8/passkeySession';
import { getSelfLink } from '@/lib/link/channel';
import type { Status } from '@/lib/same-person/core';
import { SAME_PERSON_EVENT, answerFor, askDocument, checkPeer, confirmPeer, finishTelling, lastStatus, myDevices, myDevicesNow, samePersonOn, setCurrent, shareWith, type MyDevices } from '@/lib/same-person/service';
import { ANSWER_NOW_EVENT, LATER_MS, isPutOff, putOff } from '@/lib/same-person/later';

type Devices = { inboxId: string; ids: string[] };
export interface SamePerson {
  /** The chat's client is there: a passport request can be picked up again. */
  ready: boolean;
  /** About the person of the open chat; null while there is nothing to say. */
  status: Status | null;
  mine: MyDevices;
  /** What the chat has just read of their devices. */
  check: (peer: string, devices: Devices, before: { inbox: string; ids: string[] } | null) => void;
  /** Runs it at once, or, when we cannot confirm who it is, shows why first. */
  guard: (peer: string, run: () => void) => void;
  /** The person whose payment waits for you to be sure. */
  held: string | null;
  release: () => void;
  confirm: (peer: string, share: boolean) => Promise<void>;
  answer: (id: string, yes: boolean) => Promise<void>;
  later: (id: string) => void;
}

/**
 * Only a device that holds the account says which ones are yours. A computer linked from the phone has no passkey to ask for, so
 * whoever sat at it could let in another device, or throw one out of your contacts' trust, with a tap (30 Dec 2026). The phone asks.
 */
export const holdsAccount = (owner: string): boolean => !getSelfLink(owner) || isPasskeySession(owner);

const NOTHING: MyDevices = { asks: [], self: null, passport: false };
/** Devices of mine are looked at on opening, on coming back and when something is said; not more often than this. */
const MINE_EVERY_MS = 60_000;
/** Something was said: looked at now, and what is said in the next moments, all together. A yes is told in every chat. */
const HEARD_EVERY_MS = 2_000;
/** A look that does not end by then no longer keeps the next one waiting; what it brings, if it comes, is still taken. */
const LOOK_WAIT_MS = 30_000;

export function useSamePerson(client: any, owner: string | null | undefined, peer: string | null | undefined, nameOf: (address: string) => string): SamePerson {
  const on = samePersonOn() && !!client && !!owner;
  const me = String(owner ?? '').toLowerCase();
  const [status, setStatus] = useState<{ peer: string; s: Status } | null>(null);
  const [mine, setMine] = useState<MyDevices>(NOTHING);
  const [held, setHeld] = useState<string | null>(null);
  const last = useRef<{ peer: string; devices: Devices } | null>(null);
  const names = useRef(nameOf);
  names.current = nameOf;
  const looked = useRef(0);
  /** Whose devices are on the screen: what a look brings for a client that is no longer the one is left out. */
  const now = useRef<unknown>(null);
  now.current = client;
  /** Answered or put off here, and until when: not asked again before, whatever a slower look at the devices says. */
  const closed = useRef(new Map<string, number>());
  /** An answer that did not get through: its question stays, to try again. */
  const failed = useRef(new Map<string, MyDevices['asks'][number]>());
  useEffect(() => { failed.current.clear(); setMine(NOTHING); }, [me]);
  const asks = useRef<MyDevices['asks']>([]);
  asks.current = mine.asks;
  const open = useCallback((list: MyDevices['asks']) => !holdsAccount(me) ? [] : [...list, ...[...failed.current.values()].filter((f) => !list.some((a) => a.id === f.id))].filter((a) => !((closed.current.get(a.id) ?? 0) > Date.now()) && !isPutOff(me, a.id)), [me]);

  useEffect(() => {
    const now = (e: Event) => { closed.current.delete((e as CustomEvent<string>).detail); setMine((m) => ({ ...m, asks: open(myDevicesNow(me)?.asks ?? m.asks) })); };
    window.addEventListener(ANSWER_NOW_EVENT, now);
    return () => window.removeEventListener(ANSWER_NOW_EVENT, now);
  }, [me, open]);

  const check = useCallback((who: string, devices: Devices, before: { inbox: string; ids: string[] } | null) => {
    if (!on) return;
    last.current = { peer: who, devices };
    void checkPeer(client, me, who, devices, (a) => names.current(a), before)
      .then((s) => { if (last.current?.peer === who) setStatus({ peer: who, s }); })
      .catch(() => {});
    void shareWith(client, me, devices.inboxId.toLowerCase());
  }, [client, me, on]);

  /** One look at a time: asked for again meanwhile, one more when it ends. */
  const lookAtMine = useMemo(() => {
    let busy = false, more = false;
    return async (): Promise<void> => {
      if (!on) return;
      if (busy) { more = true; return; }
      busy = true;
      do {
        more = false;
        looked.current = Date.now();
        // Without network nothing is known, which is not «there is nothing to ask»: what is on the screen stays.
        const look = myDevices(client, me).then((m) => { if (now.current === client) setMine({ ...m, asks: open(m.asks) }); }, () => {});
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([look, new Promise<void>((go) => { timer = setTimeout(go, LOOK_WAIT_MS); })]);
        clearTimeout(timer);
      } while (more && now.current === client);
      busy = false;
    };
  }, [client, me, on, open]);

  // Settings has no client of its own: the passport is linked to the device of this chat (lib/same-person/service.ts).
  useEffect(() => { if (on) setCurrent(client, me); return () => setCurrent(null, ''); }, [client, me, on]);

  useEffect(() => {
    if (!on) return;
    void askDocument(client, me).catch(() => {}).then(lookAtMine).then(() => finishTelling(client, me)).catch(() => {});
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - looked.current > MINE_EVERY_MS) void lookAtMine(); };
    let at = 0, soon: ReturnType<typeof setTimeout> | null = null;
    const listen = () => { soon = null; at = Date.now(); void lookAtMine(); if (last.current) check(last.current.peer, last.current.devices, null); };
    const heard = () => { if (soon) return; const left = at + HEARD_EVERY_MS - Date.now(); if (left <= 0) listen(); else soon = setTimeout(listen, Math.min(left, HEARD_EVERY_MS)); };
    document.addEventListener('visibilitychange', again);
    window.addEventListener(SAME_PERSON_EVENT, heard);
    const t = setInterval(again, 5 * MINE_EVERY_MS);
    return () => { clearInterval(t); if (soon) clearTimeout(soon); document.removeEventListener('visibilitychange', again); window.removeEventListener(SAME_PERSON_EVENT, heard); };
  }, [check, client, lookAtMine, me, on]);

  const guard = useCallback((who: string, run: () => void) => {
    const s = samePersonOn() && me && who ? lastStatus(me, who) : null;
    if (s && s.state !== 'same') { setStatus({ peer: who, s }); setHeld(who); } else run();
  }, [me]);
  const confirm = useCallback(async (who: string, share: boolean) => {
    // Kept on this device at once; telling them goes on behind, and a chat that does not answer does not hold the sheet.
    void confirmPeer(client, me, who, share).catch(() => {});
    const s = lastStatus(me, who);
    setHeld(null);
    if (s) setStatus({ peer: who, s });
  }, [client, me]);
  const answer = useCallback(async (id: string, yes: boolean) => {
    const ask = asks.current.find((a) => a.id === id);
    try {
      if (!holdsAccount(me)) throw new Error('LINKED_DEVICE'); // linked while the question was on the screen
      await answerFor(client, me, id, yes);
      // The question leaves the screen now. It used to stay until all the chats had been read again, after saying «Done» (28 Dec 2026).
      closed.current.set(id, Infinity);
      failed.current.delete(id);
    } catch (e) {
      // «It is not mine» and it is still in the account: closing the question here would leave it there without a word.
      if (ask) failed.current.set(id, yes ? ask : { ...ask, refused: true });
      throw e;
    } finally {
      setMine((m) => ({ ...m, asks: open(m.asks) }));
      void lookAtMine();
    }
  }, [client, lookAtMine, me, open]);
  const later = useCallback((id: string) => { closed.current.set(id, Date.now() + LATER_MS); putOff(me, id); failed.current.delete(id); setMine((m) => ({ ...m, asks: open(m.asks) })); }, [me, open]);

  return { ready: on, status: status && peer && status.peer.toLowerCase() === peer.toLowerCase() ? status.s : null, mine, check, guard, held, release: useCallback(() => setHeld(null), []), confirm, answer, later };
}
