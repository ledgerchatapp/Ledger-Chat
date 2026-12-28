import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EntryOrderPlugin } from '../../../scripts/repro/entry-order.js';

type Seal = () => void;
/** The two hooks of webpack that the plugin uses, and the pages in the order in which the disk gave them. */
function sealed(names: string[]) {
  const seals: { stage: number; run: Seal }[] = [];
  const entries = new Map(names.map((n) => [n, { page: n }]));
  const compilation = { entries, hooks: { seal: { tap: (o: { stage: number }, run: Seal) => { seals.push({ stage: o.stage, run }); } } } };
  new EntryOrderPlugin().apply({ hooks: { thisCompilation: { tap: (_: string, f: (c: typeof compilation) => void) => f(compilation) } } });
  seals.forEach((s) => s.run());
  return { entries, seals };
}

describe('the same pages in the same order, in every build', () => {
  const disk = ['main', 'main-app', 'app/api/auth/csrf/route', 'app/api/auth/enclave-pin/route', 'app/api/auth/kyc-verify/route', 'app/page', 'app/layout', 'pages/_app'];

  it('gives one order for any order of the disk', () => {
    const a = [...sealed(disk).entries.keys()];
    expect([...sealed([...disk].reverse()).entries.keys()]).toEqual(a);
    expect([...sealed([...disk.slice(3), ...disk.slice(0, 3)]).entries.keys()]).toEqual(a);
    expect(a).toEqual([...disk].sort());
  });

  it('keeps every page with its own code', () => {
    const { entries } = sealed(disk);
    expect(entries.size).toBe(disk.length);
    for (const n of disk) expect(entries.get(n)).toEqual({ page: n });
  });

  it('goes before the rest of what webpack does when it makes the groups', () => {
    expect(sealed(disk).seals.map((s) => s.stage)).toEqual([-1000]);
  });

  it('is in the build that people receive, and nothing shuffles the pages there', () => {
    const config = readFileSync('next.config.js', 'utf8');
    expect(config).toMatch(/if \(!isServer && !dev\) config\.plugins\.push\(new EntryOrderPlugin\(\)\);\n {8}return config;/);
    expect(config).not.toMatch(/X_SEED|Math\.random/);
  });
});
