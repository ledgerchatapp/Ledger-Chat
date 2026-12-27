// The real engine over the files of this computer, when this copy has it (node scripts/wire/agent.mjs --engine <folder>).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasEngine, openEngine } from '../src/wire/engine.js';
import { accountOf } from '../src/wire/transport.js';

const ADDRESS = `0x${'ab'.repeat(20)}`;
const key = new Uint8Array(32).fill(7);

test('the real engine keeps its device on this disk, closed with its key, and through a bad end', { skip: !hasEngine() }, async () => {
  const folder = join(mkdtempSync(join(tmpdir(), 'engine-')), 'wire');
  const o = { folder, name: `${accountOf(ADDRESS)}.db`, key, address: ADDRESS };
  const first = await openEngine(o);
  const me = first.core.call('me', {});
  assert.equal(me.account, accountOf(ADDRESS));
  assert.match(me.device, /^[0-9a-f]{64}$/);
  const { text } = first.core.call('goodbyeText', { device: me.device });
  assert.match(text, /\S/);
  first.close();

  // Another process opens it, and is killed with it open.
  const code = `const { openEngine } = await import(${JSON.stringify(new URL('../src/wire/engine.js', import.meta.url).href)});
    const e = await openEngine({ ...${JSON.stringify({ ...o, key: null })}, key: new Uint8Array(32).fill(7) });
    process.stdout.write(e.core.call('me', {}).device, () => process.kill(process.pid, 'SIGKILL')); await new Promise(() => {});`;
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }).stdout, me.device);

  const again = await openEngine(o);
  assert.equal(again.core.call('me', {}).device, me.device);
  again.close();
  await assert.rejects(openEngine({ ...o, key: new Uint8Array(32).fill(8) }), /does not open with this key/);

  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name)));
  assert.ok(files.length > 1);
  assert.ok(!files.some((b) => b.includes('SQLite format 3') || b.includes('CREATE TABLE')), 'nothing readable');
});
