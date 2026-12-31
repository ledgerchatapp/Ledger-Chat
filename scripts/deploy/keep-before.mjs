#!/usr/bin/env node
/**
 * The pieces of the app of the versions before stay in the new one, for whoever has the page open (31 Dec 2026).
 *
 * A page asks for most of its pieces when a button needs them, by a name that changes with each version. A deploy took the old names away,
 * and from then on every button that needed a new piece failed until the page was loaded again: «Yes, it is mine» came back for ever on an
 * iPhone, twelve minutes after a deploy. A server of one's own kept them already (selfhost/docker-compose.yml, "files"); this is the same
 * for ledgerchat.org, where each version is a new machine with nothing of the one before.
 *
 *   node scripts/deploy/keep-before.mjs [seconds]
 *
 * It asks the site that is serving for its list (scripts/repro/release.mjs) and brings what this build does not have, for KEEP_DAYS. Every
 * file is compared with its SHA-256. It runs twice: at the end of the build (Dockerfile), and when the server starts (start.sh), because
 * another version may have come out while this one was being built, and Next.js reads the folder only when it starts.
 *
 * It never stops a build nor a start: with no list, or with a site that does not answer, this version has only its own, as before.
 * KEEP_BEFORE=off leaves it out, for the day when a version has to disappear at once.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readRelease, RELEASE_PATH, sha256 } from '../repro/release.mjs';

/** What this version carries of the ones before: { at: [sha256, until] }. Beside the list of the release and not in it: it is not of this build. */
export const BEFORE_PATH = '/.well-known/ledgerchat-before.json';
export const KEEP_DAYS = 3;
const KEEP_MS = KEEP_DAYS * 86_400_000, MOST_BYTES = 150_000_000, MOST_FILES = 5_000, HANDS = 16;
/** Only what has its content in its name. A file of public/ that we took away stays away. */
const PIECE = /^\/_next\/static\/(?!.*\.map$)[^\s?#\\]+$/;
const good = (at, h, until) => PIECE.test(at) && !at.split('/').includes('..') && /^[0-9a-f]{64}$/.test(h) && Number.isFinite(until);

function readBefore(value) {
  const files = value && value.v === 1 && value.files && typeof value.files === 'object' ? value.files : {};
  return Object.fromEntries(Object.entries(files).filter(([at, x]) => Array.isArray(x) && good(at, x[0], x[1])));
}

export async function keepBefore({ site, root = '.', now = Date.now(), budgetMs = 90_000, ask = fetch }) {
  const signal = AbortSignal.timeout(budgetMs), out = join(root, 'public', BEFORE_PATH);
  const get = (at) => ask(new URL(encodeURI(at), site), { headers: { 'user-agent': 'ledgerchat-keep-before/1 (+https://ledgerchat.org)' }, signal });
  const list = async (at) => { const r = await get(at); if (!r.ok) throw new Error(`${at} answered ${r.status}`); return r.json(); };
  const place = (at) => join(root, '.next', 'static', at.slice('/_next/static/'.length));

  // The ones that this machine has already: at the start, what the build brought.
  let carried = {};
  try { carried = readBefore(JSON.parse(readFileSync(out, 'utf8'))); } catch { /* the first time */ }
  const live = readRelease(await list(RELEASE_PATH));
  const older = readBefore(await list(BEFORE_PATH).catch(() => null));

  const wanted = new Map();
  for (const [at, h] of Object.entries(live.files)) if (good(at, h, 0) && !existsSync(place(at))) wanted.set(at, [h, now + KEEP_MS]);
  for (const [at, [h, until]] of Object.entries(older).sort((a, b) => b[1][1] - a[1][1])) if (until > now && !wanted.has(at) && !existsSync(place(at))) wanted.set(at, [h, Math.min(until, now + KEEP_MS)]);

  // The newest first: if they do not all fit, the ones that are left out are those of whoever has not come back for longest.
  const queue = [...wanted].slice(0, MOST_FILES);
  let bytes = 0, lost = 0;
  await Promise.all(Array.from({ length: HANDS }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [at, [h, until]] = next;
      if (signal.aborted || bytes > MOST_BYTES) { lost++; continue; }
      try {
        const r = await get(at);
        const body = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
        if (!body || sha256(body) !== h) { lost++; continue; }
        // Whole or not at all: Next.js would give half a file as if it were good, and a browser keeps it for a year.
        const to = place(at), half = `${to}.part`;
        mkdirSync(dirname(to), { recursive: true }); writeFileSync(half, body); renameSync(half, to);
        bytes += body.length; carried[at] = [h, until];
      } catch { lost++; }
    }
  }));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(`${out}.part`, `${JSON.stringify({ v: 1, about: 'Pieces of the versions before, for whoever has the page open: scripts/deploy/keep-before.mjs', files: carried })}\n`);
  renameSync(`${out}.part`, out);
  return { kept: Object.keys(carried).length, bytes, lost };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // A server of somebody else has its own way, and is not to ask ledgerchat.org for anything.
  const site = process.env.LEDGER_TEST_COPY || 'https://ledgerchat.org', off = process.env.KEEP_BEFORE === 'off' || process.env.LEDGER_SELF_HOST || !existsSync('.next/BUILD_ID');
  if (off) console.log('[keep-before] left out.');
  else {
    const t = Date.now();
    try {
      const r = await keepBefore({ site, budgetMs: (Number(process.argv[2]) || 90) * 1_000 });
      console.log(`[keep-before] ${r.kept} pieces of the versions before, ${(r.bytes / 1e6).toFixed(1)} MB brought in ${((Date.now() - t) / 1000).toFixed(1)} s${r.lost ? `, ${r.lost} left out` : ''}.`);
    } catch (e) { console.log(`[keep-before] none: ${e?.message ?? e}`); }
  }
  // A connection that is left open does not hold the start.
  process.exit(0);
}
