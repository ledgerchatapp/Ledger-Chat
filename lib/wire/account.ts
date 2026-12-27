/**
 * lib/wire/account.ts: the number by which our message engine knows an account (docs/protocol/WIRE_SPEC.md, "Who is who").
 *
 * SHA-256 of "0x", the 40 digits of the address in lowercase, and "1". It is the inbox id of today, so a contact keeps the
 * number that the app already has for them. It is not a secret: anybody with a list of addresses can work it out.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

/** 64 hexadecimal digits, or null if it is not an Ethereum address. */
export function wireAccount(address: string): string | null {
  const a = address.trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(a) ? bytesToHex(sha256(utf8ToBytes(`${a}1`))) : null;
}
