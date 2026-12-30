"use client";
/**
 * hooks/useSecretChats.ts: which chats are secret, on this device.
 *
 * Per conversation (29 Nov 2026): it used to be one switch for the whole app. Since 30 Dec 2026 it is of the two people in the chat
 * (lib/chat/secret-chat.ts). In a group it is still each one's own, for what they write: one person does not decide for everybody.
 */
import { useCallback, useRef, useState } from 'react';
import { clampFutureMs } from '@/lib/chat/cleared-chats';
import { readSecretSignal, secretSignal } from '@/lib/chat/secret-chat';

const LIST = 'hl_secret_chats_v1';
/** When each chat was last turned on or off: a message about it from before that says nothing new. */
const TIMES = 'hl_secret_chats_at_v1';
const load = <T,>(key: string, empty: T): T => { try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? empty; } catch { return empty; } };
const store = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
const isPerson = (peer: string) => /^0x[0-9a-f]{40}$/.test(peer);

export interface SecretChats {
  has(peer: string | null | undefined): boolean;
  /** The person turns it on or off here. In a chat of two, the other one is told. */
  set(peer: string, on: boolean): void;
  /** A message of the chat, when it speaks of this. True if it does: it is not shown. `live`: it has just arrived. */
  hear(peer: string | null | undefined, content: unknown, sentAt: number, live?: { mine: boolean }): boolean;
  /** Another device of this person says how a chat is. */
  sync(peer: string, on: boolean): void;
}

export function useSecretChats(o: {
  /** Keeps it for the person's other devices. */
  keep: (peer: string, on: boolean) => void;
  /** Sends a message to that person. */
  send: (peer: string, content: string) => void;
  /** The other person has just changed it. */
  told: (peer: string, on: boolean) => void;
}): SecretChats {
  const [peers, setPeers] = useState<ReadonlySet<string>>(() => new Set(load<string[]>(LIST, [])));
  const now = useRef(peers); // read by the stream, which does not wait for a render
  const ask = useRef(o); ask.current = o;

  const put = useCallback((peer: string, on: boolean): boolean => {
    if (now.current.has(peer) === on) return false;
    const next = new Set(now.current);
    if (on) next.add(peer); else next.delete(peer);
    now.current = next;
    setPeers(next);
    store(LIST, [...next]);
    return true;
  }, []);
  const has = useCallback((peer: string | null | undefined) => !!peer && now.current.has(peer.toLowerCase()), []);
  const set = useCallback((who: string, on: boolean) => {
    const peer = who.toLowerCase();
    if (!put(peer, on)) return;
    store(TIMES, { ...load(TIMES, {}), [peer]: Date.now() });
    ask.current.keep(peer, on);
    if (isPerson(peer)) ask.current.send(who, secretSignal(on));
  }, [put]);
  const hear = useCallback((who: string | null | undefined, content: unknown, sentAt: number, live?: { mine: boolean }) => {
    const on = readSecretSignal(content);
    if (on === null) return false;
    const peer = (who ?? '').toLowerCase();
    if (!isPerson(peer)) return true;
    const times = load<Record<string, number>>(TIMES, {});
    const at = clampFutureMs(sentAt, Date.now(), undefined, 'secret_chat');
    if (at <= (times[peer] ?? 0)) return true;
    store(TIMES, { ...times, [peer]: at });
    if (put(peer, on)) {
      ask.current.keep(peer, on);
      if (live && !live.mine) ask.current.told(peer, on);
    }
    return true;
  }, [put]);
  const sync = useCallback((peer: string, on: boolean) => { put(peer.toLowerCase(), on); }, [put]);

  // A new object when the chats change, so that whoever draws it draws it again.
  const api = useRef<SecretChats | null>(null);
  const drawn = useRef<ReadonlySet<string> | null>(null);
  if (!api.current || drawn.current !== peers) { api.current = { has, set, hear, sync }; drawn.current = peers; }
  return api.current;
}
