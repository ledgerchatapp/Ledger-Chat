/**
 * lib/guess/game.ts: Guess me, five picks a day that somebody else tries to guess (docs/product/guess.md).
 *
 * No server takes part. The five questions of a day come out of its number, so every device has the same ones without asking
 * anybody, and what somebody picked travels inside the link, after the #, which a browser never sends to a server.
 *
 * The picks are covered, not encrypted: whoever reads this file can uncover a link. It is a game, and it says so on its page.
 */
import { QUESTIONS, type Question } from './questions';

export const GUESS_PATH = '/guess';
export const GUESS_URL = `https://ledgerchat.org${GUESS_PATH}`;
export const FIVE = 5;
/** The longest name in a link, in bytes: «Анастасия» needs 18. It also keeps the QR code small. */
export const NAME_BYTES = 20;

const DAY_MS = 86_400_000;
const FIRST = Date.UTC(2026, 11, 28) / DAY_MS;
/** The number of today, by the calendar of this device: the first is 28 December 2026. */
export const today = (now: Date = new Date()): number => Math.max(1, Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS - FIRST + 1);
/** The date of a day of the game, at noon in UTC: to be written with timeZone 'UTC'. */
export const dateOf = (day: number): Date => new Date((FIRST + day - 1) * DAY_MS + DAY_MS / 2);

// ── The five of a day ─────────────────────────────────────────────────────

/** mulberry32: the same numbers from the same seed on every device. Nothing secret comes out of it. */
const numbers = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function shuffled<T>(list: Iterable<T>, next: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const ORDER = shuffled(QUESTIONS.keys(), numbers(36093));

export interface Round { question: Question; pictures: string[] }
/** Five questions in a row of the list, which is not a multiple of five long: the same five never meet again until it has gone round five times. */
export const roundsOf = (day: number): Round[] => Array.from({ length: FIVE }, (_, i) => {
  const question = QUESTIONS[ORDER[((day - 1) * FIVE + i) % QUESTIONS.length]];
  return { question, pictures: shuffled(question.pictures, numbers(Math.imul(day, 7919) + i * 104729)).slice(0, 4) };
});

// ── The code in a link ────────────────────────────────────────────────────

/** Five places, from 0 to 3. */
export type Picks = readonly number[];
export interface Code {
  day: number;
  /** Whose it is: a number chosen at random for that day on that device. It names nobody. */
  id: number;
  /** In an answer, the `id` of whoever it answers; 0 in any other. */
  to: number;
  /** As its owner wrote it, or ''. Whoever shows it says who sent it, not this. */
  name: string;
  picks: Picks | null;
  /** In an answer, what its owner believes that the other one picked. */
  guess: Picks | null;
}

const ABC = 'abcdefghijklmnopqrstuvwxyz234567';
/** The first letter is the version, so that a later format can be told from this one. */
const CODE = 'm([a-z2-7]{18,52})';
const cover = (a: number, b: number): number => {
  let h = 2166136261 ^ Math.imul(a, 16777619) ^ Math.imul(b + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) & 0xfffff;
};
const checksum = (bytes: readonly number[]): number => bytes.reduce((h, x) => Math.imul(h ^ x, 16777619) >>> 0, 2166136261) >>> 24;
const pack = (p: Picks | null): number => (p ? p.reduce((a, x) => (a << 2) | x, 0) : 0);
const unpack = (n: number): number[] => [8, 6, 4, 2, 0].map((s) => (n >> s) & 3);

/** A name fit to be drawn: no control characters, nothing that turns the writing round, and no longer than a link carries. */
export function cleanName(name: string): string {
  let out = '';
  for (const c of name.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufffd]/g, ' ').replace(/\s+/g, ' ').trim()) {
    if (new TextEncoder().encode(out + c).length > NAME_BYTES) break;
    out += c;
  }
  return out;
}

