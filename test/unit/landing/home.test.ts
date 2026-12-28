/**
 * The landing (HomeLanding.tsx, lib/landing/home.ts): one switch turns the whole page from what the people talking see to what
 * everyone else does, and under each chapter, always in sight, is what is seen from outside.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DIRECT, DIRECT_CHAPTER, GROUP, HOME_COPY, PAY, SEES, TALK, WORK, YOU, CHECK } from '@/lib/landing/home';
import { labelOf } from '@/lib/landing/claims';
import { MAX_LARGE_FILE_BYTES } from '@/lib/chat/large-file';

const read = (p: string) => readFileSync(p, 'utf8');
const page = read('components/landing/site/HomeLanding.tsx');
const css = read('components/landing/site/home.module.css');
const phones = read('components/landing/site/phones.module.css');

describe('the two sides', () => {
  it('the switch is two radio buttons and CSS: it needs no script and nothing of the page is one', () => {
    expect(page).not.toMatch(/^'use client'/);
    expect(page.match(/type="radio" name="side"/g)).toHaveLength(2);
    expect(css).toContain(".home:has(input[value='outside']:checked) { --out: 1; --in-is: hidden; --out-is: visible; }");
    // The side that is not shown is not read out either.
    expect(phones).toContain('visibility: var(--in-is, visible);');
    expect(phones).toContain('visibility: var(--out-is, hidden);');
    for (const f of ['HeroConversation', 'Phones', 'PhotoMockup']) expect(read(`components/landing/site/${f}.tsx`), f).not.toMatch(/^'use client'/m);
  });

  it('what is seen from outside is written under every chapter, on both sides of the page', () => {
    const all = [...TALK.steps, GROUP, DIRECT, PAY, YOU];
    for (const c of all) expect(c.outside.length, c.title).toBeGreaterThan(20);
    expect(page.match(/<Seen mark=\{mark\}>/g)!.length).toBeGreaterThanOrEqual(4);
    expect(css).not.toMatch(/\.seen \{[^}]*(display: none|visibility)/);
  });

  it('the words never wait for the animation: it is one, short, and only where motion is welcome', () => {
    expect(phones).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.opens/);
    expect(css + phones).not.toMatch(/infinite|scroll-behavior|scroll-snap/);
    expect(read('components/landing/site/ScrollMotion.tsx')).toMatch(/reduce\)'\)\.matches\) \{\s*turn\(\);/);
  });
});

describe('what it says is what there is', () => {
  it('our own row comes from the list that the app shows in Settings', () => {
    expect(page).toContain('SERVER_CAN_READ.map((r) => t(r.label))');
    expect(page).toContain('SERVER_CANNOT_READ.map((r) => t(r.label))');
    expect(SEES.rows.map((r) => r.who)).not.toContain(SEES.server);
  });

  it('the direct link has its chapter when it has been proved, not before', () => {
    expect(DIRECT_CHAPTER).toBe(labelOf('direct') === 'Live');
  });

  it('there is no external audit, and the page says it where it asks to be checked', () => {
    const audit = JSON.parse(read('deployments/aztec-mainnet.json')).audit ?? null;
    expect(audit).toBeNull();
    expect(CHECK.review).toMatch(/Not an external audit/);
    expect(PAY.note).toMatch(/closed beta.*web only.*no external audit/);
    expect(WORK.limit).toMatch(/no external audit yet, and no certification/);
  });

  it('no standard, customer or figure that nobody can show', () => {
    const copy = JSON.stringify(HOME_COPY);
    expect(copy).not.toMatch(/GDPR|RGPD|HIPAA|ISO ?27|SOC ?2|complian/i);
    expect(copy).not.toMatch(/\b(?:most|more) (?:secure|private) than|quantum|100 ?%|#1|world/i);
    expect(JSON.stringify(GROUP)).not.toMatch(/\b\d+ (?:people|participants)|unlimited|as many/i);
  });

  it('32 GB is the limit of the code', () => {
    expect(MAX_LARGE_FILE_BYTES).toBe(32 * 1024 ** 3);
    expect(TALK.steps.find((s) => s.id === 'send')!.body).toContain('32 GB');
  });
});
