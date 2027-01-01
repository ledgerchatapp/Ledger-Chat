// What a work says in the chat, and what the owner's phone sends about one. lib/agents/works.ts in Ledger Chat reads and
// writes the same text, and test/unit/agents/works.test.ts runs both: do not change one without the other.
//
//   Work K7Q2 working 3/5 $0.12          state, step of how many, spent so far (both optional)
//   Comparing venues
//   <blank>
//   → /stop K7Q2
//
//   Work K7Q2 part 2/4                   a piece of a long answer
//   Report 2027-01-02                    the morning report: works as above, a blank line between them
//
// Every one of these messages starts with a word of this file, so nothing a work writes can pass for an approval or a question.
import { withAction, ACTION_ID_RE } from '../notices.js';

export const STATES = ['queued', 'working', 'asks', 'parked', 'ready', 'failed', 'stopped', 'erased'];
/** Still costing, or about to. */
export const LIVE = new Set(['queued', 'working']);
export const MAX_BODY = 600;
/** Longest piece of an answer, leaving room for its first line and the agent's name within MAX_OUT. */
export const PART = 1300;
export const MAX_REPORT = 1450;

const HIDDEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
/** Words of a model or of a web page, as the phone may show them: no invisible or text-reordering characters. The two
 * joiners stay: family emoji, Persian and Hindi are written with them. */
export const plain = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(HIDDEN, '');
/** One block: the grammar uses blank lines to separate. A line that looks like our own action or options loses that look. */
export const block = (s, max = MAX_BODY) => {
  const t = plain(s).replace(/\n\s*\n+/g, '\n').replace(/^(\s*)→/gm, '$1>').replace(/^(\s*)1\) /gm, '$11. ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};
export const line = (s, max = 120) => block(String(s ?? '').replace(/\s+/g, ' '), max);

const money = (cents) => (Number.isFinite(cents) && cents >= 0 ? ` $${(Math.round(cents) / 100).toFixed(2)}` : '');

/** { code, state, step?, total?, cents?, body, options? } → the text of one work, without its button. */
export function workBlock(w, max = MAX_BODY) {
  if (!ACTION_ID_RE.test(w.code) || !STATES.includes(w.state)) throw new Error('bad work');
  const of = w.total > 0 && w.step >= 0 && w.step <= w.total ? ` ${w.step}/${w.total}` : '';
  const options = (w.options ?? []).length ? `\n${w.options.map((o, i) => `${i + 1}) ${o}`).join('   ')}` : '';
  return `Work ${w.code} ${w.state}${of}${money(w.cents)}\n${block(w.body, max) || '…'}${options}`;
}

/** The message for one work, with the button that fits its state. */
export function workMessage(w) {
  const text = workBlock(w);
  if (LIVE.has(w.state)) return withAction(text, '/stop', w.code);
  return w.more ? withAction(text, '/more', w.code) : text;
}

export const partMessage = (code, i, n, text) => `Work ${code} part ${i}/${n}\n${plain(text).trim()}`;

/** One message for the morning: { text, shown }. What does not fit is counted, never cut in the middle of a work. */
export function reportMessage(label, works, left = (n) => `+${n}`) {
  const room = MAX_REPORT - 60; // for the line that counts the rest
  const share = Math.min(MAX_BODY, Math.max(80, Math.floor(room / Math.max(1, works.length)) - 60));
  const out = [`Report ${label}`];
  let size = out[0].length;
  let shown = 0;
  for (const w of works) {
    const b = workBlock(w, share);
    if (size + b.length + 2 > room) break;
    out.push(b);
    size += b.length + 2;
    shown++;
  }
  if (shown < works.length) out.push(left(works.length - shown));
  return { text: out.join('\n\n'), shown };
}
