// @vitest-environment node
/**
 * The compiler of the build takes every file of the app. It is not the one of the tests nor the one of the types, and it does not read quite the same:
 * `for (const of of list)` passed both, and on 31 December 2026 nothing could be deployed for half an hour because of it. The build says it too, at the
 * end of twenty minutes and of a queue. This, in seconds.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

const { loadBindings, transformSync } = createRequire(import.meta.url)('next/dist/build/swc/index.js') as { loadBindings: () => Promise<unknown>; transformSync: (code: string, o: unknown) => unknown };
const refused = (file: string, code: string): string | null => {
  try { transformSync(code, { filename: file, jsc: { parser: { syntax: 'typescript', tsx: file.endsWith('x') }, target: 'es2022' } }); return null; } catch (e) { return `${file}: ${String((e as Error)?.message ?? e).split('\n')[0]}`; }
};

it('the compiler of the build takes every file of the app', async () => {
  await loadBindings();
  // It would say so.
  expect(refused('x.ts', 'for (const of of [1]) console.log(of);')).toContain('x.ts');
  const files = execFileSync('git', ['ls-files', 'app', 'components', 'lib', 'hooks', 'middleware.ts', 'instrumentation.ts'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'));
  expect(files.length).toBeGreaterThan(1_000);
  expect(files.map((f) => refused(f, readFileSync(f, 'utf8'))).filter(Boolean)).toEqual([]);
}, 120_000);
