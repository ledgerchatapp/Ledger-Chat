#!/usr/bin/env node
/**
 * Our own message engine for Ledger Chat Agent (packages/ledgerchat-agent), which is plain JavaScript for Node.js.
 *
 *   node scripts/wire/agent.mjs                writes src/wire/{core,runner}.js from lib/wire/{core,runner}.ts
 *   node scripts/wire/agent.mjs --check        only says if they are the same
 *   node scripts/wire/agent.mjs --engine DIR   puts the engine that the image of the app built (Dockerfile, wire-engine) where the package takes it from
 *
 * How a connection is kept is the same for a person's browser and for an agent, and it is written once. The two files are kept
 * in the repository because the package is also used and tested without this one (test/unit/wire/agent-files.test.ts holds
 * them together). The engine is not kept: 3 MB that anybody can build from the source.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const pkg = path.join(root, 'packages/ledgerchat-agent');
export const NAMES = ['core', 'runner'];

export async function script(name) {
  const { default: ts } = await import('typescript');
  const from = fs.readFileSync(path.join(root, `lib/wire/${name}.ts`), 'utf8').replace(/\r\n/g, '\n');
  const { outputText } = ts.transpileModule(from, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, newLine: ts.NewLineKind.LineFeed } });
  return `// Made from lib/wire/${name}.ts by scripts/wire/agent.mjs. Do not change it here.\n${outputText.replace(/from '\.\/(\w+)'/g, "from './$1.js'")}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const at = process.argv.indexOf('--engine');
  if (at > 0) {
    const to = path.join(pkg, 'engine');
    fs.rmSync(to, { recursive: true, force: true });
    fs.mkdirSync(to, { recursive: true });
    for (const f of ['wire_wasm.js', 'wire_wasm_bg.wasm']) fs.copyFileSync(path.join(path.resolve(process.argv[at + 1]), f), path.join(to, f));
    fs.copyFileSync(path.join(root, 'scripts/wire/engine-licenses.json'), path.join(to, 'licenses.json'));
    // The package says "type": "module" already, and this says it for a folder on its own.
    fs.writeFileSync(path.join(to, 'package.json'), '{ "type": "module" }\n');
    console.log(`the engine is in ${path.relative(root, to)}`);
  } else {
    let wrong = 0;
    for (const n of NAMES) {
      const file = path.join(pkg, `src/wire/${n}.js`), made = await script(n);
      if (process.argv.includes('--check')) wrong += !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== made ? 1 : 0;
      else fs.writeFileSync(file, made);
    }
    if (wrong) { console.error('node scripts/wire/agent.mjs has to be run again'); process.exit(1); }
  }
}
