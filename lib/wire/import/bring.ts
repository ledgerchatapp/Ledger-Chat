/**
 * lib/wire/import/bring.ts: brings the history of the old network into the encrypted database of our engine, while the person
 * already uses the chat.
 *
 * A part at a time, each one kept with how far it got: closing the app in the middle loses nothing, and the next time it goes
 * on from there. The old files are left as they were, for whoever wants to go back; nobody but the person deletes them.
 */
import type { WireCallName, WireCalls } from '../core';
import { OldHistory, type OldCounts } from './old';
import { DamagedError, Sqlite, type Source } from './sqlite';

export interface OldFile { name: string; source: Source }
export interface OldFiles { files: OldFile[]; close(): void }
export type Call = <N extends WireCallName>(name: N, args: WireCalls[N][0]) => Promise<WireCalls[N][1]>;
export interface Brought { messages: number; damaged: boolean; counts: OldCounts }

/** For each file: the last row that was looked at, whether that was all, and the changes that the file had seen by then. */
type Marks = Record<string, { row: number; done: boolean; changes: number }>;

const PEOPLE = 200;
const CONSENTS = 100;

/** SQLite counts here every time that it writes. */
const changesOf = (s: Source): number => {
  if (s.size < 100) throw new DamagedError('it is too short');
  const b = s.read(24, 4);
  return new DataView(b.buffer, b.byteOffset, 4).getUint32(0);
};
const parts = <T>(all: T[], n: number): T[][] => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));

export interface BringOptions {
  me: string;
  call: Call;
  /** The files, held by this one alone until it closes them. Null: there are none, or another window has them. */
  open: () => Promise<OldFiles | null>;
  /** Lets everything else happen between two parts. False: stop here. */
  rest: () => Promise<boolean>;
  report?: (code: string, e?: unknown) => void;
}

/** Null if there is nothing new to bring. */
export async function bringOld(o: BringOptions): Promise<Brought | null> {
  const { mark, messages: had } = await o.call('oldMark', {});
  let marks: Marks = {};
  try { marks = mark ? (JSON.parse(mark) as Marks) : {}; } catch { /* from a version that wrote it in another way: from the start */ }
  const old = await o.open();
  if (!old) return null;
  const out: Brought = { messages: had, damaged: false, counts: { texts: 0, notices: 0, vanishing: 0, others: 0 } };
  let some = false;
  try {
    for (const { name, source } of old.files) {
      try {
        const changes = changesOf(source);
        const before = marks[name];
        if (before?.done && before.changes === changes) continue;
        const h = OldHistory.of(new Sqlite(source), o.me);
        if (!h) continue; // of another account of this browser
        some = true;
        const keep = async (what: Omit<Partial<WireCalls['keepOld'][0]>, 'mark'>, row: number, done: boolean) => {
          marks[name] = { row, done, changes };
          const kept = await o.call('keepOld', { ...what, mark: JSON.stringify(marks) });
          out.messages = kept.messages;
          if (kept.leftOut) o.report?.('old_lines_left_out', kept.leftOut);
        };
        const from = before?.row ?? 0;
        for (const people of parts(h.people, PEOPLE)) await keep({ people }, from, false);
        for (const chats of parts(h.chats, 50)) await keep({ chats }, from, false);
        await keepConsents(h, o.call);
        let row = from;
        for (const p of h.messages(from)) {
          row = p.row;
          await keep({ messages: p.messages }, row, false);
          if (!(await o.rest())) return out;
        }
        await keep({}, row, true);
        for (const k of Object.keys(out.counts) as (keyof OldCounts)[]) out.counts[k] += h.counts[k];
      } catch (e) {
        if (!(e instanceof DamagedError)) throw e;
        // What was read before the damage is kept. It is not marked as done: a repair, or a new version of this, may go further.
        out.damaged = some = true;
        o.report?.('old_damaged', e);
      }
    }
  } finally {
    old.close();
  }
  return some ? out : null;
}

/** What the person has decided of each one, with the hour in which they did: what was decided here later stays. */
async function keepConsents(h: OldHistory, call: Call): Promise<void> {
  const now = new Map((await call('chats', {})).flatMap((c) => (c.was ?? []).map((was) => [was, c.id.slice(0, 32)] as const)));
  const all = h.consents.map((c) => ({ ...c, id: c.kind === 'c' ? now.get(c.id) : c.id })).filter((c) => c.id).sort((a, b) => a.at - b.at);
  // What each group was called, for the other devices of this person: the app knows it by that name.
  const groups = h.chats.filter((c) => !c.peer).flatMap((c) => (now.has(c.was) ? [[`was/${now.get(c.was)}`, c.was] as const] : []));
  for (const some of parts(groups, CONSENTS)) await call('set', { all: Object.fromEntries(some), at: 1 });
  for (const some of parts(all, CONSENTS)) {
    await call('set', { all: Object.fromEntries(some.map((c) => [`consent/${c.kind}/${c.id}`, String(c.state)])), at: some[some.length - 1].at });
  }
}
