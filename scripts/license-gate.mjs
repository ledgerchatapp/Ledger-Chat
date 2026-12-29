#!/usr/bin/env node
/**
 * The licence gate: no package gets into package-lock.json with a licence that nobody has read.
 *
 * Ledger Chat is published under MIT OR Apache-2.0. A package passes when its licence is on ALLOWED. Any other one,
 * and any package that declares none, needs a line in DECISIONS that says what was read, where it runs and why it can
 * stay. GPL, AGPL, SSPL and BUSL never pass, not even with a line. A line that no longer matches anything fails too,
 * so the list is always the real one.
 *
 *   node scripts/license-gate.mjs            checks package-lock.json (CI, job "TypeScript & Lint")
 *   node scripts/license-gate.mjs --list     also prints every decision and the packages it covers
 *
 * The engine has its own gate, for Rust: .github/workflows/wire-engine.yml. What each package declares is shown in the
 * app, in Settings › About (scripts/oss-licenses.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nameFromKey } from './oss-licenses.mjs';

export const ALLOWED = new Set([
  'MIT', 'MIT-0', 'MIT/X11', 'X11', 'ISC', '0BSD', 'BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'Apache-2.0 WITH LLVM-exception',
  'BlueOak-1.0.0', 'Zlib', 'Unlicense', 'CC0-1.0', 'WTFPL', 'Python-2.0', 'PSF',
  'CC-BY-4.0', // data of caniuse-lite: which browser supports what
  'MPL-2.0', // asks for the changes to its own files; no package here is changed
]);

/** These would ask us to publish under their terms, or forbid the use we make: no line can let them in. */
export const NEVER = /(^|[^L])A?GPL|SSPL|BUSL|Commons-Clause|Elastic-2/i;

/**
 * `name` is exact, or a whole scope that ends in `/*`. `licence` is what the lock says, or null when it says nothing.
 * `read`: what was found and where. `use`: where it runs and why it can stay.
 */
