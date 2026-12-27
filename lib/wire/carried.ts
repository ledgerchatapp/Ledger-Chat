/**
 * lib/wire/carried.ts: what a group of the old network is called in ours, for whoever goes on with it
 * (engine/crates/wire-core/src/old.rs).
 *
 * The name comes from the old one and from the account that goes on with it, so nobody else can take its place, and anybody who
 * knows both can work it out. A person who had the group has all that in their history. One who joins a community later does not:
 * our server tells them the old name of the channel and who runs the community, and that is enough.
 */
import { sha256 } from '@noble/hashes/sha2';
import { concatBytes, utf8ToBytes } from '@noble/hashes/utils';
import { wireAccount } from './account';
import { fromHex, toHex } from './core';

const OLD = /^[0-9a-f]{32}$/;

/** The first 32 digits, which is how the app calls a conversation. */
export function carriedId(old: string, account: string): string {
  const nonce = sha256(concatBytes(utf8ToBytes('wire/carried/v1'), fromHex(old)));
  return toHex(sha256(concatBytes(utf8ToBytes('wire/channel/v1'), fromHex(account), nonce))).slice(0, 32);
}

/** Old name → the names that it can have here. */
const possible = new Map<string, Set<string>>();
const MANY = 2_000;

/** Our server says that a channel was this group, and that these people run its community. */
export function noteCarried(old: unknown, addresses: readonly unknown[]): void {
  const id = String(old ?? '').toLowerCase();
  if (!OLD.test(id) || (possible.size >= MANY && !possible.has(id))) return;
  const names = possible.get(id) ?? new Set();
  for (const a of addresses.slice(0, 50)) {
    const account = wireAccount(String(a ?? ''));
    if (account) names.add(carriedId(id, account));
  }
  possible.set(id, names);
}
/** What a group of here was called there, if our server named it. */
export function calledBefore(name: string): string | undefined {
  for (const [old, names] of possible) if (names.has(name)) return old;
  return undefined;
}
