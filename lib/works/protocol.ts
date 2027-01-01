/**
 * lib/works/protocol.ts: what a work says in the chat with the person's own agent, and what the phone sends about one.
 *
 * The other side is packages/ledgerchat-agent/src/works/{message,order}.js, which has the grammar written out.
 * test/unit/works/protocol.test.ts reads that package's real output and hands it these orders, so the two cannot drift apart.
 *
 * Pure: no I/O, no React. Text alone proves nothing: who calls this has checked that the sender is one of the person's linked agents.
 */
import { AGENT_CODE_RE, parseOptionsLine } from '@/lib/agents/protocol';

export const WORK_STATES = ['queued', 'working', 'asks', 'parked', 'ready', 'failed', 'stopped', 'erased'] as const;
export type WorkState = (typeof WORK_STATES)[number];
export interface WorkNews {
  code: string; state: WorkState;
  /** Steps finished, of how many. Null when the agent wrote no plan: then no number is shown. */
  step: number | null; total: number | null;
  cents: number | null; body: string; options: string[];
  /** The buttons the agent offers. */
  more: boolean; stop: boolean;
}
export type WorkMessage =
  | { kind: 'work'; work: WorkNews }
  | { kind: 'part'; code: string; part: number; of: number; text: string; more: boolean }
  | { kind: 'report'; label: string; works: WorkNews[]; left: string | null };

const NAME = /^\[[\p{L}\p{N} ._-]{1,40}\] /u;
const CODE = '([A-HJ-NP-Z2-9]{4})';
const HEAD = new RegExp(`^Work ${CODE} (${WORK_STATES.join('|')})(?: (\\d{1,2})/(\\d{1,2}))?(?: \\$(\\d{1,4})\\.(\\d\\d))?$`);
const PART = new RegExp(`^Work ${CODE} part (\\d{1,2})/(\\d{1,2})$`);
const REPORT = /^Report (\d{4}-\d\d-\d\d)$/;
const ACTION = new RegExp(`\\n\\n→ (/more|/stop) ${CODE}$`);
const MAX_LEN = 4000;

function readBlock(text: string): WorkNews | null {
  const lines = text.split('\n');
  const h = lines[0].match(HEAD);
  if (!h || lines.length < 2) return null;
  const step = h[3] === undefined ? null : Number(h[3]); const total = h[4] === undefined ? null : Number(h[4]);
  if (step !== null && (total === null || total < 1 || step > total)) return null;
  let body = lines.slice(1);
  let options: string[] = [];
  const last = body[body.length - 1];
  if (body.length > 1 && /^1\) .+/.test(last)) { const o = parseOptionsLine(last); if (o && o.length > 1) { options = o; body = body.slice(0, -1); } }
  const words = body.join('\n').trim();
  if (!words) return null;
  return { code: h[1], state: h[2] as WorkState, step, total, cents: h[5] === undefined ? null : Number(h[5]) * 100 + Number(h[6]), body: words, options, more: false, stop: false };
}

export function parseWorkMessage(raw: unknown): WorkMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_LEN) return null;
  let text = raw.replace(/\r\n/g, '\n');
  const name = text.match(NAME);
  if (!name) return null;
  text = text.slice(name[0].length);
  const report = text.split('\n', 1)[0].match(REPORT);
  if (report) {
    const works: WorkNews[] = []; let left: string | null = null;
    for (const b of text.split('\n\n').slice(1)) {
      const w = readBlock(b);
      if (w && !left) works.push(w); else if (!left && !b.includes('\n')) left = b.slice(0, 200); else return null;
    }
    return works.length ? { kind: 'report', label: report[1], works, left } : null;
  }
  const action = text.match(ACTION);
  if (action) text = text.slice(0, action.index);
  const part = text.split('\n', 1)[0].match(PART);
  if (part) {
    const words = text.slice(part[0].length).trim(); const i = Number(part[2]), of = Number(part[3]);
    if (!words || i < 1 || i > of || (action && action[2] !== part[1])) return null;
    return { kind: 'part', code: part[1], part: i, of, text: words, more: action?.[1] === '/more' };
  }
  if (text.includes('\n\n')) return null;
  const work = readBlock(text);
  if (!work || (action && action[2] !== work.code)) return null;
  return { kind: 'work', work: { ...work, more: action?.[1] === '/more', stop: action?.[1] === '/stop' } };
}

// ---------- what the phone sends ----------

export const CAPS = [50, 100, 200, 500] as const;
export type Cap = (typeof CAPS)[number];
export const MAX_GOAL = 2000;
export const MAX_DONE = 5;
export const MAX_DONE_TEXT = 200;
export interface Order { goal: string; done: string[]; cap: Cap; web: boolean; quotes: Array<{ text: string; who: number }>; lang: string }

