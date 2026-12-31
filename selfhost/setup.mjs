/**
 * selfhost/setup.mjs: what a server of one's own is told, and every secret it needs, in one file that only its owner can read.
 * `./ledgerchat` runs it, with the Node.js of the machine or with the one of an image. It needs nothing installed.
 *
 *   node setup.mjs write <state/.env> name=value …   makes the file, or changes what is said in it. A secret that is there never changes
 *   node setup.mjs get <state/.env> NAME …           those values, one on each line
 *   node setup.mjs rotate <state/.env> NAME …        new secrets, only the ones that lose nothing (CHANGE)
 *   node setup.mjs build-args <any>                  what the images for every server are built with
 *
 * It prints no secret, except the ones that `get` is asked for.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { isIPv4 } from 'node:net';
import path from 'node:path';
import { BUILD } from '../scripts/selfhost/stamp.mjs';
import { newKey } from '../scripts/wire/new-key.mjs';

const hex = (n = 32) => randomBytes(n).toString('hex');
const SECRETS = {
  PG_PASSWORD: hex, APP_DB_PASSWORD: hex, WIRE_DB_PASSWORD: hex, REDIS_PASSWORD: hex,
  JWT_SECRET: () => hex(48), NEXTAUTH_SECRET: () => hex(48), ENCRYPTION_KEY: hex, PII_ENCRYPTION_KEY: hex,
  ENCLAVE_PIN_PEPPER: hex, ENCLAVE_PIN_SECRET: hex, PERSONHOOD_ID_SECRET: hex, AGENT_KEY_PEPPER: hex,
  SELF_HOST_INVITE_KEY: hex, TURN_SECRET: hex,
};
/** What can change without losing anything, and what happens then. The rest open what is stored, or are the password of a database. */
export const CHANGE = {
  JWT_SECRET: 'everybody signs in again', NEXTAUTH_SECRET: 'nobody notices', ENCRYPTION_KEY: 'nobody notices',
  SELF_HOST_INVITE_KEY: 'the invitations that are out end', TURN_SECRET: 'calls under way through the relay are cut', WIRE: 'nobody reaches the messages for a moment',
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
  if (host === 'ledgerchat.org' || host.endsWith('.ledgerchat.org')) throw new Error('ledgerchat.org is not yours');
  const mode = said.mode || 'public', access = said.access || 'invite', contact = line(said.contact, 200), email = String(said.email ?? '').trim();
  if (!['public', 'lan', 'behind'].includes(mode)) throw new Error(`mode: public, lan or behind, not ${mode}`);
  if (!['invite', 'open'].includes(access)) throw new Error(`access: invite or open, not ${access}`);
  if (email && !EMAIL.test(email)) throw new Error(`That is not an email address: ${email}`);
  const port = Number(said.port || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`port: from 1 to 65535, not ${said.port}`);
  const days = Number(said.keep_days || 90);
  if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error(`keep_days: from 1 to 3650, not ${said.keep_days}`);
  const ip = String(said.public_ip ?? '').trim(), calls = said.calls !== 'no';
  const local = String(said.local_ip ?? '').trim(), tell = said.tell === 'nobody' ? '' : String(said.tell ?? '').trim();
  if (tell && !/^https?:\/\/[^\s'"<>]+$/.test(tell)) throw new Error(`tell has to be an address, such as https://ntfy.sh/a-name-that-nobody-guesses, not ${tell}`);
  for (const [name, v] of [['public_ip', ip], ['local_ip', local]]) if (v && !isIPv4(v)) throw new Error(`${name} has to be an IPv4 address, not ${v}`);
  return {
    HOST: host, ORIGIN: `https://${host}`, WIRE_URL: `wss://${host}/wire`,
    MODE: mode, DOOR_SITE: mode === 'behind' ? 'http://:80' : host, DOOR_TLS: mode === 'lan' ? 'tls internal' : '',
    DOOR_TRUSTED: mode === 'behind' ? 'trusted_proxies static private_ranges' : '', DOOR_EMAIL: email ? `email ${email}` : '', DOOR_PORT: String(port),
    ACCESS: access, HUMAN_GATE: access === 'open' ? '1' : '', TELL: tell, OPERATOR: line(said.operator, 80), CONTACT: contact,
    CALLS: calls ? 'yes' : 'no', PUBLIC_IP: ip || local, LOCAL_IP: local || ip,
    TURN_URLS: calls ? `stun:${host}:3478,turn:${host}:3478?transport=udp,turn:${host}:3478?transport=tcp` : '',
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
const before = (v) => (v.HOST ? { domain: v.HOST, mode: v.MODE, access: v.ACCESS, contact: v.CONTACT, operator: v.OPERATOR, email: v.DOOR_EMAIL?.replace(/^email /, ''), port: v.DOOR_PORT, calls: v.CALLS, public_ip: v.PUBLIC_IP, local_ip: v.LOCAL_IP, tell: v.TELL, keep_days: v.KEEP_DAYS } : {});

/** Written into what a browser downloads (scripts/selfhost/stamp.mjs): if one of these changes, it is written again. */
export const STAMPED = ['HOST', 'VAPID_PUBLIC_KEY'];

export async function write(file, said) {
  const was = read(file), now = { ...settings({ ...before(was), ...said }), ...(said.memory || !was.APP_HEAP ? fit(said.memory) : Object.fromEntries(Object.keys(fit(0)).map((k) => [k, was[k]]))) };
  if (was.HOST && was.HOST !== now.HOST && said.new_domain !== 'yes') throw new Error(`This server is ${was.HOST}. The passkeys of its people belong to that name and would open nothing at ${now.HOST}`);
  for (const [k, make] of Object.entries(SECRETS)) now[k] = was[k] || make();
  Object.assign(now, was.VAPID_PRIVATE_KEY ? { VAPID_PUBLIC_KEY: was.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: was.VAPID_PRIVATE_KEY } : vapid());
  Object.assign(now, was.WIRE_JWT_PRIVATE_JWK ? { WIRE_JWT_PRIVATE_JWK: was.WIRE_JWT_PRIVATE_JWK, WIRE_TOKEN_KEYS: was.WIRE_TOKEN_KEYS } : await wire());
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
  } else if (what === 'build-args') {
    for (const [k, v] of Object.entries({ ...BUILD, NEXT_OUTPUT_STANDALONE: 'true' })) console.log(`${k}=${v}`);
  } else if (what === 'rotate') {
    const v = read(file);
    for (const k of rest) {
      if (!(k in CHANGE)) throw new Error(`${k} cannot be changed without losing something. The ones that can: ${Object.keys(CHANGE).join(', ')}`);
      if (k === 'WIRE') Object.assign(v, await wire()); else v[k] = SECRETS[k]();
      console.log(`${k}: ${CHANGE[k]}`);
    }
    save(file, v);
  } else throw new Error(`I do not know «${what}»`);
}

if (process.argv[1]?.endsWith('setup.mjs')) {
  try { await main(process.argv.slice(2)); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }
}
