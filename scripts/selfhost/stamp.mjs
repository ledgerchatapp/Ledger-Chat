#!/usr/bin/env node
/**
 * Writes the address of a server into an app that was built for none (selfhost/stamp.Dockerfile, run by `./ledgerchat install`).
 *
 * A browser downloads the address inside the app, so each server had to build its own: 8 GB of memory and up to 40 minutes. It is built once
 * now, for an address that cannot exist (.invalid is kept for that, RFC 2606), and here that name becomes the one of the server.
 *
 *   node scripts/selfhost/stamp.mjs <chat.example.org> <public key of the alerts> <folder or file> …
 *
 * Whole or not at all: it fails if anything of the made-up address is left, or if there was nothing to change. What was compressed
 * beforehand (pack.mjs) and has changed is compressed again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const NOWHERE = 'this-server.invalid';
/** 65 bytes in base64url, as every key of the alerts, so that nothing that measures it complains while the app is built. */
export const NO_KEY = `B${'ThisServerHasNoKeyYet'.repeat(5)}`.slice(0, 87);
/** The app is built with this, and nothing else about it says whose it is. Dockerfile, stage "selfhost". */
export const BUILD = {
  LEDGER_SELF_HOST: `https://${NOWHERE}`, NEXT_PUBLIC_WIRE: 'on', NEXT_PUBLIC_WIRE_URL: `wss://${NOWHERE}/wire`, NEXT_PUBLIC_LEDGER_RELAY: '1',
  NEXT_PUBLIC_LEDGER_RELAYS: `https://${NOWHERE}`, NEXT_PUBLIC_LEDGER_RELAY_PIN: '1', NEXT_PUBLIC_WAKE_RELAY: `https://${NOWHERE}`,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: NO_KEY, NEXT_PUBLIC_HUMAN_GATE: '1',
};

const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
export const press = {
  '.br': (b) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length, [zlib.constants.BROTLI_PARAM_LGWIN]: 22 } }),
  '.gz': (b) => zlib.gzipSync(b, { level: 9 }),
};
export function* filesOf(dir) {
  if (fs.statSync(dir).isFile()) { yield dir; return; }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* filesOf(p); else if (e.isFile()) yield p;
  }
}

export function stamp(host, key, ...places) {
  if (!HOST.test(host) || host === NOWHERE) throw new Error(`that is not the name of a server: ${host}`);
  if (!/^[\w-]{87}$/.test(key)) throw new Error('that is not a public key of the alerts');
  const from = Buffer.from(NOWHERE), fromKey = Buffer.from(NO_KEY); let changed = 0;
  const all = places.flatMap((d) => [...filesOf(d)]);
  for (const f of all) {
    if (/\.(?:br|gz|png|webp|jpg|woff2|mp4|node|so[\d.]*)$/.test(f)) continue;
    const b = fs.readFileSync(f);
    if (!b.includes(from) && !b.includes(fromKey)) continue;
    // In the pages that are drawn beforehand, a long text says how long it is, and with another name that would be false. There are none:
    // if one appears, better to stop here than to serve a page that does not open.
    if (/\.(?:rsc|body|meta)$/.test(f) && /:T[0-9a-f]+,/.test(b.toString('latin1'))) throw new Error(`the address is inside a page that was drawn beforehand: ${f}`);
    const now = Buffer.from(b.toString('utf8').replaceAll(NOWHERE, host).replaceAll(NO_KEY, key));
    fs.writeFileSync(f, now); changed++;
    for (const [end, make] of Object.entries(press)) if (fs.existsSync(f + end)) fs.writeFileSync(f + end, make(now));
  }
  if (!changed) throw new Error('this app already belongs to a server, or it was not built for this');
  for (const f of all) if (!/\.(?:br|gz)$/.test(f)) { const b = fs.readFileSync(f); if (b.includes(from) || b.includes(fromKey)) throw new Error(`something of the made-up address is left: ${f}`); }
  return changed;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const [host, key, ...places] = process.argv.slice(2); console.log(`${stamp(host, key, ...places)} files are of ${host}`); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
