/**
 * lib/support/inbound.ts: reads an email that reached help@ledgerchat.org (1 Jan 2027). No I/O, so every case is tested.
 *
 * Who gets an automatic answer matters as much as what it says: one sent to a robot comes back for ever, and one sent to an
 * address somebody forged is mail that its owner never asked for, and our domain pays for it. So:
 *   - what a machine sent (GitHub, a code of Google, a list, another automatic answer) makes no ticket and gets no answer: it
 *     stays in the inbox of Resend, as before;
 *   - a person whose mail could not be proved to come from their address makes a ticket, and gets no automatic answer.
 */
import { createHash } from 'node:crypto';
import { BODY_MAX, SUBJECT_MAX, isTicketRef } from './policy';
import type { LetterLang } from './letters';

/** What we use of GET /emails/receiving/{id}. */
export interface ReceivedEmail {
  id: string; from: string; to: string[]; subject: string | null; text: string | null; html: string | null; message_id: string | null;
  /** A text, or a list when the email brings the header twice: return-path comes so from GitHub (seen on 1 Jan 2027). */
  headers: Record<string, unknown> | null; reply_to?: string[] | null; attachments?: unknown[] | null;
  /** Computed by the server that received it: pass, fail, gray, processing_failed or unknown. Null in the old ones. */
  authentication?: { spf?: string; dkim?: string; dmarc?: string } | null;
}

/** "Ana <ana@example.org>" → ana@example.org, or null. The one address of a header, never a list. */
export function addressOf(from: unknown): string | null {
  if (typeof from !== 'string' || from.length > 1000) return null;
  const inside = from.match(/<([^<>]*)>\s*$/); const a = (inside ? inside[1] : from).trim().toLowerCase();
  return a.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a) ? a : null;
}

/** The owner of a ticket that has no account. Not an address of Ethereum, so it never meets one. */
export const mailOwner = (address: string): string => `mail:${createHash('sha256').update(address).digest('hex').slice(0, 40)}`;

/** The text of a header, whatever shape it comes in. Null when the email does not have it, which is not the same as empty. */
function header(e: ReceivedEmail, name: string): string | null {
  for (const [k, v] of Object.entries(e.headers ?? {})) if (k.toLowerCase() === name) return v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  return null;
}
const ROBOT = /^(no-?_?reply|do-?not-?reply|ne-?pas-?repondre|mailer-daemon|postmaster|bounces?|notifications?|alerts?|newsletter|daemon|automated)([.+_-]|@)/;

/** A machine sent it. Says why, for the log; null when it looks like a person. */
export function robot(e: ReceivedEmail, address: string): string | null {
  if (/@(.+\.)?ledgerchat\.org$/.test(address)) return 'ours';
  if (ROBOT.test(address) || /[.+_-](no-?reply|bounces?)@/.test(address)) return 'address';
  const auto = header(e, 'auto-submitted')?.trim().toLowerCase();
  if (auto && !/^no\b/.test(auto)) return 'auto-submitted';
  if (/\b(bulk|junk|list|auto_reply)\b/i.test(header(e, 'precedence') ?? '')) return 'precedence';
  for (const h of ['list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond', 'feedback-id']) if (header(e, h)) return h;
  // A bounce has nobody to go back to. And what a server says of another email is a report, whoever signs it.
  const back = header(e, 'return-path'); if (back !== null && !back.includes('@')) return 'bounce';
  if (/multipart\/report|delivery-status|disposition-notification/i.test(header(e, 'content-type') ?? '')) return 'report';
  return null;
}

/** The address of the sender is proved: DMARC says it, or nobody asked for DMARC and the signature or the server is theirs. */
export function proved(e: ReceivedEmail): boolean {
  const a = e.authentication; if (!a || a.dmarc === 'fail') return false;
  return a.dmarc === 'pass' || a.dkim === 'pass' || a.spf === 'pass';
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Without the parts of an HTML that are not words. One pass: an email with 50,000 <style> that never close costs the same as any other. */
function onlyWords(html: string): string {
  const low = html.replace(/[A-Z]/g, (c) => c.toLowerCase()); let out = '', at = 0;
  for (const m of low.matchAll(/<(style|script|head|title)[\s>]/g)) {
    if (m.index < at) continue;
    const end = low.indexOf(`</${m[1]}`, m.index); out += html.slice(at, m.index); if (end < 0) return out;
    const close = low.indexOf('>', end); at = close < 0 ? html.length : close + 1;
  }
  return out + html.slice(at);
}
/** The words of an email that only came as HTML. The result is stored and shown as text, never as HTML. */
export function wordsOf(html: string): string {
  return onlyWords(html.slice(0, 400_000)).replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6]|blockquote)\s*>/gi, '\n').replace(/<[^<>]*>/g, '')
    .replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,6});/gi, (m, c: string) => {
      if (c[0] !== '#') return ENTITIES[c.toLowerCase()] ?? m;
      const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : Number(c.slice(1)); return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
    }).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Where the mail being answered begins, as Gmail, Apple Mail and Outlook write it in the five languages of the letters. */
