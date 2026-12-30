/**
 * The devices of my account that wait for «is it yours?», and the ones I said are not mine and are still in it (31 Dec 2026). Signing out
 * erases what this device knew of the others, and on coming back everything in the account counted as mine. This stays
 * (hooks/useSystemSignOut.ts), without naming the account, and is empty once nothing is left to answer.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

export const UNSETTLED_KEY = 'hl.same-person.unsettled.v1';
export type Unsettled = Record<string, { at: number; refused?: true }>;

const name = (owner: string) => bytesToHex(sha256(utf8ToBytes(`${UNSETTLED_KEY}|${owner.trim().toLowerCase()}`)));
const read = (): Record<string, Unsettled> => {
  try { const v = JSON.parse(localStorage.getItem(UNSETTLED_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};

export const unsettled = (owner: string): Unsettled => read()[name(owner)] ?? {};
export function keepUnsettled(owner: string, open: Unsettled): void {
  const { [name(owner)]: _was, ...all } = read();
  if (Object.keys(open).length) all[name(owner)] = open;
  try { if (Object.keys(all).length) localStorage.setItem(UNSETTLED_KEY, JSON.stringify(all)); else localStorage.removeItem(UNSETTLED_KEY); } catch { /* full or blocked: as before, only until signing out */ }
}