export const DECISIONS = [
  { name: '@aztec-labs/*', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'In the browser, on the money screens. Nothing of theirs is changed.' },
  { name: '@aztec-foundation/bb-avm-sim', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'Comes with @aztec-labs. Nothing of theirs is changed.' },
  { name: '@aztec-foundation/cdb', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'Comes with @aztec-labs. Nothing of theirs is changed.' },
  { name: '@aztec-foundation/ipc-runtime', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'Comes with @aztec-labs. Nothing of theirs is changed.' },
  { name: '@aztec-foundation/l1-artifacts', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'Comes with @aztec-labs. Nothing of theirs is changed.' },
  { name: '@aztec-foundation/wsdb', licence: null, read: 'Declares nothing on npm. Its repository, AztecProtocol/aztec-packages, is Apache-2.0, and so say the headers of the contracts that @aztec-foundation/l1-artifacts carries (SPDX).',
    use: 'Comes with @aztec-labs. Nothing of theirs is changed.' },
  { name: '@reown/*', licence: 'SEE LICENSE IN LICENSE.md', read: 'Reown community licence, 25 August 2025, in the LICENSE.md of the package: free for an app until 500 monthly users or 2,500,000 calls a month, and then a paid licence. It has to connect to the network of Reown.',
    use: 'In the browser, to connect an Ethereum wallet. Before 500 monthly users: buy the licence, or keep only `injected`.' },
  { name: '@walletconnect/*', licence: 'SEE LICENSE IN LICENSE.md', read: 'WalletConnect community licence, 20 August 2025, in the LICENSE.md of the package: free for an app until 500 monthly users or 2,500,000 calls a month, and then a paid licence. It has to connect to the network of Reown.',
    use: 'Under Reown, for the wallets of a phone. The same limit and the same way out.' },
  { name: '@metamask/eth-json-rpc-provider', licence: null, read: 'ISC in its later versions and in its repository, MetaMask/core. This version forgot the field.',
    use: 'Under an old wallet of Coinbase that @wagmi/connectors brings.' },
  { name: '@metamask/sdk', licence: null, read: 'The licence of ConsenSys, in the LICENSE of the package: only non-commercial use, or under 10,000 monthly users.',
    use: 'Installed by @wagmi/connectors and never sent to anyone: next.config.js replaces it with an empty module.' },
  { name: '@metamask/sdk-communication-layer', licence: null, read: 'The licence of ConsenSys, in the LICENSE of the package: only non-commercial use, or under 10,000 monthly users.',
    use: 'Installed by @wagmi/connectors and never sent to anyone: next.config.js replaces it with an empty module.' },
  { name: '@metamask/sdk-install-modal-web', licence: null, read: 'The licence of ConsenSys, in the LICENSE of the package: only non-commercial use, or under 10,000 monthly users.',
    use: 'Installed by @wagmi/connectors and never sent to anyone: next.config.js replaces it with an empty module.' },
  { name: '@img/sharp-libvips-darwin-arm64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-darwin-x64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-arm', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-arm64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-ppc64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-riscv64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-s390x', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linux-x64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linuxmusl-arm64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-libvips-linuxmusl-x64', licence: 'LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-win32-arm64', licence: 'Apache-2.0 AND LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-win32-ia32', licence: 'Apache-2.0 AND LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-win32-x64', licence: 'Apache-2.0 AND LGPL-3.0-or-later', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: '@img/sharp-wasm32', licence: 'Apache-2.0 AND LGPL-3.0-or-later AND MIT', read: 'libvips, a separate library that sharp loads. It can be changed for another one, which is what the LGPL asks.',
    use: 'On the server and in scripts, to resize pictures. Never sent to a browser.' },
  { name: 'rpc-websockets', licence: 'LGPL-3.0-only', read: 'LGPL-3.0, unchanged.',
    use: 'On the server, under alchemy-sdk (app/api/ledger/alerts/check). Never sent to a browser.' },
  { name: 'web3-utils', licence: 'LGPL-3.0', read: 'LGPL-3.0, unchanged.',
    use: 'Only to measure the tests of the Solidity contracts (solidity-coverage).' },
  { name: '@zkpassport/utils', licence: null, read: 'Apache-2.0 in its later versions, and the LICENSE of @zkpassport/sdk, from the same repository.',
    use: 'In the browser and on the server, for the passport proof.' },
  { name: 'Base64', licence: null, read: 'WTFPL, in the LICENSE of the package. It uses the old field `licenses`.',
    use: 'In the browser, under http-browserify.' },
  { name: 'eyes', licence: null, read: 'MIT, in the LICENSE of the package. It uses the old field `licenses`.',
    use: 'On the server, under alchemy-sdk.' },
  { name: 'text-encoding-utf-8', licence: null, read: 'Public domain (Unlicense), in the LICENSE.md of the package.',
    use: 'On the server, under alchemy-sdk.' },
  { name: 'webgl-constants', licence: null, read: 'MIT, in the LICENSE of the package.',
    use: 'In the browser, under @react-three/drei.' },
  { name: 'xmlhttprequest-ssl', licence: null, read: 'MIT, in the LICENSE of the package. It uses the old field `licenses`.',
    use: 'Under the SDK of MetaMask, which is never sent.' },
  { name: 'memorystream', licence: null, read: 'MIT, in the LICENSE of the package. It uses the old field `licenses`.',
    use: 'Tools of the Solidity contracts (hardhat).' },
  { name: 'death', licence: null, read: 'MIT, in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
  { name: 'difflib', licence: null, read: 'the licence of Python (PSF), in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
  { name: 'rechoir', licence: null, read: 'MIT, in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
  { name: 'estraverse', licence: null, read: 'BSD-2-Clause, in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
  { name: 'prelude-ls', licence: null, read: 'MIT, in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
  { name: 'source-map', licence: null, read: 'BSD-3-Clause, in the old field `licenses` of the package.',
    use: 'Tools of the Solidity contracts (solidity-coverage).' },
];

/** The verdict on an SPDX expression: OR needs one side, AND needs both. */
export function allowed(expr) {
  const e = String(expr).trim().replace(/^\((.*)\)$/, (m, x) => (balanced(x) ? x : m)).trim();
  for (const [op, all] of [[' OR ', false], [' AND ', true]]) {
    const parts = split(e, op);
    if (parts.length > 1) return all ? parts.every(allowed) : parts.some(allowed);
  }
  return ALLOWED.has(e);
}

function balanced(s) {
  let n = 0;
  for (const c of s) { if (c === '(') n++; else if (c === ')' && --n < 0) return false; }
  return n === 0;
}

function split(s, op) {
  const out = [];
  let n = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') n++; else if (s[i] === ')') n--;
    else if (n === 0 && s.startsWith(op, i)) { out.push(s.slice(from, i)); from = i + op.length; i = from - 1; }
  }
  return [...out, s.slice(from)];
}

const covers = (d, name, licence) => (d.name.endsWith('/*') ? name.startsWith(d.name.slice(0, -1)) : d.name === name) && d.licence === licence;

/** { problems, covered }: what is wrong, one sentence each, and the packages under each decision. */
export function check(lock, decisions = DECISIONS) {
  const problems = [], covered = new Map(decisions.map((d) => [d, new Set()]));
  for (const [key, v] of Object.entries(lock?.packages ?? {})) {
    if (!key || !v || v.link === true || !key.includes('node_modules/')) continue;
    const name = v.name || nameFromKey(key), licence = typeof v.license === 'string' && v.license.trim() ? v.license.trim() : null;
    if (licence && allowed(licence)) continue;
    if (licence && NEVER.test(licence)) { problems.push(`${name}@${v.version}: ${licence} can never be in this project`); continue; }
    const d = decisions.find((x) => covers(x, name, licence));
    if (d) covered.get(d).add(`${name}@${v.version}`);
    else problems.push(`${name}@${v.version}: ${licence ?? 'declares no licence'}, and scripts/license-gate.mjs has no decision about it`);
  }
  for (const [d, names] of covered) if (!names.size) problems.push(`the decision about ${d.name} (${d.licence ?? 'no licence'}) covers nothing now: take it out`);
  return { problems: [...new Set(problems)], covered };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
  const { problems, covered } = check(lock);
  if (process.argv.includes('--list')) for (const [d, names] of covered) console.log(`${d.name} · ${d.licence ?? 'no licence'}\n  ${d.read}\n  ${d.use}\n  ${[...names].join(', ')}\n`);
  if (problems.length) { console.error(`license-gate: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`); process.exit(1); }
  console.log(`license-gate: ${Object.keys(lock.packages).length} packages, ${DECISIONS.length} written decisions, nothing else to read`);
}
