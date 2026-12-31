/**
 * lib/chat/chat-timer.ts: the time that the messages of a chat last. It belongs to the chat (31 Dec 2026).
 *
 * «Disappearing messages», next to the text field, said «messages will disappear after 10 seconds» and did it with one: the next
 * text of that chat, and what was a photo or a voice message stayed for good, on both sides. It was also carried to whichever chat
 * was opened next, and forgotten when the app was closed. The chat had a time of its own since long ago (Contact info: 24 hours, 7
 * days, 90 days), that every message obeys and that follows the person to their other devices, with room for the short ones too
 * (DISAPPEARING in lib/sync/lww.ts). Now both screens write that one, and executeSend reads it for everything it sends.
 */
import { useSyncExternalStore } from 'react';
import { timerSeconds } from '@/lib/chat/autoDelete';
import { DEVICE_SYNC_EVENT, setSynced } from '@/lib/sync/runtime';

const AS_KEPT: Record<number, string> = { 5: '5s', 10: '10s', 30: '30s', 60: '1m', 300: '5m', 3_600: '1h', 86_400: '24h', 604_800: '7d', 7_776_000: '90d' };
/** In words of lib/i18n/messages, for what says it on the screen. */
const IN_WORDS: Record<number, string> = {
  5: '5 seconds', 10: '10 seconds', 30: '30 seconds', 60: '1 minute', 300: '5 minutes', 3_600: '1 hour', 86_400: '1 day', 604_800: '7 days', 7_776_000: '90 days',
};
export const timerWords = (seconds: number): string => IN_WORDS[seconds] ?? '';

/** A payment notice says what was paid: a time of seconds would take it before anyone could look at it twice. */
export const PAYMENT_AT_LEAST_S = 3_600;

const CHANGED = 'hl:chat-timer';
const where = (peer: string) => `ledger_disappearing_${peer.toLowerCase()}`;

/** As it is kept: '10s', '24h'… 'off' when the chat has none. */
export function chatTimer(peer: string | null | undefined): string {
  if (!peer) return 'off';
  try { return localStorage.getItem(where(peer)) || 'off'; } catch { return 'off'; }
}
export const chatTimerSeconds = (peer: string | null | undefined): number => timerSeconds(chatTimer(peer));

/** From now on, for this chat, on all the person's devices. False when this device could not keep it: then it is not on. */
export function setChatTimer(account: string | null | undefined, peer: string, seconds: number | null): boolean {
  const value = seconds ? AS_KEPT[seconds] : 'off';
  if (!value) return false;
  try {
    if (value === 'off') localStorage.removeItem(where(peer)); else localStorage.setItem(where(peer), value);
  } catch { return false; }
  if (account) setSynced(account, { [`disappearing:${peer.toLowerCase()}`]: value === 'off' ? null : value });
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

function listen(heard: () => void): () => void {
  const names = [CHANGED, DEVICE_SYNC_EVENT, 'storage'];
  for (const n of names) window.addEventListener(n, heard);
  return () => { for (const n of names) window.removeEventListener(n, heard); };
}
/** The seconds of the open chat, 0 without a timer. It changes here when it is changed on another screen or device. */
export const useChatTimer = (peer: string | null | undefined): number => useSyncExternalStore(listen, () => chatTimerSeconds(peer), () => 0);
