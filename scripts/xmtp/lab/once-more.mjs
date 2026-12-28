#!/usr/bin/env node
/**
 * scripts/xmtp/lab/once-more.mjs <script> [its arguments]: runs a bench of the lab, and once more if what failed was the browser
 * itself (28 Dec 2026). WebKit on a borrowed Mac goes down now and then, in any place, and Playwright says always the same words.
 * That says nothing about our code, and it is said here that it happened. Anything else that fails, fails.
 */
import { spawn } from 'node:child_process';

const DOWN = /Target page, context or browser has been closed|Target crashed|browserType\.launch\w*: /;
const run = () => new Promise((done) => {
  const child = spawn(process.execPath, process.argv.slice(2), { stdio: ['inherit', 'pipe', 'pipe'] });
  let said = '';
  for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) from.on('data', (d) => { said = (said + d).slice(-200_000); to.write(d); });
  child.on('close', (code) => done({ code: code ?? 1, down: DOWN.test(said) }));
});
let { code, down } = await run();
if (code !== 0 && down) {
  console.log('\nThe browser itself went down. Once more, from the beginning.\n');
  ({ code } = await run());
}
process.exit(code);
