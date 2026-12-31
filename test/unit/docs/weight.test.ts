/** 31 Dec 2026: the menu of the documentation imported the registry, and each page downloaded the text of all of them, 107 KB of its 251. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAV, NAV_LINKS } from '@/lib/docs/registry';

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'components/docs', 'components/read'], { encoding: 'utf8' }).split('\n').filter((f) => /\.tsx?$/.test(f));
const inBrowser = (src: string) => /^\s*(\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(src);
/** What a file of the browser brings with it when it loads: not a type, not what it asks for on use. */
const brings = (f: string): string[] => [...readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
const find = (from: string, f: string) => [from.startsWith('@/') ? from.slice(2) : join(dirname(f), from)].flatMap((p) => [p, `${p}.ts`, `${p}.tsx`]).find((p) => /\.tsx?$/.test(p) && existsSync(p));

describe('what a reader of one page downloads', () => {
  it('the menu is a title and an address for each page', () => {
    expect(NAV_LINKS.flatMap((g) => g.pages.map((p) => p.href))).toEqual(NAV.flatMap((g) => g.pages.map((p) => p.href)));
    for (const g of NAV_LINKS) for (const p of g.pages) expect(Object.keys(p).sort()).toEqual(['href', 'label']);
    expect(JSON.stringify(NAV_LINKS).length).toBeLessThan(6_000);
  });
  it('nothing that runs in the browser brings the texts of the pages', () => {
    const start = files.filter((f) => inBrowser(readFileSync(f, 'utf8')));
    expect(start.length).toBeGreaterThan(5);
    for (const f of start) {
      const seen = new Set<string>(), todo = [f];
      for (let x; (x = todo.pop());) { if (seen.has(x)) continue; seen.add(x); expect(/^lib\/(docs\/(registry|searchIndex|pages\/)|seo\/(pages\/|compare))/.test(x), `${f} brings ${x}`).toBe(false); for (const from of brings(x)) if (/^(@\/|\.)/.test(from)) { const to = find(from, x); if (to) todo.push(to); } }
    }
  });
});
