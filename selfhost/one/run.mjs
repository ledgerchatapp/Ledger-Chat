#!/usr/bin/env node
/**
 * The whole of Ledger Chat in one container, with one folder to keep (/data): for a machine that runs one thing, as those of fly.io
 * (selfhost/fly), a Raspberry Pi or a home server with its own panel. What each program is told is what docker-compose.yml says, read from it:
 * there is one place to change. With the parts apart (../ledgerchat) a new version comes in with nobody noticing; here it takes some seconds.
 *
 *   DOMAIN=chat.example.org   its name. On fly.io, without one, the one that fly.io gives
 *   MODE=public|lan|behind    who has the certificate (setup.mjs). On fly.io, behind
 *   OPERATOR, CONTACT, ACCESS=invite|open, CALLS=no, KEEP_DAYS, TELL, VAULT …   as in ./ledgerchat install
 *
 * It starts everything in order, raises what falls or hangs, and stops in order. If something falls again and again it ends, so that the
 * machine starts it anew and says so. Orders, from outside: docker exec <name> ledgerchat help
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deltas } from '../../scripts/selfhost/deltas.mjs';
import { stamp } from '../../scripts/selfhost/stamp.mjs';
import { read, write } from '../setup.mjs';
import { WAITING, bring, putBack, remember } from '../vault.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DATA = process.env.DATA ?? '/data', APP = process.env.APP_DIR ?? '/app', SRV = '/srv/now';
export const STATE = path.join(DATA, 'state/.env');
/** Where each one listens. Only the door is for outside; the relay of the calls has its own port, 3478. */
const AT = { app: '127.0.0.1:8081', wire: '127.0.0.1:8083', relay: '127.0.0.1:8082', sfu: '127.0.0.1:8084' };

/** A line of docker-compose.yml with its values in place. One can be inside another, `${A:-${B}}`; what a value says is not read again. */
function filled(text, values) {
  const at = text.indexOf('${'); if (at < 0) return text;
  let end = at + 2;
  for (let deep = 1; deep; end++) {
    if (end >= text.length) throw new Error(`a «{» without its end in ${text}`);
    if (text.startsWith('${', end)) { deep++; end++; } else if (text[end] === '}') deep--;
  }
  const [, name, how, other = ''] = /^(\w+)(?::([-?])([^]*))?$/.exec(text.slice(at + 2, end - 1)) ?? []; if (!name) throw new Error(`not understood: ${text}`);
  const v = values[name] || ''; if (!v && how === '?') throw new Error(`${name}: ${other}`);
  return text.slice(0, at) + (v || (how === '-' ? filled(other, values) : '')) + filled(text.slice(end), values);
}
/** What docker-compose.yml tells a part, with the values of this server in it. */
export function told(part, values, compose = fs.readFileSync(path.join(HERE, '../docker-compose.yml'), 'utf8')) {
  const block = new RegExp(`^  ${part}:\n([\\s\\S]*?)(?=^  \\w[\\w-]*:\n|^\\w)`, 'm').exec(compose)?.[1] ?? '', out = {};
  const lines = /^ {4}environment:\n((?: {6}.*\n)+)/m.exec(block)?.[1] ?? '';
  for (const [, k, raw] of lines.matchAll(/^ {6}([A-Z][A-Z0-9_]*): (.*)$/gm)) {
    try { out[k] = filled(raw.replace(/^"(.*)"$/, '$1'), values); } catch (e) { throw new Error(`${k}: ${e.message}`); }
  }
  return out;
}
/** The settings of the door (../door/Caddyfile), with one of each part and all of them here. */
export const door = (text) => text.replace(/\(part\) \{[\s\S]*?\n\}\n/, '(part) {\n\tto {args[0]}\n\tlb_try_duration 30s\n\tlb_try_interval 100ms\n\theader_up X-Forwarded-For {client_ip}\n}\n')
  // Over UDP only if somebody opened that port, and here nobody can know: a browser that is told of it and does not get there fails.
  .replace('\tservers {\n', '\tservers {\n\t\tprotocols h1 h2\n')
  .replace(/import part (\w+)/g, (_, p) => `import part ${AT[p]}`);

