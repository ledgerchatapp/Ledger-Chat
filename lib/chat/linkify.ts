/**
 * lib/chat/linkify.ts: the web addresses inside the words of a message, so that they can be opened (30 December 2026).
 *
 * Until then a link could only be opened from its preview: with previews off, or for a page without one, it was just text. An
 * invitation to a community was one of those.
 *
 * What is shown is always what was written, letter by letter: an address never hides behind other words. And what could pass for
 * another site is left as text: letters that are not ASCII in the name of the site, and a name before an «@» (https://bank.com@other.com).
 */
import { isMessageLink } from './message-link';

export type Piece = { text: string; href?: string; ours?: boolean };

const ADDRESS = /https?:\/\/[^\s<>"«»“”]+/gi;
const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const MAX = 2_048;

/** Without the full stop, the comma or the bracket of the sentence it is in. Each letter is looked at once: a contact chooses these letters. */
function trimmed(raw: string): string {
  const left: Record<string, number> = {};
  for (const c of raw) if (PAIRS[c] || '([{'.includes(c)) left[c] = (left[c] ?? 0) + 1;
  let end = raw.length;
  for (; end > 0; end--) {
    const last = raw[end - 1];
    if (/[.,;:!?'’*_~…]/.test(last)) continue;
    if (!PAIRS[last] || left[last] <= (left[PAIRS[last]] ?? 0)) break;
    left[last]--;
  }
  return raw.slice(0, end);
}

function open(raw: string): URL | null {
  // The name of the site as written, before the browser turns it into xn--….
  const host = /^https?:\/\/([^/?#]*)/i.exec(raw)?.[1] ?? '';
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return null;
  try { const u = new URL(raw); return u.hostname.includes('.') || u.hostname === 'localhost' ? u : null; } catch { return null; }
}

/**
 * The words, cut where an address starts and ends. On `ourHosts`, an invitation and a link to a message are `ours`: they open in this
 * same window. Any other address of ours opens apart, like everybody else's.
 */
export function linkify(text: string, ourHosts: readonly string[] = []): Piece[] {
  if (!/https?:\/\//i.test(text)) return [{ text }];
  const out: Piece[] = [];
  let from = 0;
  for (const m of text.matchAll(ADDRESS)) {
    const raw = m[0].length > MAX + 64 ? '' : trimmed(m[0]), u = raw.length > MAX ? null : open(raw);
    if (!u) continue;
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ text: raw, href: u.href, ...(ourHosts.includes(u.host.toLowerCase()) && (/^\/join\/[\w-]+\/?$/.test(u.pathname) || isMessageLink(u.href)) ? { ours: true } : {}) });
    from = m.index + raw.length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}
