/**
 * lib/chat/chat-lock.ts: the lock of one chat, «Lock chat with PIN» in its details.
 *
 * It is a curtain on the devices of one person: a mark for the chat, which follows the account (lib/sync), and the PIN of the
 * account, which the server checks. The mark is put on only once the person has shown a PIN that works, and it is taken off when
 * the server says that the account has none: a lock that nobody can open protects nothing.
 */
import { setSynced } from '@/lib/sync/runtime';

const mark = (peer: string) => 'ledger_locked_' + peer.toLowerCase();

export function chatIsLocked(peer: string | null | undefined): boolean {
  if (!peer) return false;
  try { return typeof localStorage !== 'undefined' && !!localStorage.getItem(mark(peer)); } catch { return false; }
}

export function setChatLock(account: string | null | undefined, peer: string, on: boolean): void {
  try { if (on) localStorage.setItem(mark(peer), '1'); else localStorage.removeItem(mark(peer)); } catch { /* storage closed */ }
  if (account) { try { setSynced(account, { [`locked:${peer.toLowerCase()}`]: on ? true : null }); } catch { /* the next change takes it */ } }
}
