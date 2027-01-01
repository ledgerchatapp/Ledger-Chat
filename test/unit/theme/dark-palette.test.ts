import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { FILES, glassTokens, light } from '../../../scripts/theme/build.mjs';

const { ROLES, TOKENS, MORE } = createRequire(import.meta.url)('../../../scripts/theme/dark-palette.cjs') as { ROLES: Record<string, Record<string, string>>; TOKENS: Record<string, string>; MORE: Record<string, string> };
const L = (hex: string) => { const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [hi, lo] = [L(a), L(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe('the dark palette (scripts/theme/dark-palette.cjs)', () => {
  it('is what the two stylesheets say: nobody edited them by hand', () => {
    for (const [file, write] of Object.entries(FILES)) expect(fs.readFileSync(file, 'utf8'), `${file}: node scripts/theme/build.mjs`).toBe(write());
  });

  // What is read on paper is read in dark on any of the three grounds of dark mode.
  const GROUNDS = { page: '141900', card: '1c220a', quiet: '292e17' };
  const READ = ['141900', '292e17', '333922', '4b4f3b', '626554', '757869', 'c0362c', 'a82e25', '8f5b00', '6e470c', '3d6b00', '335a00'];
  it.each(READ)('words in #%s pass 4.5 to 1 on every dark ground', (hex) => {
    for (const [name, ground] of Object.entries(GROUNDS)) expect(ratio(ROLES.t[hex], ground), `#${hex} → #${ROLES.t[hex]} on the ${name}`).toBeGreaterThanOrEqual(4.5);
  });

  it('a button that turns keeps its words: paper on ink is ink on paper', () => {
    for (const [word, ground] of [['fff9f2', '141900'], ['fff9f2', '292e17'], ['fff9f2', '626554'], ['fff9f2', '3d6b00'], ['fff9f2', 'c0362c'], ['fff9f2', '8f5b00']]) {
      expect(ratio(ROLES.t[word], ROLES.b[ground]), `#${word} on #${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('a notice keeps its words on its tint', () => {
    for (const [word, ground] of [['a82e25', 'fdeeec'], ['c0362c', 'fdeeec'], ['6e470c', 'fdf5e6'], ['8f5b00', 'fdf5e6'], ['141900', 'ecffa8'], ['141900', 'f4ffcc'], ['3d6b00', 'faffe6']]) {
      expect(ratio(ROLES.t[word], ROLES.b[ground]), `#${word} on #${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('the named inks pass on the named grounds, and more so with more contrast', () => {
    for (const ground of ['--ld-canvas', '--ld-surface', '--ld-subtle']) for (const ink of ['--ld-ink', '--ld-text-2', '--ld-text-3', '--ld-ok', '--ld-warn', '--ld-danger']) expect(ratio(TOKENS[ink], TOKENS[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    for (const ink of ['--ld-text-2', '--ld-text-3'] as const) expect(ratio(MORE[ink], TOKENS['--ld-surface'])).toBeGreaterThan(ratio(TOKENS[ink], TOKENS['--ld-surface']));
  });

  it('everything that turns goes back inside a piece that stays as it is', () => {
    const css = fs.readFileSync('app/theme-dark.css', 'utf8'), kept = css.slice(css.indexOf('[data-tone="fixed"], .msg-bubble-sent'));
    const block = kept.slice(kept.indexOf('{') + 1, kept.indexOf('}')), was = light();
    for (const name of new Set([...Object.keys(TOKENS), ...glassTokens()])) expect(block, name).toContain(`${name}: ${was[name]};`);
    for (const [role, map] of Object.entries(ROLES)) for (const hex of Object.keys(map)) expect(block).toContain(`--${role}-${hex}: initial;`);
  });

  it('is never seen on paper, and only under data-theme="dark"', () => {
    const css = fs.readFileSync('app/theme-dark.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toContain('@media not print {');
    expect(css).not.toMatch(/prefers-color-scheme/);
    const selectors = [...css.matchAll(/(?:^|[}{])\s*([^{}@]+)\{/g)].map((m) => m[1].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(8);
    const parts = (s: string) => { const out = ['']; let deep = 0; for (const c of s) { if (c === '(') deep++; if (c === ')') deep--; if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c; } return out; };
    for (const s of selectors) for (const one of parts(s)) expect(one.trim(), one).toMatch(/\[data-theme="dark"\]|^html\[data-theme-turning\]/);
  });
});
