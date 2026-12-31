/**
 * A library that is asked for whole comes whole, and to every page that uses a piece of it.
 *
 * webpack leaves out what nobody uses, and it sees what is used in `const { http } = await import('viem')`. In a list of several,
 * `const [{ http }, …] = await Promise.all([import('viem'), …])`, it does not, and takes it that everything is. One line like that, in a part
 * of the wallet that hardly anybody opens, put the 800 networks of viem/chains in the first download of the chat: 124 KB of 1,473, and a
 * seventh of the code that a phone has to read (31 Dec 2026). There, webpackExports says which ones.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const LIBRARIES = /^(viem(\/[a-z-]+)*|wagmi(\/[a-z-]+)*|@wagmi\/core|@reown\/.+)$/;
const files = ['app', 'components', 'config', 'hooks', 'lib'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => path.join(d, f))).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'));

/** Every import() of one of them that takes it whole, or names what is not what is used. */
export function whole(source: string): string[] {
  const bad: string[] = [];
  for (const m of source.matchAll(/import\(\s*(?:\/\*\s*webpackExports: \[([^\]]*)\]\s*\*\/\s*)?'([^']+)'\)/g)) {
    if (!LIBRARIES.test(m[2])) continue;
    const before = source.slice(0, m.index);
    if (/typeof\s+$/.test(before) || /\{[^{}]*\}\s*=\s*await\s+$/.test(before)) continue; // a type, or the form that webpack reads by itself
    if (!m[1]) { bad.push(`import('${m[2]}')`); continue; }
    // In its list: the names between the braces that stand in the same place.
    const start = before.lastIndexOf('await Promise.all(['), said = m[1].split(',').map((x) => x.trim().replace(/"/g, '')).sort();
    const names = before.slice(before.lastIndexOf('const [', start), start).match(/\{[^{}]*\}/g) ?? [], place = (before.slice(start).match(/import\(/g) ?? []).length;
    const used = (names[place] ?? '').replace(/[{}]/g, '').split(',').map((x) => x.split(':')[0].trim()).filter(Boolean).sort();
    if (start < 0 || used.join() !== said.join()) bad.push(`import('${m[2]}') says ${said.join(', ')} and uses ${used.join(', ')}`);
  }
  return bad;
}

describe('only what is used of a library', () => {
  it('no file asks for one whole', () => {
    expect(files.length).toBeGreaterThan(1500);
    expect(files.flatMap((f) => whole(readFileSync(f, 'utf8')).map((x) => `${f}: ${x}`))).toEqual([]);
  });

  it('sees the line that did it, and a list of names that is not the one used', () => {
    expect(whole("const [{ createPublicClient, http }, { mainnet }] = await Promise.all([import('viem'), import('viem/chains')]);")).toEqual(["import('viem')", "import('viem/chains')"]);
    expect(whole(`const [{ a }, { http, sha256 }] = await Promise.all([import('./a'), import(/* webpackExports: ["http"] */ 'viem')]);`)).toHaveLength(1);
    expect(whole(`const [{ a }, { http, sha256: s }] = await Promise.all([import('./a'), import(/* webpackExports: ["http", "sha256"] */ 'viem')]);`)).toEqual([]);
    expect(whole("const { getAddress } = await import('viem');")).toEqual([]);
  });
});