const say = (what) => console.log(`[ledgerchat] ${what}`);
const ask = (at, p) => new Promise((ok) => { const r = http.get(`http://${at}${p}`, { timeout: 10_000 }, (res) => { let s = ''; res.on('data', (d) => { s += d; }).on('end', () => ok(res.statusCode === 200 ? s : '')); }); r.on('timeout', () => r.destroy()); r.on('error', () => ok('')); });
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const who = (name) => { const [, , uid, gid, , home] = fs.readFileSync('/etc/passwd', 'utf8').split('\n').find((l) => l.startsWith(`${name}:`))?.split(':') ?? []; return uid ? { uid: Number(uid), gid: Number(gid), home } : {}; };
const own = (dir, name, mode = 0o700) => { fs.mkdirSync(dir, { recursive: true, mode }); const { uid, gid } = who(name); if (uid !== undefined && fs.statSync(dir).uid !== uid) execFileSync('chown', ['-R', `${uid}:${gid}`, dir]); return dir; };

/** The programs, in the order in which they start. They stop in the other one. */
function parts(v) {
  const pg = fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0], bin = `/usr/lib/postgresql/${pg}/bin`, db = path.join(DATA, `postgres-${pg}`);
  const base = { PATH: `/usr/local/bin:/usr/bin:/bin:${bin}`, LANG: 'C.UTF-8', NODE_ENV: 'production' };
  const app = { ...base, ...told('app', v), PORT: AT.app.split(':')[1], HOSTNAME: '0.0.0.0', HOME: '/home/nextjs', NEXT_TELEMETRY_DISABLED: '1', SERVE_CHILD: `${APP}/server.js`, SHUTDOWN_GRACE_MS: '1500' }, calls = v.CALLS === 'yes' && fs.existsSync('/usr/bin/turnserver');
  // With one address for all, the relay of the calls and the server of the group ones are on the same machine: that one, and no other, may be reached.
  app.CALL_SFU_URL = calls ? `http://${AT.sfu}` : '';
  const turn = ['-c', '/etc/coturn/turnserver.conf', `--static-auth-secret=${v.TURN_SECRET}`, `--realm=${v.HOST}`, '--no-tcp-relay', '--pidfile=/tmp/turn.pid', ...lan().flatMap((ip) => [`--relay-ip=${ip}`, `--allowed-peer-ip=${ip}`])];
  return [
    { name: 'postgres', run: [`${bin}/postgres`, '-D', db, '-c', 'listen_addresses=127.0.0.1', '-c', `shared_buffers=${v.PG_SHARED}MB`, '-c', `effective_cache_size=${v.PG_CACHE}MB`, '-c', 'random_page_cost=1.1', '-c', 'wal_compression=on', '-c', 'jit=off', '-c', 'unix_socket_directories=/tmp'], env: base, as: 'postgres', stop: 'SIGINT', patience: 25_000,
      before: () => {
        own(db, 'postgres');
        if (fs.existsSync(path.join(db, 'PG_VERSION'))) return;
        const older = fs.readdirSync(DATA).find((d) => /^postgres-\d+$/.test(d) && fs.existsSync(path.join(DATA, d, 'PG_VERSION')));
        if (older) throw new Error(`the data are of ${older}, and this image brings PostgreSQL ${pg}: put a copy back in an empty /data (ledgerchat restore)`);
        execFileSync(`${bin}/initdb`, ['-D', db, '-U', 'postgres', '--auth-host=scram-sha-256', '--auth-local=trust', '--data-checksums', '-E', 'UTF8', '--locale=C.UTF-8'], { stdio: 'ignore', cwd: '/', ...who('postgres') });
      },
      ready: async () => { try { execFileSync(`${bin}/pg_isready`, ['-q', '-h', '/tmp', '-U', 'postgres']); return true; } catch { return false; } },
      after: () => {
        const has = execFileSync(`${bin}/psql`, ['-h', '/tmp', '-U', 'postgres', '-XAtc', "SELECT count(*) FROM pg_database WHERE datname IN ('app', 'wire')"]).toString().trim();
        if (has === '0') execFileSync('sh', [path.join(HERE, '../databases.sh')], { env: { ...base, PGHOST: '/tmp', APP_DB_PASSWORD: v.APP_DB_PASSWORD, WIRE_DB_PASSWORD: v.WIRE_DB_PASSWORD }, stdio: ['ignore', 'ignore', 'inherit'] });
      } },
    { name: 'redis', run: ['redis-server', '--bind', '127.0.0.1', '--dir', own(path.join(DATA, 'redis'), 'redis'), '--appendonly', 'yes', '--save', '', '--requirepass', v.REDIS_PASSWORD, '--logfile', '', '--loglevel', 'warning'], env: base, as: 'redis', ready: () => answer(6379, 'PING\r\n') },
    { name: 'wire', run: ['/usr/local/bin/wire-server'], env: { ...base, ...told('wire', v), WIRE_LISTEN: AT.wire, WIRE_INSIDE: '127.0.0.1:9464' }, as: 'nobody', ready: () => answer(9464, GET('/')) },
    { name: 'relay', run: ['node', '/relay/src/server.mjs'], env: { ...base, ...told('relay', v), PORT: AT.relay.split(':')[1], RELAY_PUSH_DIR: own(path.join(DATA, 'relay'), 'nextjs'), RELAY_BLOB_DIR: '' }, as: 'nextjs', ready: async () => (await ask(AT.relay, '/health')).includes('"ok":true') },
    { name: 'app', run: ['sh', `${APP}/start.sh`], cwd: APP, env: app, as: 'nextjs', patience: 15_000, before: () => { const at = own(path.join(DATA, 'files'), 'nextjs'), there = path.join(APP, '.data'); if (!fs.lstatSync(there, { throwIfNoEntry: false })?.isSymbolicLink()) { fs.rmSync(there, { recursive: true, force: true }); fs.symlinkSync(at, there); } }, ready: async () => (await ask(AT.app, '/api/health')).includes('"ok":true') },
    ...(calls ? [{ name: 'sfu', run: ['node', '/relay/sfu/src/server.mjs'], env: { ...base, ...told('sfu', v), SFU_LISTEN: AT.sfu, SFU_MEDIA_IP: lan()[0] ?? '127.0.0.1' }, as: 'sfu', ready: async () => (await ask(AT.sfu, '/health')).includes('"ok":true') }, { name: 'turn', run: ['turnserver', ...turn], env: base, as: 'nobody', ready: () => answer(3478, WHO) }] : []),
    { name: 'door', run: ['caddy', 'run', '--config', '/etc/caddy/one.Caddyfile', '--adapter', 'caddyfile'], env: { ...base, SITE: v.DOOR_SITE, TLS: v.DOOR_TLS, TRUSTED: v.DOOR_TRUSTED, CLIENT_IP_HEADER: process.env.FLY_APP_NAME ? 'Fly-Client-IP' : 'X-Forwarded-For', EMAIL: v.DOOR_EMAIL, XDG_DATA_HOME: path.join(DATA, 'door'), XDG_CONFIG_HOME: '/tmp/door' }, ready: () => answer(80, GET('/_next/static/none')) },
  ];
}
/** The addresses of this machine that are not the one of itself. The calls go from one to another of its own ports. */
const lan = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address).slice(0, 1);
/** Says something to a part and waits for a word, any. A part that hangs still takes who comes in: that is done by the system, and not by it. */
const answer = (port, what) => new Promise((ok) => {
  const c = net.connect(port, '127.0.0.1'), end = (v) => { c.destroy(); ok(v); };
  c.setTimeout(8_000, () => end(false)); c.on('connect', () => c.write(what)).on('data', () => end(true)).on('error', () => end(false)).on('close', () => end(false));
});
const GET = (p) => `GET ${p} HTTP/1.1\r\nHost: ledgerchat\r\nConnection: close\r\n\r\n`;
/** The smallest question to a relay of calls: who am I to you (STUN, RFC 8489)? */
const WHO = Buffer.from('000100002112a442'.padEnd(40, '7'), 'hex');

