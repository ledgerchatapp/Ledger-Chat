/**
 * No element of the public pages looks different depending on which style file loads first (28 December 2026). The styles of the
 * landing are in several modules and Next.js puts them in files, and in an order, of its own (css-chunking-plugin.js). An element
 * with a class of two of them, where both set the same property with the same weight, changed with each build: the title of
 * «One conversation» was in the middle or to one side. The one that has to win carries a second class.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const SITE = 'components/landing/site';
const WHOLE: Record<string, string[]> = {
  margin: ['margin-top', 'margin-bottom', 'margin-left', 'margin-right'],
  padding: ['padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'padding-block'],
  background: ['background-color', 'background-image'],
  border: ['border-top', 'border-bottom', 'border-color'],
};
const wide = (p: Set<string>) => new Set([...p, ...[...p].flatMap((x) => WHOLE[x] ?? [])]);

/** What a class says when it stands alone in its selector, with or without a media query. */
function alone(file: string): Map<string, Set<string>> {
  const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Map<string, Set<string>>();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const sel of m[1].split(',').map((x) => x.trim())) {
    const c = /^\.([\w-]+)$/.exec(sel)?.[1];
    if (!c) continue;
    const props = out.get(c) ?? new Set<string>();
    for (const d of m[2].split(';')) if (d.includes(':') && !d.includes('!important')) props.add(d.split(':')[0].trim());
    out.set(c, props);
  }
  return out;
}

const pages = [...readdirSync(join(root, SITE)).filter((f) => f.endsWith('.tsx')).map((f) => `${SITE}/${f}`), 'app/record/page.tsx', 'app/security/page.tsx', 'app/trust/page.tsx', 'app/status/page.tsx', 'app/dashboard/page.tsx'];
const cache = new Map<string, Map<string, Set<string>>>();
const styles = (f: string) => cache.get(f) ?? cache.set(f, alone(f)).get(f)!;

describe('the order of the style files', () => {
  it('changes nothing: an element never takes the same property from two of them with the same weight', () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const page of pages) {
      const src = read(page);
      const files = new Map([...src.matchAll(/import (\w+) from ['"]([^'"]*\.module\.css)['"]/g)].map((m) => [m[1], m[2].startsWith('@/') ? m[2].slice(2) : posix.join(posix.dirname(page), m[2])] as const).filter(([, f]) => f.startsWith(SITE)));
      if (files.size < 2) continue;
      for (const m of src.matchAll(/className=\{`([^`]*)`\}/g)) {
        const classes = [...m[1].matchAll(/\b(\w+)\.([a-zA-Z]\w*)/g)].filter((x) => files.has(x[1])).map((x) => ({ file: files.get(x[1])!, name: x[2] }));
        for (const [i, a] of classes.entries()) for (const b of classes.slice(i + 1)) {
          if (a.file === b.file) continue;
          seen++;
          const A = styles(a.file).get(a.name), B = styles(b.file).get(b.name);
          if (!A || !B) continue;
          const both = [...new Set([...[...wide(A)].filter((p) => B.has(p)), ...[...A].filter((p) => wide(B).has(p))])];
          if (both.length) wrong.push(`${page}: .${a.name} and .${b.name} both set ${both.join(', ')}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(10);
    expect([...new Set(wrong)]).toEqual([]);
  });
});