/** [version and what it carries] [day ×2] [id ×2] [to ×2] [picks and guess, 20 bits ×3] [checksum] [name] */
export function writeCode(c: { day: number; id: number; to?: number; name?: string; picks?: Picks | null; guess?: Picks | null }): string {
  const to = c.to ?? 0, v = ((pack(c.picks ?? null) << 10) | pack(c.guess ?? null)) ^ cover(c.id, c.day);
  const name = [...new TextEncoder().encode(cleanName(c.name ?? ''))];
  const head = [16 | (c.picks ? 1 : 0) | (c.guess ? 2 : 0), c.day >> 8, c.day & 255, c.id >> 8, c.id & 255, to >> 8, to & 255, v >> 16, (v >> 8) & 255, v & 255];
  let out = 'm', acc = 0, bits = 0;
  for (const b of [...head, checksum([...head, ...name]), ...name]) {
    acc = (acc << 8) | b; bits += 8;
    while (bits > 4) { bits -= 5; out += ABC[(acc >> bits) & 31]; }
    acc &= (1 << bits) - 1;
  }
  return bits ? out + ABC[(acc << (5 - bits)) & 31] : out;
}

/** What a code says, or null: another thing, a piece missing, a letter changed, or a day that has not come anywhere yet. Never throws. */
export function readCode(code: unknown, now: number = today()): Code | null {
  const m = typeof code === 'string' && code.length <= 60 ? new RegExp(`^${CODE}$`).exec(code) : null;
  if (!m) return null;
  const b: number[] = []; let acc = 0, bits = 0;
  for (const c of m[1]) {
    acc = (acc << 5) | ABC.indexOf(c); bits += 5;
    if (bits > 7) { bits -= 8; b.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
  }
  if (b.length < 11 || b[0] >> 4 !== 1 || checksum([...b.slice(0, 10), ...b.slice(11)]) !== b[10]) return null;
  const day = (b[1] << 8) | b[2], id = (b[3] << 8) | b[4], v = ((b[7] << 16) | (b[8] << 8) | b[9]) ^ cover(id, day);
  // One day more than here: it may be tomorrow already where it was sent from.
  if (day < 1 || day > now + 1 || id === 0 || !(b[0] & 3)) return null;
  return {
    day, id, to: (b[5] << 8) | b[6], name: cleanName(new TextDecoder().decode(new Uint8Array(b.slice(11)))),
    picks: b[0] & 1 ? unpack(v >> 10) : null, guess: b[0] & 2 ? unpack(v & 1023) : null,
  };
}

export const linkOf = (code: string): string => `${GUESS_URL}#${code}`;
const LINK = new RegExp(`https://(?:www\\.)?ledgerchat\\.org${GUESS_PATH}#(${CODE})(?![a-z0-9])`);
/**
 * The game in a message of the chat: only when the message is the link and nothing else. That link is the message itself, so an
 * app that does not know the game shows a link that works, and one pasted from X or WhatsApp is played without leaving the chat.
 */
export function readMessage(text: unknown): Code | null {
  if (typeof text !== 'string' || text.length > 120) return null;
  const s = text.trim(), m = LINK.exec(s);
  return m && m[0] === s ? readCode(m[1]) : null;
}
/** The game in whatever somebody pastes: a link with words around it, or the code alone. */
export function readPasted(text: string): Code | null {
  const s = text.slice(0, 2000).trim(), m = LINK.exec(s);
  return readCode(m ? m[1] : s.replace(/^#/, ''));
}

// ── How it went ───────────────────────────────────────────────────────────

export const hitsOf = (guess: Picks, picks: Picks): boolean[] => picks.map((x, i) => x === guess[i]);
export const count = (hits: readonly boolean[]): number => hits.filter(Boolean).length;
/** One in how many guess this many or more with their eyes closed: four pictures, five times. Under three it is nothing to boast about. */
export const oneIn = (n: number): number | null => (n === 5 ? 1024 : n === 4 ? 64 : n === 3 ? 10 : null);
/** For a post: it says how it went and not what anybody picked. */
export const squares = (hits: readonly boolean[]): string => hits.map((h) => (h ? '🟩' : '⬛')).join('');
export const COVERED = '⬛'.repeat(FIVE);

/** What stands for it in the list of chats, in notices and in quotes (lib/i18n/preview.ts). */
export const GUESS_PREVIEW = 'Guess me';
