/**
 * The inventory of what the app does (lib/landing/capabilities.ts), which the landing and /everything are drawn from. A row that
 * points to a file that is gone, to a page that does not exist or to a text without its translation fails here, and so does one
 * that says it works before anybody has seen it work.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CAPABILITIES, EVERYTHING, GROUPS, WHERE, labelFor } from '@/lib/landing/capabilities';
import { HOME_COPY } from '@/lib/landing/home';
import { CLAIMS, LABELS } from '@/lib/landing/claims';
import { NAV } from '@/lib/docs/registry';
import { textsDeep } from '@/lib/i18n/deep';
import { readDictionary } from '@/lib/i18n/fragments';
import { isPublicContentPage } from '@/lib/routing/publicPages';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const docs = new Set(NAV.flatMap((g) => g.pages.map((p) => p.href)));

describe('everything that the app does', () => {
  it('has a row each, with a name of its own, in a group that is drawn', () => {
    expect(new Set(CAPABILITIES.map((c) => c.id)).size).toBe(CAPABILITIES.length);
    expect(new Set(CAPABILITIES.map((c) => c.name)).size).toBe(CAPABILITIES.length);
    for (const g of GROUPS) expect(CAPABILITIES.filter((c) => c.group === g.id).length, g.id).toBeGreaterThan(0);
    for (const c of CAPABILITIES) expect(GROUPS.map((g) => g.id), c.id).toContain(c.group);
  });

  it('each row is shown by files that exist, and its link leads to a page', () => {
    for (const c of CAPABILITIES) {
      expect(c.proof.length, c.id).toBeGreaterThan(0);
      for (const p of c.proof) expect(existsSync(join(root, p)), `${c.id}: ${p}`).toBe(true);
      if (!c.href) continue;
      if (c.href.startsWith('/docs/')) expect(docs.has(c.href), `${c.id}: ${c.href}`).toBe(true);
      else expect(existsSync(join(root, 'app', c.href, 'page.tsx')), `${c.id}: ${c.href}`).toBe(true);
    }
  });

  it('what has not been proved where people will use it says so, in its label and in its words', () => {
    const testing = CAPABILITIES.filter((c) => labelFor(c) === 'In testing');
    expect(testing.map((c) => c.id)).toEqual(expect.arrayContaining(['direct', 'nearby', 'agent']));
    for (const c of testing) expect(c.text, c.id).toMatch(/not yet proved|first live test is under way/i);
    expect(CAPABILITIES.find((c) => c.id === 'screen')!.text).toMatch(/has not been tried on a real one yet/);
  });

  it('money is on the web only, as in the Android app 1.0 (lib/edition/play.ts)', () => {
    for (const c of CAPABILITIES.filter((x) => x.group === 'pay')) expect(c.where, c.id).toBe('web');
    expect(CAPABILITIES.find((c) => c.id === 'payments')!.text).toMatch(/account that pays the network fee is public.*no external audit/);
  });

  it('Status and public communities are never told as private', () => {
    expect(CAPABILITIES.find((c) => c.id === 'status')!.text).toMatch(/not end-to-end encrypted/);
    expect(CAPABILITIES.find((c) => c.id === 'communities')!.text).toMatch(/our server keeps them and anyone on Ledger Chat can read them/);
  });

  it('every claim of the register that the app shows today has its row', () => {
    const used = new Set(CAPABILITIES.map((c) => c.claim));
    // Rows of the register that are about the project, not something a person does, or that another row already tells.
    const other = new Set(['payments', 'communityMls', 'contactsOnDevice', 'record', 'scale', 'security', 'relationships']);
    expect(CLAIMS.map((c) => c.id).filter((id) => !used.has(id) && !other.has(id))).toEqual([]);
  });

  it.each(['es', 'de', 'ru', 'zh'] as const)('%s: every text of the landing and of /everything has a translation', (l) => {
    const texts = textsDeep({ HOME_COPY, EVERYTHING, WHERE, GROUPS });
    for (const c of CAPABILITIES) { texts.add(c.name); texts.add(c.text); }
    for (const x of LABELS) texts.add(x);
    for (const f of ['HomeLanding', 'Phones', 'Everything', 'HeroConversation']) for (const m of read(`components/landing/site/${f}.tsx`).matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)) texts.add(m[1]);
    for (const m of read('components/landing/site/Everything.tsx').matchAll(/^ {2}(?:Live|'[^']+'): '([^']+)',$/gm)) texts.add(m[1]);
    const dict = readDictionary(l);
    const missing = [...texts].filter((s) => /\p{L}{2}/u.test(s) && !/^[a-z]+\/[\w./-]+$|THREAD|\.tsx?$|\.md$/.test(s) && !(s in dict));
    expect(missing, missing.slice(0, 12).join('\n')).toEqual([]);
  });

  it('the page is open to everyone, in the site map and in the menu', () => {
    expect(isPublicContentPage('/everything')).toBe(true);
    expect(read('middleware.ts')).toContain("'/everything',");
    expect(read('app/sitemap.ts')).toContain('/everything`');
    expect(read('lib/landing/chapters.ts')).toContain("{ href: '/everything', label: 'Features' }");
  });
});
