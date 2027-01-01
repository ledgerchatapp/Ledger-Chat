// What the phone asks for, read strictly: anything odd is refused with a reason, and never becomes a task for Claude Code.
//
//   /work K7Q2 1/2\n<piece of JSON>     a new work, in as many messages as it needs
//   /answer K7Q2 <text>                 the answer to what it asks
//   /cap K7Q2 200                       a higher limit, in cents, for one that reached it
//   /done K7Q2                          received: erase it from Anthropic
//   /night 2027-01-02T06:00:00.000Z 2027-01-02 08:00   quiet until then; the date and the hour are the phone's · /night off
import { ACTION_ID_RE } from '../notices.js';
import { plain } from './message.js';

export const CAPS = [50, 100, 200, 500];
export const MAX_GOAL = 2000;
export const MAX_DONE = 5;
export const MAX_QUOTES = 11; // the message picked and the ten before it
export const MAX_PARTS = 20;
/** Pieces that never complete are dropped after this, and the owner is told. */
export const PARTS_WAIT_MS = 10 * 60_000;
export const MAX_NIGHT_MS = 24 * 3600_000;

const CODE = '([A-HJ-NP-Z2-9]{4})';
const WORK = new RegExp(`^/work ${CODE} (\\d{1,2})/(\\d{1,2})\\n([\\s\\S]+)$`);
const ANSWER = new RegExp(`^/answer ${CODE} ([\\s\\S]+)$`);
const CAP = new RegExp(`^/cap ${CODE} (\\d{2,4})$`);
const DONE = new RegExp(`^/done ${CODE}$`);
const NIGHT = /^\/night (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z) (\d{4}-\d\d-\d\d) (\d\d:\d\d)$/;

/** → { kind, … } or { kind: 'bad', code? }. */
export function readOrder(text, now) {
  const t = String(text ?? '').trim();
  let m;
  if ((m = t.match(WORK))) {
    const i = Number(m[2]); const n = Number(m[3]);
    if (i < 1 || n < 1 || i > n || n > MAX_PARTS) return { kind: 'bad', code: m[1] };
    return { kind: 'work', code: m[1], i, n, piece: m[4] };
  }
  if ((m = t.match(ANSWER))) return { kind: 'answer', code: m[1], text: plain(m[2]).trim().slice(0, 2000) };
  if ((m = t.match(CAP))) return CAPS.includes(Number(m[2])) ? { kind: 'cap', code: m[1], cents: Number(m[2]) } : { kind: 'bad', code: m[1] };
  if ((m = t.match(DONE))) return { kind: 'done', code: m[1] };
  if (/^\/night off$/i.test(t)) return { kind: 'nightOff' };
  if ((m = t.match(NIGHT))) {
    const until = Date.parse(m[1]);
    return Number.isFinite(until) && until > now && until - now <= MAX_NIGHT_MS ? { kind: 'night', until, label: m[2], clock: m[3] } : { kind: 'badNight' };
  }
  const code = t.match(/^\/\w+ ([A-Za-z0-9]{4})\b/)?.[1]?.toUpperCase();
  return { kind: 'bad', ...(code && ACTION_ID_RE.test(code) ? { code } : {}) };
}

const text = (v, max) => (typeof v === 'string' && v.length <= max ? plain(v).trim() : null);

/** The whole order, checked field by field. Throws a word that notices.js explains. */
export function checkOrder(json) {
  let o;
  try { o = JSON.parse(json); } catch { throw new Error('unreadable'); }
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.v !== 1) throw new Error('unreadable');
  const goal = text(o.goal, MAX_GOAL);
  if (!goal) throw new Error('goal');
  const done = Array.isArray(o.done) ? o.done.map((d) => text(d, 200)) : [];
  if (done.length > MAX_DONE || done.some((d) => !d)) throw new Error('unreadable');
  if (!CAPS.includes(o.cap)) throw new Error('unreadable');
  const quotes = (Array.isArray(o.quotes) ? o.quotes : []).map((q) => ({ text: text(q?.text, 20_000), who: Number.isInteger(q?.who) && q.who >= 0 && q.who < 100 ? q.who : null }));
  if (quotes.length > MAX_QUOTES || quotes.some((q) => !q.text || q.who === null)) throw new Error('unreadable');
  const web = o.web === true;
  // Someone else's words and the open web never in the same work: what those words say could carry the rest out.
  if (web && quotes.length) throw new Error('quotesAndWeb');
  return { goal, done, cap: o.cap, web, quotes, lang: /^[a-z]{2}$/.test(o.lang) ? o.lang : 'en' };
}
