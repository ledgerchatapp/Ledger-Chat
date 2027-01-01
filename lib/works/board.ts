/**
 * lib/works/board.ts: how every work stands, worked out from the chat with the agent and from nothing else. There is no second copy
 * that could say otherwise: a phone that was off, or a new one, reads the same messages and arrives at the same place.
 */
import { joinOrder, parseWorkMessage, readAsked, type WorkNews } from './protocol';

export interface AgentMsg { id: string; text: string; mine: boolean; at: number }
export interface Work extends Omit<WorkNews, 'state'> {
  /** 'sent': asked for, and the agent has not said that it has it. */
  state: WorkNews['state'] | 'sent';
  agent: string; goal: string; cap: number | null;
  askedAt: number; /** When the newest thing about it was said. */ at: number;
  /** The person pressed something and the agent has not answered yet. */
  waiting: boolean;
  /** "Received" was pressed: it leaves the lists, and comes back if the agent could not erase it. */
  received: boolean;
}
export interface Report { id: string; agent: string; label: string; at: number; works: WorkNews[]; left: string | null }
export interface Night { agent: string; until: number; clock: string }
export interface Board { works: Work[]; report: Report | null; nights: Night[] }
export const EMPTY_BOARD: Board = { works: [], report: null, nights: [] };

export const isLive = (w: Pick<Work, 'state'>): boolean => w.state === 'sent' || w.state === 'queued' || w.state === 'working';

export function boardOf(agent: string, messages: readonly AgentMsg[], now: number): Board {
  const works = new Map<string, Work>();
  const pieces = new Map<string, Array<string | undefined>>();
  let report: Report | null = null; let night: Night | null = null;
  const take = (n: WorkNews, at: number) => {
    const had = works.get(n.code);
    works.set(n.code, { ...n, agent, goal: had?.goal ?? '', cap: had?.cap ?? null, askedAt: had?.askedAt ?? at, at, waiting: false, received: false });
  };
  for (const m of [...messages].sort((a, b) => a.at - b.at)) {
    if (!m.mine) {
      const x = parseWorkMessage(m.text);
      if (x?.kind === 'work') take(x.work, m.at);
      else if (x?.kind === 'report') {
        report = { id: m.id, agent, label: x.label, at: m.at, works: x.works, left: x.left };
        night = null;
        // A report has no buttons: what was there to read or to stop still is.
        for (const w of x.works) take({ ...w, more: w.state === 'ready' || w.state === 'asks', stop: w.state === 'working' || w.state === 'queued' }, m.at);
      }
      continue;
    }
    const a = readAsked(m.text);
    if (!a) continue;
    if (a.kind === 'night') { night = { agent, until: a.until, clock: a.clock }; continue; }
    if (a.kind === 'nightOff') { night = null; continue; }
    if (a.kind === 'work') {
      if (a.of < 1 || a.of > 20 || a.part < 1 || a.part > a.of) continue;
      let p = pieces.get(a.code);
      if (!p || p.length !== a.of) pieces.set(a.code, (p = Array.from({ length: a.of }, () => undefined)));
      p[a.part - 1] = a.piece;
      const order = joinOrder(p); const had = works.get(a.code);
      if (had) { if (order) { had.goal ||= order.goal; had.cap ??= order.cap; } } else works.set(a.code, { code: a.code, state: 'sent', step: null, total: null, cents: null, body: '', options: [], more: false, stop: false, agent, goal: order?.goal ?? '', cap: order?.cap ?? null, askedAt: m.at, at: m.at, waiting: true, received: false });
      continue;
    }
    const w = works.get(a.code);
    if (!w) continue;
    if (a.kind !== 'more') w.waiting = true;
    if (a.kind === 'cap') w.cap = a.cents;
    if (a.kind === 'done') w.received = true;
  }
  return { works: [...works.values()].filter((w) => w.state !== 'erased').sort((x, y) => y.askedAt - x.askedAt), report, nights: night && night.until > now ? [night] : [] };
}

export function mergeBoards(boards: readonly Board[]): Board {
  const reports = boards.map((b) => b.report).filter((r): r is Report => !!r).sort((a, b) => b.at - a.at);
  return { works: boards.flatMap((b) => b.works).sort((a, b) => b.askedAt - a.askedAt), report: reports[0] ?? null, nights: boards.flatMap((b) => b.nights) };
}

/** What needs the person first; then what is done, what goes on, and what is waiting. */
const ORDER: Record<Work['state'], number> = { asks: 0, parked: 1, ready: 2, failed: 3, working: 4, queued: 5, sent: 6, stopped: 7, erased: 8 };
const SHOW_MS = 3 * 24 * 3600_000;
/** The work a chat's line in the list is about. What failed or was stopped leaves after three days; what is ready stays until received. */
export function lineFor(works: readonly Work[], now: number): Work | null {
  const shown = works.filter((w) => !w.received && w.state !== 'stopped' && (w.state !== 'failed' || now - w.at < SHOW_MS));
  return shown.sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.at - a.at)[0] ?? null;
}
export const byNeed = (works: readonly Work[]): Work[] => [...works].filter((w) => !w.received).sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.at - a.at);

/** The most that can still be spent by what is going on: the limits, less what is already gone. Null if a limit is not known here. */
export function mostTonight(works: readonly Work[]): number | null {
  let sum = 0;
  for (const w of works) { if (!isLive(w)) continue; if (w.cap === null) return null; sum += Math.max(0, w.cap - (w.cents ?? 0)); }
  return sum;
}

/** The next time it is that hour on this phone's clock, also across a change of hour: an hour that does not exist that day is the one after. */
export function nextAt(clock: string, now: Date = new Date()): Date | null {
  const m = clock.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(m[1]), Number(m[2]), 0, 0);
  return d.getTime() > now.getTime() + 60_000 ? d : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, Number(m[1]), Number(m[2]), 0, 0);
}
export const DEFAULT_MORNING = '08:00';