const QUOTED = [
  /^(on|el|am)\s.{4,200}(wrote|escribi[oó]|schrieb).{0,160}:\s*$/i, /^.{4,200}(пишет|написал\(?а?\)?|写道)\s*[:：]\s*$/i,
  /^-{2,}\s*(original message|mensaje original|urspr[üu]ngliche nachricht|исходное сообщение|原始邮件)\s*-{2,}\s*$/i, /^_{20,}\s*$/,
];
/** What they wrote now, without the mail they answer. If that leaves nothing, all of it. */
export function newWords(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'); let end = lines.length;
  // The lines at the end that are all quoted, or empty.
  while (end > 0 && (!lines[end - 1].trim() || lines[end - 1].startsWith('>'))) end--;
  for (let i = 0; i < end; i++) {
    // Gmail cuts a long «On … wrote:» in two lines.
    const two = `${lines[i]} ${lines[i + 1] ?? ''}`.trim();
    if (QUOTED.some((re) => re.test(lines[i].trim())) || (/^(on|el|am)\s/i.test(lines[i]) && QUOTED[0].test(two))) { end = i; break; }
  }
  return lines.slice(0, end).join('\n').trim() || text.trim();
}

/** The reference in a subject: «Re: My phone [LC-7KQ2MD]». */
export function refIn(subject: unknown): string | null {
  const m = typeof subject === 'string' ? subject.slice(0, 1000).toUpperCase().match(/\bLC-[A-Z0-9]{6}\b/) : null;
  return m && isTicketRef(m[0]) ? m[0] : null;
}

const COMMON: [LetterLang, RegExp][] = [
  ['es', /\b(el|los|las|una|que|qué|con|para|por|mi|no puedo|hola|gracias|cuenta|ayuda|tengo|cómo|está)\b|[¿¡ñ]/gi],
  ['de', /\b(der|die|das|und|ich|nicht|mein|meine|ist|mit|hallo|danke|konto|hilfe|kann|ein|eine)\b|[äöüß]/gi],
  ['en', /\b(the|and|is|my|not|with|for|hello|hi|thanks|account|help|have|can|cannot|how|to)\b/gi],
];
/** The language it is written in, among those of the letters. In doubt, English. */
export function langOf(text: string): LetterLang {
  const s = text.slice(0, 4000); const count = (re: RegExp) => (s.match(re) ?? []).length; const letters = count(/\p{L}/gu) || 1;
  if (count(/\p{Script=Han}/gu) / letters > 0.3 && !count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)) return 'zh';
  if (count(/\p{Script=Cyrillic}/gu) / letters > 0.4) return 'ru';
  let best: LetterLang = 'en', most = 0;
  for (const [lang, re] of COMMON) { const n = count(re); if (n > most) { best = lang; most = n; } }
  return best;
}

export interface Read { address: string; subject: string; body: string; ref: string | null; lang: LetterLang; proved: boolean; messageId: string | null; files: number }

/** What the ticket needs of an email, or why there is no ticket. */
export function readEmail(e: ReceivedEmail): { ok: true; mail: Read } | { ok: false; why: string } {
  const address = addressOf(e.from); if (!address) return { ok: false, why: 'no address' };
  const why = robot(e, address); if (why) return { ok: false, why };
  const strip = (s: string) => s.replace(/\u0000/g, '');
  const subject = strip(e.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, SUBJECT_MAX);
  const raw = strip(e.text?.trim() ? e.text : wordsOf(e.html ?? '')).slice(0, 200_000); const body = newWords(raw).slice(0, BODY_MAX);
  const files = e.attachments?.length ?? 0;
  if (!body && !subject && !files) return { ok: false, why: 'empty' };
  const messageId = typeof e.message_id === 'string' && /^<[^<>\s]{3,900}>$/.test(e.message_id) ? e.message_id : null;
  return { ok: true, mail: { address, subject, body, ref: refIn(subject), lang: langOf(`${subject}\n${body}`), proved: proved(e), messageId, files } };
}
