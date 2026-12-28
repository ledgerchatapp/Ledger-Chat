'use client';
/**
 * lib/guess/store.ts: what this device remembers of Guess me: the picks of each day, whose picks it already tried, and who
 * guesses whom. The page /guess and the chat share it. It stays here: nothing sends it, and it holds names of people, so signing
 * out and «Delete all data» take it away (hooks/useSystemSignOut.ts, lib/settings/localWipe.ts: every key that starts with ledger_).
 */
import { useSyncExternalStore } from 'react';
import { FIVE, cleanName, count, hitsOf, type Code, type Picks } from './game';

export const GUESS_KEY = 'ledger_guess_v1';
const KEEP_DAYS = 60, KEEP_PEOPLE = 200;

/** [right, tried] */
export type Tally = [number, number];
export interface Person { name: string; /** They guess you. */ me: Tally; /** You guess them. */ them: Tally }
/** Who somebody is here: the address in a chat, the name alone in a link from outside. */
export interface Who { key: string; name: string }
export interface GuessData {
  name: string;
  /** Not in the list of chats, because the person said so. */
  hidden: boolean;
  days: Record<string, { id: number; picks: number[] }>;
  /** `day.id` of whoever was guessed: what was said. `r.day.id`: an answer already counted. */
  seen: Record<string, number[]>;
  people: Record<string, Person>;
}
const EMPTY: GuessData = { name: '', hidden: false, days: {}, seen: {}, people: {} };

const five = (x: unknown): x is number[] => Array.isArray(x) && x.length === FIVE && x.every((n) => Number.isInteger(n) && n >= 0 && n < 4);
const tally = (x: unknown): Tally => (Array.isArray(x) && x.length === 2 && x.every((n) => Number.isSafeInteger(n) && n >= 0) && x[0] <= x[1] ? [x[0], x[1]] : [0, 0]);
const record = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

/** Whatever was stored, as this file writes it. Anything else in it is left out. */
export function parseData(raw: string | null): GuessData {
  if (!raw) return EMPTY;
  try {
    const o = record(JSON.parse(raw)), d: GuessData = { name: typeof o.name === 'string' ? cleanName(o.name) : '', hidden: o.hidden === true, days: {}, seen: {}, people: {} };
    for (const [k, v] of Object.entries(record(o.days))) { const x = record(v); if (/^\d{1,5}$/.test(k) && Number.isInteger(x.id) && five(x.picks)) d.days[k] = { id: x.id as number, picks: x.picks }; }
    for (const [k, v] of Object.entries(record(o.seen))) if (/^(?:r\.)?\d{1,5}\.\d{1,5}$/.test(k) && Array.isArray(v) && (five(v) || !v.length)) d.seen[k] = v;
    for (const [k, v] of Object.entries(record(o.people))) { const x = record(v); if (k && typeof x.name === 'string') d.people[k] = { name: x.name.slice(0, 80), me: tally(x.me), them: tally(x.them) }; }
    return d;
  } catch { return EMPTY; }
}

let raw: string | null | undefined, data: GuessData = EMPTY;
const listeners = new Set<() => void>();
/** Storage may be closed (private mode): then the game works and is forgotten when the page closes. */
let memory: string | null = null;
function stored(): string | null { try { return localStorage.getItem(GUESS_KEY) ?? memory; } catch { return memory; } }
export function guessData(): GuessData {
  const now = typeof window === 'undefined' ? null : stored();
  if (now !== raw) { raw = now; data = parseData(now); }
  return data;
}
function change(edit: (d: GuessData) => void): void {
  const d = structuredClone(guessData());
  edit(d);
  const days = Object.keys(d.days).map(Number).sort((a, b) => b - a), oldest = Math.max(0, (days[0] ?? 0) - KEEP_DAYS);
  for (const k of Object.keys(d.days)) if (Number(k) <= oldest) delete d.days[k];
  for (const k of Object.keys(d.seen)) if (Number(k.replace('r.', '').split('.')[0]) <= oldest) delete d.seen[k];
  const people = Object.keys(d.people);
  for (const k of people.slice(0, Math.max(0, people.length - KEEP_PEOPLE))) delete d.people[k];
  const text = JSON.stringify(d);
  try { localStorage.setItem(GUESS_KEY, text); memory = null; } catch { memory = text; }
  listeners.forEach((f) => f());
}
function subscribe(f: () => void): () => void {
  listeners.add(f);
  const other = (e: StorageEvent) => { if (e.key === GUESS_KEY || e.key === null) f(); };
  window.addEventListener('storage', other);
  return () => { listeners.delete(f); window.removeEventListener('storage', other); };
}
export const useGuessData = (): GuessData => useSyncExternalStore(subscribe, guessData, () => EMPTY);

