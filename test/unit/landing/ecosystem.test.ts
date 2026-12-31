/**
 * Aztec ecosystem section of the landing (28 Nov 2026): every app listed on aztec.network/apps,
 * each linking out, with a tile of the first letter of its name (its favicon came from DuckDuckGo until 31 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ECOSYSTEM } from '@/lib/landing/chapters';

const site = readFileSync('components/landing/site/SiteLanding.tsx', 'utf8');
const css = readFileSync('components/landing/site/deep.module.css', 'utf8');

describe('Aztec ecosystem on the landing', () => {
  it('lists the thirteen apps of aztec.network/apps, once each', () => {
    const names = ECOSYSTEM.apps.map((a) => a.brand);
    expect(names.length).toBe(13);
    expect(new Set(ECOSYSTEM.apps.map((a) => a.slug)).size).toBe(13);
    for (const n of ['Aztecscan', 'Galactica', 'Nemi', 'Nulo', 'Nyx', 'Olla', 'RavenHouse', 'RollingChat', 'Shield', 'Xochi', 'zk.money', 'ZKPassport']) {
      expect(names).toContain(n);
    }
    expect(ECOSYSTEM.more.href).toBe('https://aztec.network/apps');
  });

  it('links over https', () => {
    for (const a of ECOSYSTEM.apps) {
      expect(a.url, a.slug).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(['Available', 'Alpha', 'Check availability']).toContain(a.availability);
    }
  });

  it('opens each app in a new tab without a referrer, and the page asks nobody for a picture of it', () => {
    const section = site.slice(site.indexOf('id="ecosystem"'), site.indexOf('ECOSYSTEM.source'));
    expect(section).toMatch(/target="_blank" rel="noopener noreferrer"/);
    expect(section).toContain('a.brand.slice(0, 1).toUpperCase()');
    expect(section).not.toMatch(/<img|https?:/);
    expect(css).not.toMatch(/\.ecoIcon img/);
  });
});
