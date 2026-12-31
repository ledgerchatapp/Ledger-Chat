#!/usr/bin/env node
/**
 * The copies of a server, every quarter of an hour and not each night, in the space of one (restic: pieces cut where the content says, so that
 * what did not change is not kept again, and all of it sealed before it leaves; FastCDC, USENIX ATC 2016, is the idea). Run inside the
 * container of selfhost/one: `ledgerchat backup | copies | restore`.
 *
 *   VAULT=/data/vault                     where they are. By itself, on the same disk: it is good against a mistake, not against a lost disk
 *   VAULT=s3:https://…/bucket/folder      and AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY. On fly.io, `fly storage create` leaves all of it said
 *   VAULT_KEY                             what opens them. Without one it is made, and it is in state/.env: keep it somewhere else
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { read } from './setup.mjs';

const DATA = process.env.DATA ?? '/data', STATE = path.join(DATA, 'state/.env');
export const WAITING = path.join(DATA, 'restoring');
/** What this container was told when it started. An order from outside (docker exec, fly ssh) may come without it, and a copy would stay on this disk. */
const TOLD = process.env.VAULT_TOLD ?? '/run/ledgerchat.json', SAID = ['VAULT', 'VAULT_KEY', 'BUCKET_NAME', 'AWS_ENDPOINT_URL_S3', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_DEFAULT_REGION'];
export function remember(env = process.env) { fs.writeFileSync(TOLD, JSON.stringify(Object.fromEntries(SAID.filter((k) => env[k]).map((k) => [k, env[k]]))), { mode: 0o600 }); }
export function vault(from = process.env, v = read(STATE)) {
  const env = { ...(fs.existsSync(TOLD) ? JSON.parse(fs.readFileSync(TOLD, 'utf8')) : {}), ...from };
  const at = env.VAULT || (env.BUCKET_NAME && env.AWS_ENDPOINT_URL_S3 ? `s3:${env.AWS_ENDPOINT_URL_S3}/${env.BUCKET_NAME}/ledger-chat` : path.join(DATA, 'vault'));
  const key = env.VAULT_KEY || v.VAULT_KEY;
  if (!key) throw new Error('VAULT_KEY is missing: it is what opens the copies');
  const pass = { PATH: env.PATH, HOME: '/tmp', RESTIC_REPOSITORY: at, RESTIC_PASSWORD: key, RESTIC_CACHE_DIR: path.join(DATA, 'vault-cache'), RESTIC_PROGRESS_FPS: '0' };
  for (const k of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'AWS_DEFAULT_REGION']) if (env[k]) pass[k] = env[k];
  const run = (args, o = {}) => spawnSync('restic', args, { env: pass, encoding: 'utf8', maxBuffer: 1 << 28, ...o });
  return { at, away: !at.startsWith(`${DATA}/`), run, must(args, o) { const r = run(args, o); if (r.status !== 0) throw new Error(`the copies (${at.replace(/\?.*/, '')}): ${(r.stderr || r.error?.message || '').trim().split('\n')[0].slice(0, 300)}`); return r.stdout; } };
}
const bin = () => { const pg = fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0]; return `/usr/lib/postgresql/${pg}/bin`; };

