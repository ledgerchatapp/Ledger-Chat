/**
 * What was swept on 31 Dec 2026 does not come back (docs/cleanup/REGISTRO_LIMPIEZA.md). A file that no page, route or program of the
 * app reaches is dead, or it is switched off and scripts/cleanup/reach-allow.json says why.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { judge, leftOver } from '../../../scripts/cleanup/reach.mjs';

const read = (f: string) => readFileSync(f, 'utf8');
const { total, left } = leftOver();
const allow = JSON.parse(read('scripts/cleanup/reach-allow.json')) as Record<string, string>;

describe('nothing is left over', () => {
  it('sees the app: most of it is reached, and what is known to be off is not', () => {
    expect(total).toBeGreaterThan(1500);
    expect(left.length / total).toBeLessThan(0.03);
    expect(left.map((x: { file: string }) => x.file)).toContain('lib/xmtp/v8/client.ts');
  });

  it('every file of the app is reached, or has a reason that still holds', () => {
    const { unexplained, stale } = judge(left, allow);
    expect(unexplained.map((x: { file: string }) => x.file)).toEqual([]);
    expect(stale).toEqual([]);
    for (const why of Object.values(allow)) expect(why.length).toBeGreaterThan(30);
  });

  it('would notice a file that nobody reaches, and a reason with nothing to explain', () => {
    const plant = [...left, { file: 'lib/planted.ts', lines: 1, by: [] }];
    expect(judge(plant, allow).unexplained.map((x: { file: string }) => x.file)).toEqual(['lib/planted.ts']);
    expect(judge(left, { ...allow, 'lib/gone.ts': 'x' }).stale).toEqual(['lib/gone.ts']);
  });

  it('the ignore lists name what exists, or what a build or an editor makes', () => {
    const made = /^(node_modules|\.next|\.env|\.gemini|\.vscode|\.idea|\.git|out|build|\.turbo|\.DS_Store|artifacts|cache|typechain-types|\.openzeppelin|tsconfig\.tsbuildinfo|selfhost\/state|engine\/target|engine\/browser\/pkg|packages\/ledgerchat-agent\/engine)$/;
    for (const f of ['.railwayignore', '.dockerignore']) {
      const names = read(f).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.includes('*')).map((l) => l.replace(/^!/, '').replace(/^\/|\/$/g, ''));
      expect(names.filter((n) => !made.test(n) && !existsSync(n)), f).toEqual([]);
    }
  });
});

describe('the list of packages that could go', () => {
  const list = JSON.parse(read('perf/deps-candidates.json')) as { candidates: string[]; dev: string[]; config: string[] };

  it('does not offer the one that every start needs', () => {
    // scripts/railway-pre-deploy.js: with no `pg`, the migrations do not run.
    expect(read('scripts/railway-pre-deploy.js')).toContain("require('pg')");
    expect([...list.candidates, ...list.dev, ...list.config]).not.toContain('pg');
  });

  it('names only packages that are there', () => {
    const { dependencies } = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    expect([...list.candidates, ...list.dev, ...list.config].filter((d) => !(d in dependencies))).toEqual([]);
  });
});

describe('SECURITY.md cites code that runs', () => {
  const table = read('SECURITY.md').split('## Properties the code enforces')[1].split('\n## ')[0];
  const cited = [...table.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1]);

  it('every file of the table exists, and the app reaches the ones that are its own', () => {
    expect(cited.length).toBeGreaterThan(8);
    expect(cited.filter((f) => !existsSync(f))).toEqual([]);
    const off = new Set(left.map((x: { file: string }) => x.file));
    expect(cited.filter((f) => off.has(f))).toEqual([]);
  });
});
