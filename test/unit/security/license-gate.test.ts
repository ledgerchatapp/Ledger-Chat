/**
 * The licence gate (29 Dec 2026): a package with a licence that nobody read cannot enter package-lock.json, and a GPL
 * one cannot enter at all. Run in CI by scripts/license-gate.mjs, in the job "TypeScript & Lint".
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { allowed, check, DECISIONS, NEVER } from '../../../scripts/license-gate.mjs';

type Decision = { name: string; licence: string | null; read: string; use: string };
const list = DECISIONS as Decision[];
const real = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version?: string; license?: string }> };
const withPackage = (name: string, license?: string) => ({ ...real, packages: { ...real.packages, [`node_modules/${name}`]: { version: '1.0.0', ...(license ? { license } : {}) } } });
const problems = (lock: unknown, decisions: Decision[] = list) => check(lock as never, decisions as never).problems as string[];

describe('the licence gate', () => {
  it('passes with the lock of today', () => {
    expect(problems(real)).toEqual([]);
  });

  it.each(['GPL-3.0', 'GPL-2.0-only', 'AGPL-3.0-or-later', 'SSPL-1.0', 'BUSL-1.1'])('stops a planted package under %s, even with a decision', (license) => {
    const planted = withPackage('planted', license);
    expect(problems(planted)).toEqual([`planted@1.0.0: ${license} can never be in this project`]);
    expect(problems(planted, [...list, { name: 'planted', licence: license, read: 'x', use: 'x' }])).toContain(`planted@1.0.0: ${license} can never be in this project`);
  });

  it('stops a licence that nobody read, and a package that declares none', () => {
    expect(problems(withPackage('planted', 'LGPL-3.0-only'))[0]).toContain('no decision about it');
    expect(problems(withPackage('planted', 'SEE LICENSE IN LICENSE.md'))[0]).toContain('no decision about it');
    expect(problems(withPackage('planted'))[0]).toContain('declares no licence');
  });

  it('a decision is only for the licence it was written for', () => {
    const changed = { packages: { ...real.packages, 'node_modules/rpc-websockets': { version: '99.0.0', license: 'UNLICENSED' } } };
    expect(problems(changed).join('\n')).toContain('rpc-websockets@99.0.0');
  });

  it('a decision that covers nothing has to go', () => {
    expect(problems(real, [...list, { name: 'gone', licence: null, read: 'x', use: 'x' }])).toEqual(['the decision about gone (no licence) covers nothing now: take it out']);
  });

  it('reads SPDX expressions: one side of an OR is enough, an AND needs both', () => {
    for (const ok of ['MIT', '(MIT OR GPL-3.0)', '(MIT AND Zlib)', '(Apache-2.0 WITH LLVM-exception)', '(MIT AND (GPL-3.0 OR ISC))']) expect(allowed(ok), ok).toBe(true);
    for (const no of ['GPL-3.0', '(MIT AND GPL-3.0)', 'Apache-2.0 AND LGPL-3.0-or-later', 'UNLICENSED', '']) expect(allowed(no), no).toBe(false);
    expect(NEVER.test('LGPL-3.0-only')).toBe(false);
  });

  it('every decision says what was read and where the package runs', () => {
    for (const d of list) { expect(d.read.length, d.name).toBeGreaterThan(10); expect(d.use.length, d.name).toBeGreaterThan(10); }
  });

  it('the SDK that only allows non-commercial use is replaced with nothing in the web bundle', () => {
    expect(fs.readFileSync('next.config.js', 'utf8')).toMatch(/'@metamask\/sdk': false/);
    expect(fs.readFileSync('config/appkit.tsx', 'utf8')).not.toMatch(/metaMask\(/);
  });

  it('the CI runs it', () => {
    expect(fs.readFileSync('.github/workflows/ci.yml', 'utf8')).toMatch(/node scripts\/license-gate\.mjs/);
  });
});
