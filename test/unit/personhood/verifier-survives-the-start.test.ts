/**
 * 31 Dec 2026: ZKPassport was down for most of a day and starting the server again did not help. A page had begun to reach
 * `import('@zkpassport/sdk')`; Next runs every module of every page when it starts, that import() failed in silence, and what it left
 * half loaded broke the verifier of the same process (next.config.js, lib/personhood/verify.ts).
 *
 * This does what the server does: the external as webpack writes it for its kind, and then the verifier's own way of loading.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const SDK = '@zkpassport/sdk';
/** What Next answers for a package of serverExternalPackages that has an ESM build. */
const nextsOwn = async ({ request }: { request: string }) => (request === SDK ? `import ${request}` : undefined);

type Rule = string | Record<string, string> | typeof nextsOwn;
async function externalOf(request: string, isServer: boolean): Promise<string | undefined> {
  const config = createRequire(import.meta.url)(join(process.cwd(), 'next.config.js'));
  const rules = (config.webpack(
    { externals: [nextsOwn], resolve: { alias: {}, fallback: {} }, optimization: {}, module: { rules: [] }, plugins: [], output: {}, experiments: {} },
    { isServer, dev: true },
  ).externals ?? []) as Rule[];
  for (const rule of rules) {
    const said = typeof rule === 'function' ? await rule({ request }) : typeof rule === 'object' ? rule[request] : rule === request ? request : undefined;
    if (said) return said;
  }
  return undefined;
}

/** A clean process: the module first as the start does, and then as verify.ts does. */
function startThenVerify(kind: string): string {
  const first = kind === 'import' ? `await import('${SDK}').catch(() => {});` : `require('${SDK}');`;
  const code = `const require = (await import('node:module')).createRequire(process.cwd() + '/package.json');
    ${first}
    try { const z = new (require('${SDK}').ZKPassport)('ledgerchat.org'); z.createQuery().done(); console.log('ready'); } catch (e) { console.log(String(e.message).slice(0, 60)); }`;
  return execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop()!;
}

it('the verifier loads after the server has run every page', { timeout: 60_000 }, async () => {
  const external = await externalOf(SDK, true);
  expect(external).toMatch(new RegExp(`^(commonjs|import) ${SDK}$`));
  expect(startThenVerify(external!.split(' ')[0])).toBe('ready');
});

it('a browser still gets the SDK inside its own files', async () => {
  // Next has no externals for a browser: ours must not give it one.
  const config = createRequire(import.meta.url)(join(process.cwd(), 'next.config.js'));
  const out = config.webpack({ externals: [], resolve: { alias: {}, fallback: {} }, optimization: {}, module: { rules: [] }, plugins: [], output: {}, experiments: {} }, { isServer: false, dev: true });
  expect(JSON.stringify(out.externals ?? [])).not.toContain('zkpassport');
});
