/**
 * What the documentation says of the network of the messages, the day it is ours (lib/docs/network.ts): each text that names XMTP has its
 * pair in five languages, no pair names it, and while the messages go through XMTP nothing changes. The pages are read as ledgerchat.org
 * builds them (chat without a document).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import wire from '@/lib/i18n/docs/wire.json';
import { LOCALES } from '@/lib/i18n/locales';

const texts = wire as Record<string, Record<string, string>>;
/** What happened when XMTP carried the messages does not change: the changelog, and one fault of the page of reviews. */
const PAST_PAGES = new Set(['changelog']);
const PAST = ['When Ledger Chat could not resolve who wrote, the chat was filed under an XMTP identifier and every reply failed with Not sent. Those chats now reach the same conversation, and a failed message can be sent again.'];
/** They do not name XMTP, and would stop being true. */
const ALSO = ['No message goes through our server', 'Where each kind of data ends up. No message goes through our server.'];

type Docs = typeof import('@/lib/docs/i18n');
let docs: Docs, network: typeof import('@/lib/docs/network'), pages: import('@/lib/docs/types').DocPage[], shown: Set<string>;
beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on'); vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
  vi.resetModules();
  const [{ NAV }, { BLOG_POSTS }] = await Promise.all([import('@/lib/docs/registry'), import('@/lib/docs/pages/company')]);
  docs = await import('@/lib/docs/i18n'); network = await import('@/lib/docs/network');
  pages = [...NAV.flatMap((g) => g.pages), ...BLOG_POSTS.map((p) => p.page)];
  shown = new Set([...pages.filter((p) => !PAST_PAGES.has(p.slug)).flatMap((p) => docs.docTexts(p)).map((s) => s.trim()),
    // The figures, whose texts are in the component.
    ...[...fs.readFileSync('components/docs/v2/Figures.tsx', 'utf8').matchAll(/"([^"\n]*XMTP[^"\n]*)"/g)].map((m) => m[1])]);
});
afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const marks = (s: string) => [...(s.match(/`[^`]+`/g) ?? []), ...[...s.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]), ...(s.match(/\*\*/g) ?? [])].sort().join(' ');

describe('the documentation on our own network', () => {
  it('has a pair for each text that names XMTP, and none that no page has', () => {
    const all = [...shown].filter((s) => /xmtp/i.test(s));
    expect(all.length).toBeGreaterThan(70);
    expect(all.filter((s) => !(s in texts) && !PAST.includes(s))).toEqual([]);
    expect(Object.keys(texts).filter((k) => !shown.has(k))).toEqual([]);
    expect(ALSO.filter((k) => !(k in texts))).toEqual([]);
  });

  it('in the five languages, without naming it or promising what is not so, and with the same code, links and bold in all', () => {
    for (const [k, says] of Object.entries(texts)) {
      expect(Object.keys(says).sort(), k).toEqual([...LOCALES].sort());
      for (const l of LOCALES) {
        expect(says[l], `${l}: ${k}`).not.toMatch(/xmtp|decentrali|descentraliz|dezentral|децентрал|去中心化|audited|auditad/i);
        expect(says[l].trim(), `${l}: ${k}`).not.toBe('');
        expect(marks(says[l]), `${l}: ${k}`).toBe(marks(says.en));
      }
    }
  });

  it('leaves no page that names XMTP, in any language, but the ones that bind and the past', async () => {
    for (const l of LOCALES) {
      const own = l === 'en' ? {} : JSON.parse(fs.readFileSync(`lib/i18n/docs/${l}.json`, 'utf8'));
      const tr = docs.translatorFrom(await network.docsOnOurNetwork(l, own, true));
      for (const p of pages) {
        if (docs.ENGLISH_ONLY_SLUGS.has(p.slug) || PAST_PAGES.has(p.slug)) continue;
        const left = docs.docTexts(docs.translatePage(p, tr, l)).filter((s) => /xmtp/i.test(s) && !PAST.some((x) => tr(x) === s));
        // The source of a diagram is shown as it is written, and its drawing is translated (lib/docs/i18n.ts).
        const drawn = new Set(p.blocks.filter((b) => b.t === 'diagram').flatMap((b) => docs.blockTexts(b)));
        expect(left.filter((s) => !drawn.has(s)), `${l} ${p.slug}`).toEqual([]);
      }
    }
  });

  it('is there only in a build for our network, and an English reader gets no note about the language', async () => {
    const own = { a: 'b' };
    expect(await network.docsOnOurNetwork('es', own, false)).toBe(own);
    const legal = pages.find((p) => p.slug === 'privacy')!, chat = pages.find((p) => p.slug === 'ledger-chat')!, guide = pages.find((p) => p.slug === 'community-guidelines')!;
    const en = docs.translatorFrom(await network.docsOnOurNetwork('en', {}, true));
    expect(docs.translatePage(legal, en, 'en')).toBe(legal);
    expect(docs.translatePage(guide, en, 'en').blocks).toHaveLength(guide.blocks.length);
    const now = docs.translatePage(chat, en, 'en');
    expect(now.blocks).toHaveLength(chat.blocks.length);
    expect(now.blocks.find((b) => b.t === 'h2' && b.text === 'Our server carries your messages and cannot read them')).toBeTruthy();
  });
});
