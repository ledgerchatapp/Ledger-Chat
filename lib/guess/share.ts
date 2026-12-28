/** lib/guess/share.ts: what a post of Guess me says, and its picture. It never says what anybody picked. */
import type { Translate } from '@/lib/i18n/runtime';
import { COVERED, count, oneIn, squares } from './game';

export const offerText = (t: Translate, link: string): string => `${t('Can you guess my five of today?')}\n${COVERED}\n${link}`;
export function resultText(t: Translate, o: { hits: readonly boolean[]; name: string; /** They guessed me, not the other way round. */ mine?: boolean; link: string }): string {
  const n = count(o.hits), chance = oneIn(n);
  return [
    o.mine ? t('{name} guessed {n} of my 5.', { name: o.name, n }) : t('I guessed {n} of the 5 that {name} picked.', { name: o.name, n }),
    squares(o.hits),
    ...(chance ? [t('By chance it happens 1 time in {x}.', { x: chance.toLocaleString() })] : []),
    o.mine ? t('What about you?') : t('Can you do better?'),
    o.link,
  ].join('\n');
}
export const xUrl = (text: string): string => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
export const whatsAppUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Five bands, lit or not: it is understood without reading and gives nothing away. */
export async function resultPicture(o: { hits: readonly boolean[]; score: string; line: string; foot: string }): Promise<Blob | null> {
  const css = getComputedStyle(document.documentElement), read = (name: string, or: string) => css.getPropertyValue(name).trim() || or;
  const ink = read('--ink', '#141900'), paper = read('--paper', '#fff9f2'), lime = read('--lime', '#c8fa00');
  const display = read('--font-display', 'Georgia, serif'), text = read('--font-text', 'system-ui, sans-serif'), all = count(o.hits) === o.hits.length;
  await document.fonts?.ready.catch(() => undefined);
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1200; c.height = 675;
  if (!g) return null;
  g.fillStyle = all ? lime : ink; g.fillRect(0, 0, 1200, 675);
  o.hits.forEach((hit, i) => { g.fillStyle = all ? ink : hit ? lime : '#292e17'; g.beginPath(); g.roundRect(48 + i * 224, 48, 208, 400, 28); g.fill(); });
  g.fillStyle = all ? ink : paper; g.font = `400 88px ${display}`; g.fillText(o.score, 48, 590);
  const room = 1104 - g.measureText(o.score).width - 48;
  g.textAlign = 'right';
  let size = 34; do g.font = `500 ${size--}px ${text}`; while (g.measureText(o.line).width > room && size > 16);
  g.fillText(o.line, 1152, 556);
  g.font = `500 26px ${text}`; g.fillStyle = all ? '#3f4d00' : '#b6b8b0'; g.fillText(o.foot, 1152, 596);
  return new Promise((done) => c.toBlob(done, 'image/png'));
}
