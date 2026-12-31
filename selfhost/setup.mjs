/**
 * selfhost/setup.mjs: what a server of one's own is told, and every secret it needs, in one file that only its owner can read.
 * `./ledgerchat` runs it, with the Node.js of the machine or with the one of an image. It needs nothing installed.
 *
 *   node setup.mjs write <state/.env> name=value …   makes the file, or changes what is said in it. A secret that is there never changes
 *   node setup.mjs get <state/.env> NAME …           those values, one on each line
 *   node setup.mjs rotate <state/.env> NAME …        new secrets, only the ones that lose nothing (CHANGE)
 *   node setup.mjs build-args <any>                  what the images for every server are built with
 *   node setup.mjs site <state/.env> <open folder> …  ledgerchat.org itself, moved here (site/bring.mjs). site-args <state/.env>, what it is built with
 *   node setup.mjs site-set <state/.env> <NAME>     one value of what that app is told, from what is written to it. site-unset, site-names
 *
 * It prints no secret, except the ones that `get` is asked for.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BUILD } from '../scripts/selfhost/stamp.mjs';
import { newKey } from '../scripts/wire/new-key.mjs';
import { buildArgs, change, databaseOutside, filesHome, openKey, pack, RELAY_HOST, said as saidOf, services, SITE_HOST, SITE_NAMES, siteFrom, unpack } from './site/bring.mjs';

const hex = (n = 32) => randomBytes(n).toString('hex');
const SECRETS = {
  PG_PASSWORD: hex, APP_DB_PASSWORD: hex, WIRE_DB_PASSWORD: hex, REDIS_PASSWORD: hex,
  JWT_SECRET: () => hex(48), NEXTAUTH_SECRET: () => hex(48), ENCRYPTION_KEY: hex, PII_ENCRYPTION_KEY: hex,
  ENCLAVE_PIN_PEPPER: hex, ENCLAVE_PIN_SECRET: hex, PERSONHOOD_ID_SECRET: hex, AGENT_KEY_PEPPER: hex,
  SELF_HOST_INVITE_KEY: hex, TURN_SECRET: hex, SFU_TOKEN: hex, VAULT_KEY: hex,
};
/** What can change without losing anything, and what happens then. The rest open what is stored, or are the password of a database. */
export const CHANGE = {
  JWT_SECRET: 'everybody signs in again', NEXTAUTH_SECRET: 'nobody notices', ENCRYPTION_KEY: 'nobody notices',
  SELF_HOST_INVITE_KEY: 'the invitations that are out end', TURN_SECRET: 'calls under way through the relay are cut', SFU_TOKEN: 'group calls are set up again by themselves', WIRE: 'nobody reaches the messages for a moment',
};

/** The key of the alerts: P-256, in the form that browsers ask for (RFC 8292). */
function vapid() {
  const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  const point = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]);
  return { VAPID_PUBLIC_KEY: point.toString('base64url'), VAPID_PRIVATE_KEY: d };
}
async function wire() {
  const { secret, open } = await newKey();
  return { WIRE_JWT_PRIVATE_JWK: JSON.stringify(secret), WIRE_TOKEN_KEYS: JSON.stringify(open) };
}

export function read(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries([...fs.readFileSync(file, 'utf8').matchAll(/^([A-Z_][A-Z0-9_]*)='([^'\n]*)'$/gm)].map((m) => [m[1], m[2]]));
}
/** Whole or not at all, and readable by its owner alone from the first byte. */
function save(file, values) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const text = `# Written by ./ledgerchat. It has every secret of this server: whoever reads it can enter as anybody. It is in your backups, sealed.\n${
    Object.entries(values).map(([k, v]) => `${k}='${v}'`).join('\n')}\n`;
  fs.writeFileSync(`${file}.new`, text, { mode: 0o600 });
  fs.renameSync(`${file}.new`, file);
}

const NAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const EMAIL = /^[^\s@'"<>]+@[^\s@'"<>]+\.[^\s@'"<>]+$/;
/** On one line, and without the quote that ends a value in the file. */
const line = (v, most) => String(v ?? '').replace(/'/g, '’').replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, most);

/** What is written, from what was said. Throws, in words, when it cannot be. */
export function settings(said) {
  const host = String(said.domain ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (!NAME.test(host)) throw new Error(`The domain has to be a name, such as chat.example.org: ${said.domain || '(nothing)'}`);
  const site = said.profile === 'site';
  // Only with the secrets of ledgerchat.org in hand (bring).
  if (site ? host !== SITE_HOST : host === SITE_HOST || host.endsWith(`.${SITE_HOST}`)) throw new Error('ledgerchat.org is not yours');
  const mode = said.mode || 'public', access = said.access || (site ? 'open' : 'invite'), contact = line(said.contact, 200), email = String(said.email ?? '').trim();
  if (!['public', 'lan', 'behind'].includes(mode)) throw new Error(`mode: public, lan or behind, not ${mode}`);
  if (!['invite', 'open'].includes(access)) throw new Error(`access: invite or open, not ${access}`);
  if (email && !EMAIL.test(email)) throw new Error(`That is not an email address: ${email}`);
  const port = Number(said.port || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`port: from 1 to 65535, not ${said.port}`);
  const days = Number(said.keep_days || 90);
  if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error(`keep_days: from 1 to 3650, not ${said.keep_days}`);
  const calls = said.calls !== 'no', tell = said.tell === 'nobody' ? '' : String(said.tell ?? '').trim();
  if (tell && !/^https?:\/\/[^\s'"<>]+$/.test(tell)) throw new Error(`tell has to be an address, such as https://ntfy.sh/a-name-that-nobody-guesses, not ${tell}`);
  return {
    PROFILE: site ? 'site' : '', DOOR_RELAY: !site ? '' : mode === 'behind' ? `http://${RELAY_HOST}:80` : RELAY_HOST, ORIGINS: (site ? SITE_NAMES : [host]).map((n) => `https://${n}`).join(','),
    HOST: host, ORIGIN: `https://${host}`, WIRE_URL: `wss://${host}/wire`,
    MODE: mode, DOOR_SITE: mode === 'behind' ? 'http://:80' : site ? SITE_NAMES.join(', ') : host, DOOR_TLS: mode === 'lan' ? 'tls internal' : '',
    DOOR_TRUSTED: mode === 'behind' ? 'trusted_proxies static private_ranges' : '', DOOR_EMAIL: email ? `email ${email}` : '', DOOR_PORT: String(port), DOOR_PACE: said.pace === 'bbr' ? 'bbr' : 'system',
    ACCESS: access, HUMAN_GATE: access === 'open' ? '1' : '', TELL: tell, OPERATOR: line(said.operator, 80), CONTACT: contact,
    CALLS: calls ? 'yes' : 'no',
    TURN_URLS: calls ? `stun:${host}:3478,turn:${host}:3478?transport=udp,turn:${host}:3478?transport=tcp` : '',
    CALL_SFU_URL: calls ? 'http://sfu:8090' : '',
    VAPID_SUBJECT: EMAIL.test(contact) ? `mailto:${contact}` : `https://${host}`, KEEP_DAYS: String(days),
  };
}
/**
 * How much memory each part gets, of the megabytes that this machine has. The database, an eighth, and it is told that the system keeps
 * about half of it in files. The app, a quarter for what it makes, and twice that is where it is stopped.
 */
export function fit(megabytes) {
  const mb = Number(megabytes) || 2048, within = (n, least, most) => String(Math.round(Math.min(most, Math.max(least, n))));
  const heap = within(mb / 4, 384, 2048);
  return { PG_SHARED: within(mb / 8, 96, 2048), PG_CACHE: within(mb / 2, 256, 32_768), APP_HEAP: heap, APP_LIMIT: within(heap * 2, 900, 4096) };
}
/** What was said before, to change one thing and leave the rest. */
const before = (v) => (v.HOST ? { profile: v.PROFILE, domain: v.HOST, mode: v.MODE, access: v.ACCESS, contact: v.CONTACT, operator: v.OPERATOR, email: v.DOOR_EMAIL?.replace(/^email /, ''), port: v.DOOR_PORT, calls: v.CALLS, tell: v.TELL, keep_days: v.KEEP_DAYS, pace: v.DOOR_PACE } : {});

/** Written into what a browser downloads (scripts/selfhost/stamp.mjs): if one of these changes, it is written again. */
export const STAMPED = ['HOST', 'VAPID_PUBLIC_KEY'];

export async function write(file, said, moved = null) {
  const was = read(file), now = { ...settings({ ...before(was), ...said }), ...(said.memory || !was.APP_HEAP ? fit(said.memory) : Object.fromEntries(Object.keys(fit(0)).map((k) => [k, was[k]]))) };
  if (was.HOST && was.HOST !== now.HOST && said.new_domain !== 'yes') throw new Error(`This server is ${was.HOST}. The passkeys of its people belong to that name and would open nothing at ${now.HOST}`);
  for (const [k, make] of Object.entries(SECRETS)) now[k] = was[k] || make();
  Object.assign(now, was.VAPID_PRIVATE_KEY ? { VAPID_PUBLIC_KEY: was.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: was.VAPID_PRIVATE_KEY } : vapid());
  Object.assign(now, was.WIRE_JWT_PRIVATE_JWK ? { WIRE_JWT_PRIVATE_JWK: was.WIRE_JWT_PRIVATE_JWK, WIRE_TOKEN_KEYS: was.WIRE_TOKEN_KEYS } : await wire());
  for (const k of ['SITE', 'REHEARSAL', 'RELAY_VAPID_PUBLIC_KEY', 'RELAY_VAPID_PRIVATE_KEY', 'RELAY_PUSH', 'RELAY_ACCESS_TOKENS', 'RELAY_ALLOWED_ORIGINS']) if (was[k]) now[k] = was[k];
  if (moved) {
    now.SITE = pack(moved.site); if (moved.rehearsal) now.REHEARSAL = 'yes'; Object.assign(now, moved.relayTold);
    if (now.RELAY_ALLOWED_ORIGINS) now.RELAY_ALLOWED_ORIGINS = [...new Set([...now.ORIGINS.split(','), ...now.RELAY_ALLOWED_ORIGINS.split(',')])].filter(Boolean).join(',');
    if (moved.alerts) [now.VAPID_PUBLIC_KEY, now.VAPID_PRIVATE_KEY] = moved.alerts;
    if (moved.relayAlerts) [now.RELAY_VAPID_PUBLIC_KEY, now.RELAY_VAPID_PRIVATE_KEY] = moved.relayAlerts;
    if (moved.wire) Object.assign(now, { WIRE_JWT_PRIVATE_JWK: JSON.stringify(moved.wire), WIRE_TOKEN_KEYS: JSON.stringify(openKey(moved.wire)) });
  }
  save(file, now);
  return { stamp: STAMPED.some((k) => was[k] !== now[k]) };
}

async function main([what, file, ...rest]) {
  if (!what || !file) throw new Error('see the top of selfhost/setup.mjs');
  if (what === 'write') {
    const said = Object.fromEntries(rest.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
    console.log((await write(file, said)).stamp ? 'stamp' : 'same');
  } else if (what === 'get') {
    const v = read(file);
    for (const k of rest) console.log(v[k] ?? '');
  } else if (what === 'site') {
    const { short, rehearsal, wire, ...told } = Object.fromEntries(rest.slice(1).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
    const moved = { ...siteFrom(services(rest[0]), { short: short === 'yes', rehearsal: rehearsal === 'yes' }), rehearsal: rehearsal === 'yes' };
    if (moved.engine && !wire) throw new Error('This ledgerchat.org talks through our own message engine, and I was given no copy of its messages: --wire copy. If they have to stay behind: --no-wire');
    await write(file, { operator: moved.site.NEXT_PUBLIC_OPERATOR || 'Ledger Chat', contact: 'https://ledgerchat.org/contact', ...told, domain: SITE_HOST, profile: 'site' }, moved);
    console.log(saidOf(moved));
  } else if (what === 'site-files') {
    const v = read(file); v.SITE = pack(filesHome(unpack(v.SITE), rest[0])); save(file, v);
  } else if (what === 'site-set' || what === 'site-unset') {
    const v = read(file); if (!v.SITE) throw new Error('this is for ledgerchat.org. On another server: ./ledgerchat install');
    const got = change(unpack(v.SITE), rest[0] ?? '', what === 'site-unset' ? null : fs.readFileSync(0, 'utf8').replace(/\r?\n$/, ''), fs.readFileSync(path.join(import.meta.dirname, '../Dockerfile'), 'utf8'));
    v.SITE = pack(got.site); save(file, v); console.log(got.build ? 'build' : 'same');
  } else if (what === 'site-names') {
    const v = read(file); if (v.SITE) console.log(Object.keys(unpack(v.SITE)).sort().join('\n'));
  } else if (what === 'outside') {
    // Into a file that only its owner reads, and not on the screen nor in the words of a program, which any other can see.
    const { service, env } = databaseOutside(services(file)); fs.writeFileSync(rest[0], `${Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n')}\n`, { mode: 0o600 }); console.log(service);
  } else if (what === 'site-args') {
    const { SITE } = read(file); for (const a of buildArgs(unpack(SITE), fs.readFileSync(path.join(import.meta.dirname, '../Dockerfile'), 'utf8'))) console.log(a);
  } else if (what === 'build-args') {
    for (const [k, v] of Object.entries({ ...BUILD, NEXT_OUTPUT_STANDALONE: 'true' })) console.log(`${k}=${v}`);
  } else if (what === 'rotate') {
    const v = read(file);
    for (const k of rest) {
      if (!(k in CHANGE)) throw new Error(`${k} cannot be changed without losing something. The ones that can: ${Object.keys(CHANGE).join(', ')}`);
      if (k === 'WIRE') Object.assign(v, await wire()); else v[k] = SECRETS[k]();
      // The app of ledgerchat.org takes the ones that it came with from SITE (site/run.cjs): changing the other copy would change nothing.
      if (v.SITE && k !== 'WIRE') { const site = unpack(v.SITE); if (k in site) { site[k] = v[k]; v.SITE = pack(site); } }
      console.log(`${k}: ${CHANGE[k]}`);
    }
    save(file, v);
  } else throw new Error(`I do not know «${what}»`);
}

if (process.argv[1]?.endsWith('setup.mjs')) {
  try { await main(process.argv.slice(2)); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }
}
