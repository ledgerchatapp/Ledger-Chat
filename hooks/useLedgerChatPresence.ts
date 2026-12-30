// hooks/useLedgerChatPresence.ts
// Network-backed presence system

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { LAST_SEEN_CHANGED_EVENT, presenceOf, type PeoplePresence } from '@/lib/chat/presencePolicy';

export interface PeerPresence {
  /** online = a Ledger Chat window of theirs is open in the foreground right now. */
  status: 'online' | 'offline';
  lastSeen: number | null;
  isTyping: boolean;
  peer: string | null;
}

/**
 * Foreground heartbeat. "Online" lasts ONLINE_WINDOW_MS (60 s) on the server; 25 s + jitter keeps it
 * steady with two beats in the window. 2 Dec 2026: was 15 s / 30 s; 40% fewer presence writes, and
 * closing or hiding the tab still says "leaving" at once.
 */
const HEARTBEAT_INTERVAL_MS = 25_000;
const HEARTBEAT_MAX_BACKOFF_MS = 60_000;

type ClientState = 'active' | 'background' | 'leaving';

const NOBODY: PeoplePresence = {};
/** The account that has already told the server to forget its presence, on this device. */
const FORGOTTEN_KEY = 'ledger_presence_forgotten';

const lastSeenChoice = () => {
  try { return localStorage.getItem('ledger_privacy_last_seen') || 'contacts'; } catch { return 'contacts'; }
};
const forgotten = {
  is: (account: string) => { try { return localStorage.getItem(FORGOTTEN_KEY) === account.toLowerCase(); } catch { return false; } },
  set: (account: string) => { try { localStorage.setItem(FORGOTTEN_KEY, account.toLowerCase()); } catch { /* said again next time */ } },
  clear: () => { try { localStorage.removeItem(FORGOTTEN_KEY); } catch { /* nothing was kept */ } },
};
const isForeground = () => typeof document === 'undefined' || document.visibilityState === 'visible';

/**
 * Presence, WhatsApp rules:
 *  - "Online" only while this person has Ledger Chat open in the foreground. A window in the
 *    background, a locked phone or a closed tab says "leaving" at once, so "Online" does not linger.
 *  - Otherwise "Last seen today at 10:42", kept 30 days; nothing when either side hides it.
 *  - Background windows do not refresh their own presence; they only read.
 *
 * What our server is told, since 30 Dec 2026:
 *  - Never which chat is open. Every question is the same and asks for all the contacts; opening a
 *    chat sends nothing, and its line is there at once because the answer already is.
 *  - Nothing at all from whoever chose Nobody, once the server has deleted what it had.
 */
export function useLedgerChatPresence(myAddress: string, activePeer: string | null) {
  const [people, setPeople] = useState<PeoplePresence>(NOBODY);

  const broadcastTyping = useCallback(() => {
    // Typing travels over XMTP (see LedgerChatV2), not this endpoint.
  }, []);

  const failuresRef = useRef(0);
  const accountRef = useRef(myAddress);
  accountRef.current = myAddress;

  const post = useCallback(async (state: ClientState, keepalive = false) => {
    if (!myAddress) return;
    const visibility = lastSeenChoice();
    const hidden = visibility === 'nobody';
    if (hidden) {
      setPeople(NOBODY);
      if (forgotten.is(myAddress)) return;
    } else {
      forgotten.clear();
    }
    try {
      const res = await fetch('/api/chat/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive,
        // The same words whatever chat is open, and whether or not one is.
        body: JSON.stringify(hidden || state === 'leaving' ? { state, visibility } : { state, visibility, people: true }),
      });
      if (accountRef.current !== myAddress) return; // another account by now
      if (!res.ok) {
        // Signed out, or the server cannot say: show nothing instead of something old.
        setPeople(NOBODY);
        if (res.status >= 500 || res.status === 429) {
          failuresRef.current = Math.min(3, failuresRef.current + 1);
        }
        return;
      }
      failuresRef.current = 0;
      if (hidden) {
        // The choice may have changed while this was in flight.
        if (lastSeenChoice() === 'nobody') forgotten.set(myAddress);
        return;
      }
      if (state === 'leaving') return;
      const data = await res.json();
      if (lastSeenChoice() === 'nobody' || accountRef.current !== myAddress) return;
      setPeople(data && typeof data.people === 'object' && data.people !== null ? data.people : NOBODY);
    } catch {
      // Network blip: keep what is shown and apply backoff on next beat.
      failuresRef.current = Math.min(3, failuresRef.current + 1);
    }
  }, [myAddress]);

  // What one account could see is not shown to the next one.
  useEffect(() => { setPeople(NOBODY); }, [myAddress]);

  useEffect(() => {
    if (!myAddress) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const scheduleNext = () => {
      if (stopped || !isForeground()) return;
      const backoff = failuresRef.current > 0
        ? Math.min(HEARTBEAT_MAX_BACKOFF_MS, HEARTBEAT_INTERVAL_MS * 2 ** (failuresRef.current - 1))
        : HEARTBEAT_INTERVAL_MS;
      const jitter = Math.floor(Math.random() * 2500);
      timer = setTimeout(() => {
        void runBeat();
      }, backoff + jitter);
    };

    const runBeat = async () => {
      if (stopped || !isForeground()) return;
      await post('active');
      scheduleNext();
    };

    const stop = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const start = () => {
      if (timer) return;
      void runBeat();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        failuresRef.current = 0;
        start();
      } else {
        stop();
        void post('leaving', true);
      }
    };
    const onLeave = () => { stop(); void post('leaving', true); };
    const onChoice = () => { void post(isForeground() ? 'active' : 'background'); };
    if (document.visibilityState === 'visible') start(); else void post('background');
    window.addEventListener(LAST_SEEN_CHANGED_EVENT, onChoice);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);
    return () => {
      stopped = true;
      stop();
      window.removeEventListener(LAST_SEEN_CHANGED_EVENT, onChoice);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [myAddress, post]);

  // Found here, on the device: a different chat asks nobody.
  const peerStatus = useMemo<PeerPresence>(() => {
    const { lastSeen, online } = presenceOf(people, activePeer);
    return { status: online ? 'online' : 'offline', lastSeen, isTyping: false, peer: activePeer };
  }, [people, activePeer]);

  return { peerStatus, broadcastTyping };
}
