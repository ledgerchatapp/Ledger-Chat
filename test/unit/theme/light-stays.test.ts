import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { light } from '../../../scripts/theme/build.mjs';
import { ground, line, words } from '@/lib/theme/colours';

const require = createRequire(import.meta.url);
const plugin = require('../../../scripts/theme/dark-colours.cjs') as (() => postcss.Plugin) & { ON_LIME: [string, string][]; ON_GOLD: [string, string][] };
const { ROLES } = require('../../../scripts/theme/dark-palette.cjs') as { ROLES: Record<string, Record<string, string>> };
const run = (css: string, from: string) => postcss([plugin()]).process(css, { from }).css;

/** Undoes what the plugin writes, as a browser in light does: nobody defines the variable, so the colour after the comma is used. */
const inLight = (css: string) => css.replace(/rgb\(var\(--[tblsv]-[0-9a-f]{6}, (\d+) (\d+) (\d+)\) \/ ((?:var\([^()]*\)|[\d.]+)%?)\)/g, (_, r, g, b, a) => `«${r},${g},${b},${a}»`);
/** The same colours in the original, written the same way. */
const plain = (css: string) => css
  .replace(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*(var\([^()]*(?:\([^()]*\))?[^()]*\)|[\d.]+%?)\s*)?\)/g, (_, r, g, b, a) => `«${+r},${+g},${+b},${a ?? 1}»`)
  .replace(/#([0-9a-f]{6})([0-9a-f]{2})?\b/gi, (_, h, a) => `«${[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')},${a ? (parseInt(a, 16) / 255).toFixed(3) : 1}»`);
/** What the plugin adds to a rule on lime or on gold: in light it is what those variables are already (the test below). */
const ADDED = /--(?:ink|hl-ink|ld-ink):«20,25,0,1»;?|--paper:«255,249,242,1»;?|--hl-ink-2:«75,79,59,1»;?|--hl-ink-3:«98,101,84,1»;?|--gold-ink:«122,85,18,1»;?|--[tl]-[0-9a-f]{6}:initial;?/g;

const sheets: string[] = [];
const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); } else if (p.endsWith('.css')) sheets.push(p); } };
walk('app'); walk('components');

describe('light mode is what it was', () => {
  it('reads every stylesheet of the app', () => expect(sheets.length).toBeGreaterThan(40));

  it.each(sheets)('%s paints the same colours in light', (file) => {
    const css = fs.readFileSync(file, 'utf8');
    const norm = (s: string) => s.replace(/\s+/g, '').replace(ADDED, '').replace(/(?<=[;{])color:var\(--lime\)/g, 'color:«200,250,0,1»').replace(/;}/g, '}');
    const now = norm(plain(inLight(run(css, path.resolve(file))))), was = norm(plain(css));
    let i = 0; while (i < was.length && was[i] === now[i]) i++;
    expect(now.slice(Math.max(0, i - 60), i + 60), 'the first difference').toBe(was.slice(Math.max(0, i - 60), i + 60));
  });

  it('what the build adds on lime and on gold is, in light, what it was', () => {
    const was = { ...light(), '--ink': '#141900', '--paper': '#fff9f2' } as Record<string, string>, gold = fs.readFileSync('components/personhood/IdentityCard.module.css', 'utf8');
    for (const [name, value] of [...plugin.ON_LIME, ...plugin.ON_GOLD]) {
      if (/^--[tbl]-/.test(name)) expect(value).toBe('initial');
      else if (name === '--gold-ink') expect(gold).toContain(`--gold-ink: ${value};`);
      else expect(was[name].replace('var(--ink)', '#141900'), name).toBe(value);
    }
  });

  it('a colour in code gives in light the colour it is given', () => {
    expect(words('#141900')).toBe('rgb(var(--t-141900, 20 25 0))');
    expect(ground('#fff9f2', 0.96)).toBe('rgb(var(--b-fff9f2, 255 249 242) / 0.96)');
    expect(line('#E8E8E6')).toBe('rgb(var(--l-e8e8e6, 232 232 230))');
  });

  it('every colour given in code has a dark value for that job', () => {
    const role = { words: 't', ground: 'b', line: 'l' } as const, missing: string[] = [];
    const look = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) look(p); else if (/\.tsx?$/.test(p)) for (const [, job, hex] of fs.readFileSync(p, 'utf8').matchAll(/\b(words|ground|line)\('#([0-9a-fA-F]{6})'/g)) if (!(hex.toLowerCase() in ROLES[role[job as keyof typeof role]])) missing.push(`${p}: ${job}('#${hex}')`); } };
    look('app'); look('components'); look('lib');
    expect(missing).toEqual([]);
  });
});

describe('what the build writes', () => {
  const out = (css: string, file = '/x/components/a.module.css') => run(css, file);
  it('turns a colour by what it does', () => {
    expect(out('.a{color:#141900}')).toBe('.a{color:rgb(var(--t-141900, 20 25 0) / 1)}');
    expect(out('.a{background:#141900}')).toContain('--b-141900');
    expect(out('.a{border-color:rgba(20,25,0,.1)}')).toBe('.a{border-color:rgb(var(--l-141900, 20 25 0) / .1)}');
  });
  it('leaves a veil a veil, and a shadow a shadow', () => {
    expect(out('.a{background:rgba(20, 25, 0, 0.5)}')).toBe('.a{background:rgba(20, 25, 0, 0.5)}');
    expect(out('.a{box-shadow:0 1px 2px rgba(20, 25, 0, 0.5)}')).toBe('.a{box-shadow:0 1px 2px rgba(20, 25, 0, 0.5)}');
    // A hairline all round and the light on an edge are not shadows.
    expect(out('.a{box-shadow:0 0 0 1px rgba(20, 25, 0, 0.1), 0 8px 20px rgba(20, 25, 0, 0.1)}')).toBe('.a{box-shadow:0 0 0 1px rgb(var(--l-141900, 20 25 0) / 0.1), 0 8px 20px rgba(20, 25, 0, 0.1)}');
    expect(out('.a{box-shadow:inset 0 1px 0 #fff9f2}')).toBe('.a{box-shadow:inset 0 1px 0 rgb(var(--s-fff9f2, 255 249 242) / 1)}');
  });
  it('writes in ink on lime, in both modes', () => {
    for (const css of ['.a{background:#c8fa00;color:#141900}', '.a{background:var(--lime);color:var(--ink)}', '.a{background-color:rgb(200 250 0 / var(--tw-bg-opacity, 1))}']) expect(out(css)).toMatch(/--ink: ?#141900;.*--t-141900: ?initial/);
    expect(out('.a{background:rgba(200, 250, 0, 0.2)}')).not.toContain('initial');
  });
  it('does not touch a block written for one tone, nor the pictures', () => {
    const own = '[data-ld-tone="dark"] .a{color:#fff9f2}';
    expect(out(own)).toBe(own);
    expect(out('.a{color:#141900}', '/x/components/games/board.module.css')).toBe('.a{color:#141900}');
  });
});
