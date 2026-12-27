/**
 * The app stores at the foot of the landing and of /connect (components/brand/StoreBadges.tsx, lib/brand/stores.ts).
 * The operator, 27-12-2026: Google Play in closed beta, open to everyone soon, the App Store later; the App Store as a name in
 * text until the app is there (Apple licenses its badge and icon only for apps on the App Store).
 */
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => React.createElement('img', p) }));

import { StoreBadges } from '@/components/brand/StoreBadges';
import { MARK_HEIGHT, STATE_LABEL, STORES } from '@/lib/brand/stores';
import { BRAND_FILES } from '@/lib/landing/content';

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
/** Marks every text that went through t(), so a text that did not shows up bare. */
const t = (k: string) => `‹${k}›`;
const html = renderToStaticMarkup(React.createElement(StoreBadges, { t }));
const text = html.replace(/<[^>]+>/g, '|').split('|').map((x) => x.trim()).filter(Boolean);

describe('where Ledger Chat stands in the stores', () => {
  it('Google Play: closed beta, open to everyone soon; the App Store: later', () => {
    expect(STORES.map((x) => [x.id, x.state, x.line])).toEqual([
      ['google-play', 'closed-beta', 'Open to everyone soon.'],
      ['app-store', 'later', 'After Google Play.'],
    ]);
  });

  it('links to no listing: the Play listing opens only for testers, and there is no App Store one', () => {
    for (const s of STORES) expect(s.href).toBeNull();
    expect(html).not.toContain('<a ');
  });

  it('shows the Google Play logo as received, and the App Store as its name in text, with no Apple mark', () => {
    const gp = STORES[0].mark!;
    expect(existsSync(join(root, 'public', gp.src))).toBe(true);
    expect(createHash('sha256').update(readFileSync(join(root, 'public', gp.src))).digest('hex').slice(0, 16)).toBe('d8ccf3cdd81401ea');
    expect(html).toContain(`src="${gp.src}" alt="Google Play" width="${Math.round((567 / 128) * MARK_HEIGHT)}" height="${MARK_HEIGHT}"`);
    expect(STORES[1].mark).toBeNull();
    expect(text).toContain('App Store');
    expect(readdirSync(join(root, 'public/brand/stores'))).toEqual(['google-play.webp']);
  });

  it('records the Google Play file with the other third-party marks', () => {
    expect(BRAND_FILES.googlePlay).toBe('/brand/stores/google-play.webp');
    expect(read('public/brand/README.md')).toMatch(/## \/brand\/stores\/google-play\.webp[\s\S]*Pending \(the operator, with counsel\)/);
  });
});

describe('the block', () => {
  it('passes every sentence through t(); only the two store names are left as they are', () => {
    const bare = text.filter((x) => !x.startsWith('‹'));
    expect(bare).toEqual(['App Store']);
    for (const k of ['Ledger Chat on your phone', STATE_LABEL['closed-beta'], STATE_LABEL.later, 'Open to everyone soon.', 'After Google Play.']) expect(text).toContain(`‹${k}›`);
  });

  it('gives each state its sign and its word', () => {
    const states = [...html.matchAll(/<span class="[^"]*" data-state="([^"]+)"><svg[\s\S]*?<\/svg>‹([^›]+)›<\/span>/g)].map((m) => [m[1], m[2]]);
    expect(states).toEqual([['closed-beta', 'Closed beta'], ['later', 'Later']]);
  });

  it('says what the Android app is: the chat, without payments (lib/edition/play.ts)', () => {
    expect(text).toContain('‹The Android app is the chat: messages, calls and communities. Private payments stay on the web.›');
    expect(read('lib/edition/play.ts')).toMatch(/No wallet, no payments/);
    expect(read('docs/play/README.md')).toMatch(/La versión 1\.0 no lleva dinero/);
  });

  it('brings no colour of its own: only the tokens of app/ledger-ds.css', () => {
    const css = read('components/brand/StoreBadges.module.css');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(css).toContain('var(--ld-line)');
    expect(css).not.toMatch(/animation|@keyframes/);
  });

  it('is at the foot of the landing and of /connect, and not in the Android app', () => {
    expect(read('components/landing/site/Chrome.tsx')).toMatch(/<WebOnly>\s*<StoreBadges t=\{t\} className=\{s\.footStores\} \/>\s*<\/WebOnly>/);
    expect(read('components/connect/ConnectView.tsx')).toMatch(/<WebOnly>\s*<StoreBadges t=\{t\} compact className=\{s\.stores\} \/>\s*<\/WebOnly>/);
  });

  it('is translated into the four languages', () => {
    const keys = ['Ledger Chat on your phone', 'Closed beta', 'Later', 'Open to everyone soon.', 'After Google Play.', 'The Android app is the chat: messages, calls and communities. Private payments stay on the web.'];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