/**
 * After a fall: how many of them were of this part, and whether there is no more to be done here. Either one part falls again and again, or so
 * many do that it is the machine. The falls of the others do not count against one: the more parts there are, the sooner they would end it all.
 */
export function afterFall(falls, name, at, parts) {
  falls.push({ at, name }); while (falls[0].at < at - 300_000) falls.shift();
  const again = falls.filter((f) => f.name === name).length;
  return { again, enough: again >= 12 || falls.length >= 3 * Math.max(parts, 4) };
}
const running = new Map(); let ending = false; const falls = [];
function begin(p) {
  p.before?.();
  const user = p.as ? who(p.as) : {}, child = spawn(p.run[0], p.run.slice(1), { env: p.env, cwd: p.cwd ?? '/', stdio: ['ignore', 'inherit', 'inherit'], ...(user.uid === undefined ? {} : { uid: user.uid, gid: user.gid }) });
  running.set(p.name, child); child.since = Date.now();
  child.on('error', (e) => say(`${p.name}: ${e.message}`));
  child.on('exit', async (code, signal) => {
    if (ending || running.get(p.name) !== child) return;
    // It waits longer each time that it falls, and not for the falls of others: one that dies takes with it, for a moment, the ones that ask it.
    const { again, enough } = afterFall(falls, p.name, Date.now(), all.length);
    say(`${p.name} has ended (${signal ?? code}). ${enough ? `${again} times in five minutes, and ${falls.length} with the others: everything ends here, for the machine to start it anew.` : 'It is started again.'}`);
    if (enough) { await end(1); return; }
    await pause(Math.min(15_000, 250 * 2 ** Math.min(again, 6))); if (!ending) begin(p);
  });
}
async function until(p, ms = 300_000) { const t = Date.now(); while (Date.now() - t < ms) { if (await p.ready()) return true; await pause(150); } return false; }
let all = [];
async function end(code = 0) {
  if (ending) return; ending = true; say('stopping');
  for (const p of [...all].reverse()) {
    const c = running.get(p.name); if (!c || c.exitCode !== null || c.signalCode) continue;
    await new Promise((ok) => { const late = setTimeout(() => c.kill('SIGKILL'), p.patience ?? 6_000); c.on('exit', () => { clearTimeout(late); ok(); }); c.kill(p.stop ?? 'SIGTERM'); });
  }
  process.exit(code);
}