/** Each database in one instant, while people write. Not pressed: pressed, a small change would change it all, and it would be kept again whole. */
export function save(o = {}) {
  const r = vault(), dumps = path.join(DATA, 'dumps'), t = Date.now();
  if (r.run(['cat', 'config']).status !== 0) r.must(['init']);
  fs.rmSync(dumps, { recursive: true, force: true }); fs.mkdirSync(dumps, { mode: 0o700 });
  try {
    for (const db of ['app', 'wire']) execFileSync(`${bin()}/pg_dump`, ['-h', '/tmp', '-U', 'postgres', '-Fc', '-Z0', '--no-owner', '--no-acl', '-f', path.join(dumps, `${db}.dump`), db]);
    const what = ['dumps', 'files', 'relay', 'state', 'door/caddy'].filter((d) => fs.existsSync(path.join(DATA, d)));
    const said = JSON.parse(r.must(['backup', '--json', '--host', 'ledger-chat', ...what], { cwd: DATA }).trim().split('\n').at(-1));
    // Every one of today, one an hour for two days, one a day for two weeks and one a week for two months.
    r.must(['forget', '--host', 'ledger-chat', '--group-by', 'host', '--keep-within', '1d', '--keep-within-hourly', '2d', '--keep-within-daily', '14d', '--keep-within-weekly', '60d', ...(o.tidy ? ['--prune'] : [])]);
    return { id: said.snapshot_id, all: said.total_bytes_processed, added: said.data_added_packed ?? said.data_added, seconds: (Date.now() - t) / 1000, away: r.away };
  } finally { fs.rmSync(dumps, { recursive: true, force: true }); }
}
export const list = () => JSON.parse(vault().must(['snapshots', '--json', '--host', 'ledger-chat'])).map((s) => ({ id: s.short_id, time: s.time }));
/** Brings one, and leaves it where run.mjs looks when it starts: it is put in its place then, with nobody inside. */
export function bring(which = 'latest') {
  const r = vault(), there = `${WAITING}.part`; fs.rmSync(there, { recursive: true, force: true });
  r.must(['restore', which, '--host', 'ledger-chat', '--target', there]);
  if (!fs.existsSync(path.join(there, 'dumps/app.dump')) || !fs.existsSync(path.join(there, 'state/.env'))) throw new Error('that copy is not whole');
  fs.rmSync(WAITING, { recursive: true, force: true }); fs.renameSync(there, WAITING);
}
/** Puts back what is waiting: the databases, once PostgreSQL is there and before anything else is. */
export function putBack(v, psql) {
  const pg = (args, o) => execFileSync(args[0], ['-h', '/tmp', '-U', 'postgres', ...args.slice(1)], { stdio: ['ignore', 'ignore', 'inherit'], ...o });
  for (const [db, pass] of [['app', v.APP_DB_PASSWORD], ['wire', v.WIRE_DB_PASSWORD]]) {
    for (const q of [`ALTER ROLE ${db} PASSWORD '${pass}'`, `DROP DATABASE IF EXISTS ${db} WITH (FORCE)`, `CREATE DATABASE ${db} OWNER ${db}`, `REVOKE ALL ON DATABASE ${db} FROM PUBLIC`]) pg([psql, '-v', 'ON_ERROR_STOP=1', '-Xqc', q]);
    pg([`${bin()}/pg_restore`, '--exit-on-error', '--single-transaction', '--no-owner', '--no-acl', `--role=${db}`, '-d', db, path.join(WAITING, 'dumps', `${db}.dump`)]);
  }
  pg([psql, '-v', 'ON_ERROR_STOP=1', '-Xq', '-d', 'wire', '-f', path.join(path.dirname(fileURLToPath(import.meta.url)), '../infra/wire/after-restore.sql')]);
}

const MB = (n) => `${(n / 1e6).toFixed(1)} MB`;
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [what, which] = process.argv.slice(2);
    if (what === 'backup') { const s = save({ tidy: true }); console.log(`${s.id.slice(0, 8)}: ${MB(s.all)} in ${s.seconds.toFixed(1)} s, and ${MB(s.added)} of them new${s.away ? '' : '. It is on this same disk: see VAULT'}`); }
    else if (what === 'copies') { for (const s of list()) console.log(`${s.id}  ${s.time.slice(0, 16).replace('T', ' ')}`); vault().must(['check', '--read-data-subset=5%']); console.log('They open, and what was read of them is whole'); }
    else if (what === 'restore') { bring(which); console.log('Brought. Everything starts again with it'); process.kill(1, 'SIGHUP'); }
    else throw new Error('backup, copies or restore');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