/** Under the 2,000 characters the agent takes in one message, with room for the first line. */
const PIECE = 1800;
const MAX_PIECES = 20;

/**
 * The messages that carry an order. A piece never begins or ends with a space, nor in the middle of a character made of two halves:
 * a message loses the spaces at its ends on the way, and half a character becomes another one.
 */
export function writeOrder(code: string, order: Order): string[] {
  if (!AGENT_CODE_RE.test(code)) throw new Error('bad code');
  const json = JSON.stringify({ v: 1, goal: order.goal, done: order.done, cap: order.cap, web: order.web && !order.quotes.length, lang: order.lang, quotes: order.quotes });
  const out: string[] = [];
  for (let at = 0; at < json.length;) {
    let end = Math.min(json.length, at + PIECE);
    while (end < json.length && end > at + 1 && (/\s/.test(json[end - 1]) || /\s/.test(json[end]) || /[\ud800-\udbff]/.test(json[end - 1]))) end--;
    out.push(json.slice(at, end));
    at = end;
  }
  if (out.length > MAX_PIECES) throw new Error('too long');
  return out.map((p, i) => `/work ${code} ${i + 1}/${out.length}\n${p}`);
}
/** Whether an order fits in what the agent takes. */
export const fits = (order: Order): boolean => { try { writeOrder('AAAA', order); return true; } catch { return false; } };

export const answerText = (code: string, answer: string): string => `/answer ${code} ${answer.trim().slice(0, 1500)}`;
export const capText = (code: string, cents: Cap): string => `/cap ${code} ${cents}`;
export const doneText = (code: string): string => `/done ${code}`;
export const stopText = (code: string): string => `/stop ${code}`;
export const moreText = (code: string): string => `/more ${code}`;
/** `until`: the moment; the date and the hour are this phone's, so that the computer says them as the person knows them. */
export function nightText(until: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `/night ${until.toISOString()} ${until.getFullYear()}-${two(until.getMonth() + 1)}-${two(until.getDate())} ${two(until.getHours())}:${two(until.getMinutes())}`;
}
export const NIGHT_OFF = '/night off';

export type Asked =
  | { kind: 'work'; code: string; part: number; of: number; piece: string }
  | { kind: 'answer' | 'done' | 'stop' | 'more'; code: string }
  | { kind: 'cap'; code: string; cents: number }
  | { kind: 'night'; until: number; clock: string }
  | { kind: 'nightOff' };

/** One of the person's own messages to their agent, if it is about a work. */
export function readAsked(raw: unknown): Asked | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  let m = raw.match(new RegExp(`^/work ${CODE} (\\d{1,2})/(\\d{1,2})\\n([\\s\\S]+)$`));
  if (m) return { kind: 'work', code: m[1], part: Number(m[2]), of: Number(m[3]), piece: m[4] };
  if ((m = raw.match(new RegExp(`^/cap ${CODE} (\\d{2,4})$`)))) return { kind: 'cap', code: m[1], cents: Number(m[2]) };
  if ((m = raw.match(new RegExp(`^/(answer|done|stop|more) ${CODE}(?: [\\s\\S]*)?$`)))) return { kind: m[1] as 'answer' | 'done' | 'stop' | 'more', code: m[2] };
  if (raw === NIGHT_OFF) return { kind: 'nightOff' };
  if ((m = raw.match(/^\/night (\S+Z) \d{4}-\d\d-\d\d (\d\d:\d\d)$/)) && Number.isFinite(Date.parse(m[1]))) return { kind: 'night', until: Date.parse(m[1]), clock: m[2] };
  return null;
}

/** What was asked, from its pieces in any order, or null while one is missing. */
export function joinOrder(pieces: ReadonlyArray<string | undefined>): { goal: string; cap: number } | null {
  if (!pieces.length || pieces.some((p) => p === undefined)) return null;
  try {
    const o = JSON.parse(pieces.join('')) as { goal?: unknown; cap?: unknown };
    return typeof o.goal === 'string' && typeof o.cap === 'number' ? { goal: o.goal, cap: o.cap } : null;
  } catch { return null; }
}
/** The start of what was asked, from the first piece alone: what stands in the chat with the agent instead of the JSON. */
export function goalOf(piece: string): string {
  const m = piece.match(/"goal":"((?:[^"\\]|\\.)*)/);
  if (!m) return '';
  try { return JSON.parse(`"${m[1].replace(/\\u?[0-9a-fA-F]{0,3}$/, '')}"`) as string; } catch { return ''; }
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 32 letters and digits, so a byte maps to one of them without favouring any. */
export const newCode = (random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string => Array.from(random(4), (b) => ALPHABET[b % 32]).join('');