/** How much memory is ours: what this container was given, or all that the machine has. */
const mine = () => { try { return Math.min(Number(fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8')) || Infinity, os.totalmem()); } catch { return os.totalmem(); } };
const tell = (v, what) => { say(what); if (v.TELL) fetch(v.TELL, { method: 'POST', headers: { Title: 'Ledger Chat' }, body: `${v.HOST}: ${what}`, signal: AbortSignal.timeout(20_000) }).catch(() => {}); };

async function main() {
  const t = Date.now(), domain = process.env.DOMAIN || (process.env.FLY_APP_NAME ? `${process.env.FLY_APP_NAME}.fly.dev` : read(STATE).HOST);
  if (!domain) throw new Error('say its name: -e DOMAIN=chat.example.org');
  if (!fs.existsSync(DATA)) throw new Error(`${DATA} has to be a folder that stays when this container goes: -v ledger-chat:/data`);
  const said = { domain, memory: String(Math.round(mine() / 1048576)) };
  for (const [k, e] of Object.entries({ mode: 'MODE', operator: 'OPERATOR', contact: 'CONTACT', access: 'ACCESS', email: 'EMAIL', calls: 'CALLS', keep_days: 'KEEP_DAYS', tell: 'TELL' })) if (process.env[e]) said[k] = process.env[e];
  if (process.env.FLY_APP_NAME) said.mode ??= 'behind';
  remember();
  // A machine that is empty, and is told to go on from the last copy of another (VAULT, VAULT_KEY).
  if (process.env.RESTORE && !fs.existsSync(STATE) && !fs.existsSync(WAITING)) { say(`bringing the copy: ${process.env.RESTORE}`); bring(process.env.RESTORE); }
  const back = fs.existsSync(WAITING);
  if (back) { fs.mkdirSync(path.dirname(STATE), { recursive: true, mode: 0o700 }); fs.copyFileSync(path.join(WAITING, 'state/.env'), STATE); for (const d of ['files', 'relay', 'door/caddy']) if (fs.existsSync(path.join(WAITING, d))) { fs.rmSync(path.join(DATA, d), { recursive: true, force: true }); fs.mkdirSync(path.dirname(path.join(DATA, d)), { recursive: true }); fs.renameSync(path.join(WAITING, d), path.join(DATA, d)); } }
  await write(STATE, said); const v = read(STATE);
  // Its address, once for each container (scripts/selfhost/stamp.mjs). A container that is started again has it already.
  const mark = `${APP}/.of`, now = `${v.HOST} ${v.VAPID_PUBLIC_KEY}`, was = fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8') : '';
  if (was && was !== now) throw new Error('this container is of another server. Make another from the same image');
  if (!was) { stamp(v.HOST, v.VAPID_PUBLIC_KEY, `${APP}/.next`, `${APP}/server.js`, SRV); fs.writeFileSync(mark, now); }
  // The files of the version before, for whoever has the page open.
  const kept = own(path.join(DATA, 'door'), 'root'), id = fs.readFileSync(`${APP}/.next/BUILD_ID`, 'utf8').trim(), last = path.join(kept, 'files');
  if (!fs.existsSync(path.join(last, id))) {
    fs.mkdirSync(last, { recursive: true }); const others = fs.readdirSync(last).map((d) => [d, fs.statSync(path.join(last, d)).mtimeMs]).sort((a, b) => b[1] - a[1]);
    for (const [d] of others.slice(1)) fs.rmSync(path.join(last, d), { recursive: true });
    fs.cpSync(SRV, path.join(last, id), { recursive: true });
  }
  const before = fs.readdirSync(last).find((d) => d !== id); fs.rmSync('/srv/before', { recursive: true, force: true }); if (before) { fs.symlinkSync(path.join(last, before), '/srv/before'); deltas(SRV, path.join(last, before)); }
  fs.mkdirSync('/etc/caddy', { recursive: true }); fs.writeFileSync('/etc/caddy/one.Caddyfile', door(fs.readFileSync(path.join(HERE, '../door/Caddyfile'), 'utf8')));
  // The parts look for each other by name, as with docker compose. Here all the names are this same machine.
  if (!/\spostgres(\s|$)/m.test(fs.readFileSync('/etc/hosts', 'utf8'))) fs.appendFileSync('/etc/hosts', '\n127.0.0.1 postgres redis\n');
  // How fast the door sends (../door.bbr.yml). Where the machine is all ours, as on fly.io, it can be said from here; where it cannot, it stays as it was.
  try { fs.writeFileSync('/proc/sys/net/ipv4/tcp_congestion_control', 'bbr'); } catch { /* with Docker: --sysctl net.ipv4.tcp_congestion_control=bbr */ }
  all = parts(v);
  process.on('SIGHUP', () => void end(75)); process.on('SIGTERM', () => void end()); process.on('SIGINT', () => void end());
  for (const p of all) { begin(p); if (!await until(p)) throw new Error(`${p.name} does not answer`); p.after?.(); if (p.name === 'postgres' && back) { putBack(v, p.run[0].replace(/postgres$/, 'psql')); fs.rmSync(WAITING, { recursive: true }); say('the copy is in its place'); } }
  say(`ready in ${((Date.now() - t) / 1000).toFixed(1)} s: ${v.ORIGIN}`);
  const pg = all[0].run[0].replace(/postgres$/, 'psql');
  if (v.ACCESS === 'invite' && execFileSync(pg, ['-h', '/tmp', '-U', 'postgres', '-d', 'app', '-XAtc', 'SELECT count(*) FROM "User"']).toString().trim() === '0') {
    say(`This link opens the first account, yours. It is good once, for a day: ${execFileSync('ledgerchat', ['invite', '1', '1'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()}`);
  }
  // The copies. The first a minute after starting; the old ones are taken out once a day.
  const every = Number(process.env.VAULT_EVERY ?? 15) * 60_000; let failed = 0;
  const copy = () => { if (ending) return; const c = spawn(process.execPath, [path.join(HERE, '../vault.mjs'), 'backup'], { env: { ...process.env, DATA }, stdio: ['ignore', 'ignore', 'pipe'] }); let why = ''; c.stderr.on('data', (d) => { why += d; }); c.on('exit', (code) => { if (code) { say(`the copy could not be made: ${why.trim().split('\n')[0]}`); if (++failed === 3) tell(v, `three copies in a row could not be made`); } else failed = 0; setTimeout(copy, every).unref(); }); };
  if (every > 0) setTimeout(copy, 60_000).unref();
  // What hangs does not end by itself: three times without an answer, and it is ended here.
  const silent = new Map();
  for (;;) {
    await pause(15_000);
    // All at once: with one after another, the more there were hung the longer each one took.
    await Promise.all(all.map(async (p) => {
      const c = running.get(p.name); if (ending || !c || c.exitCode !== null || Date.now() - c.since < 60_000) return;
      if (await p.ready()) { silent.delete(p.name); return; }
      silent.set(p.name, (silent.get(p.name) ?? 0) + 1);
      if (silent.get(p.name) >= 3) { silent.delete(p.name); tell(v, `${p.name} had stopped answering, and is started again`); c.kill('SIGKILL'); }
    }));
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(async (e) => { console.error(`[ledgerchat] ${e.message}`); await end(1); });