// ── What happens ──────────────────────────────────────────────────────────

const seenKey = (c: Pick<Code, 'day' | 'id'>) => `${c.day}.${c.id}`, answerKey = (c: Pick<Code, 'day' | 'id'>) => `r.${c.day}.${c.id}`;
const add = (d: GuessData, who: Who, side: 'me' | 'them', hits: readonly boolean[]) => {
  if (!who.key || !who.name) return;
  const p = d.people[who.key] ?? { name: who.name, me: [0, 0] as Tally, them: [0, 0] as Tally };
  delete d.people[who.key]; // the last one to play is the last to be forgotten
  d.people[who.key] = { ...p, name: who.name, [side]: [p[side][0] + count(hits), p[side][1] + hits.length] };
};

export const saveName = (name: string): void => change((d) => { d.name = cleanName(name); });
export const hideFromList = (hidden: boolean): void => change((d) => { d.hidden = hidden; });
/** Once a day: whoever has the link already would be guessing something else. */
export const pickFive = (day: number, picks: Picks): void => change((d) => {
  d.days[day] ??= { id: 1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 65_535), picks: [...picks] };
});

/** What was said the first time about these picks, or null. Only the first try counts. */
export const triedBefore = (d: GuessData, c: Pick<Code, 'day' | 'id'>): number[] | null => { const g = d.seen[seenKey(c)]; return g?.length ? g : null; };
export function guessed(c: Code, guess: Picks, who: Who): void {
  if (!c.picks || triedBefore(guessData(), c)) return;
  const picks = c.picks;
  change((d) => { d.seen[seenKey(c)] = [...guess]; add(d, who, 'them', hitsOf(guess, picks)); });
}
/** Somebody guessed on this very device: there is no code, and nothing to count twice. */
export const guessedHere = (day: number, guess: Picks, who: Who): void => change((d) => { const m = d.days[day]; if (m) add(d, who, 'me', hitsOf(guess, m.picks)); });
/** An answer to what I picked: how it went, or null if it is not for me. It is counted once, however many times it is seen. */
export function answered(c: Code, who: Who): boolean[] | null {
  const m = guessData().days[c.day];
  if (!m || !c.guess || c.to !== m.id || c.id === m.id) return null;
  const hits = hitsOf(c.guess, m.picks);
  if (!guessData().seen[answerKey(c)]) change((d) => { d.seen[answerKey(c)] = []; add(d, who, 'me', hits); });
  return hits;
}
/** My own message, seen on another of my devices: it learns there what I picked, and whom I already guessed. */
export function learnMine(c: Code): void {
  const d = guessData();
  const picks = c.picks && !d.days[c.day] ? [...c.picks] : null, guess = c.guess && c.to && !d.seen[`${c.day}.${c.to}`] ? [...c.guess] : null;
  if (picks || guess) change((x) => { if (picks) x.days[c.day] = { id: c.id, picks }; if (guess) x.seen[`${c.day}.${c.to}`] = guess; });
}
export const answersOn = (d: GuessData, day: number): number => Object.keys(d.seen).filter((k) => k.startsWith(`r.${day}.`)).length;
/** The ones who guess you best first; whoever has only been guessed goes last. */
export const peopleByMe = (d: GuessData): Person[] => { const share = (x: Tally) => (x[1] ? x[0] / x[1] : -1); return Object.values(d.people).sort((a, b) => share(b.me) - share(a.me) || b.me[1] - a.me[1]); };
