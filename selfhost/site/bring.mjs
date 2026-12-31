/**
 * ledgerchat.org itself, whole, on a machine of ours (`./ledgerchat bring`, docs/runbooks/mudanza.md): from the emergency folder, open
 * (scripts/soberania/carpeta.mjs), to what this kit tells each part. selfhost/setup.mjs keeps it in state/.env, which is in the copies.
 *
 * What the app was told on Railway goes as it was, in one value (SITE), and the app gets it back whole (site/run.cjs): no line of a file has to
 * understand it on the way. Only what depends on where it lives is left out, and the kit says it: its database, its Redis, its relays.
 * No value is ever printed. Names, yes.
 */
import fs from 'node:fs';
import path from 'node:path';

export const SITE_HOST = 'ledgerchat.org';
/** The other names that lead to the same machine. The relay had one of its own, which is inside the apps that people have. */
export const SITE_NAMES = [SITE_HOST, `www.${SITE_HOST}`], RELAY_HOST = `relay.${SITE_HOST}`;
/** What says where things are, and here they are somewhere else. Of Cloudflare's calls and of the message server of before, everything. */
const PLACE = /^(?:RAILWAY_|NIXPACKS_|RAILPACK_|PG(?:HOST|PORT|USER|PASSWORD|DATABASE|DATA|BOUNCER_)|POSTGRES_|UPSTASH_|CLOUDFLARE_(?:TURN|SFU)_|CALL_SFU_|TURN_|LEDGER_(?:TEST_COPY|SELF_HOST)$|SELF_HOST_|DATABASE_|REDIS_URL$|REDISCLOUD|PORT$|HOSTNAME|HOST$|NODE_OPTIONS$|NODE_ENV$|MIGRATIONS_IN_PREDEPLOY$|START_CLUSTER|WEB_CONCURRENCY$|SHUTDOWN_|NEXT_PUBLIC_WIRE_URL$|NEXT_PUBLIC_TURN_)/;
const unsaid = (v) => v === undefined || v === null || String(v).trim() === '' || /^[*•·]+$/.test(String(v).trim()) || String(v).includes('${{');
/** Inside Railway only. Nobody answers there from here. */
const inside = (v) => /\.railway\.internal\b|\bproxy\.rlwy\.net\b/.test(v);
/** Without one of these, what is stored cannot be read, or everybody is somebody else (docs/runbooks/backup.md). */
const NEEDED = ['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'ENCLAVE_PIN_PEPPER', 'ENCLAVE_PIN_SECRET', 'PERSONHOOD_ID_SECRET'];

export function services(folder) {
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error(`${folder} is not a folder. It is the one that «carpeta.mjs abrir» makes`);
  const out = {};
  for (const f of fs.readdirSync(folder).filter((n) => n.endsWith('.json')).sort()) {
    let v; try { v = JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')); } catch { throw new Error(`${f} is not whole`); }
    if (v && typeof v === 'object' && !Array.isArray(v)) out[f.slice(0, -5)] = v;
  }
  return out;
}

/** What the folder says, for this kit. `left`: names of what is not used here, and why. */
export function siteFrom(all, { short = false } = {}) {
  const has = (v, ...names) => names.filter((k) => !unsaid(v[k])).length, list = Object.entries(all);
  const [name, app] = list.filter(([, v]) => has(v, 'JWT_SECRET', 'PERSONHOOD_ID_SECRET') && has(v, 'DATABASE_URL', 'DATABASE_URL_UNPOOLED')).sort((a, b) => Object.keys(b[1]).length - Object.keys(a[1]).length)[0] ?? [];
  if (!app) throw new Error('None of its services is the app: it would have DATABASE_URL and JWT_SECRET');
  const gone = NEEDED.filter((k) => unsaid(app[k]));
  if (gone.length && !short) throw new Error(`The folder does not have ${gone.join(', ')}. Without ${gone.length > 1 ? 'them' : 'it'} part of what is stored would be lost for good (docs/runbooks/backup.md). If production does not have ${gone.length > 1 ? 'them' : 'it'} either: --short`);
  const site = {}, left = { place: [], unsaid: [], inside: [] };
  for (const [k, v] of Object.entries(app)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || PLACE.test(k)) left.place.push(k);
    else if (unsaid(v)) left.unsaid.push(k);
    else if (inside(String(v))) left.inside.push(k);
    else site[k] = String(v);
  }
  site.NEXT_PUBLIC_STUN_URLS = `stun:${SITE_HOST}:3478`;
  if (site.NEXT_PUBLIC_WIRE === 'on') site.NEXT_PUBLIC_WIRE_URL = `wss://${SITE_HOST}/wire`;
  const relay = list.find(([n, v]) => n !== name && has(v, 'RELAY_ALLOWED_ORIGINS', 'RELAY_PUSH', 'RELAY_NAME'))?.[1] ?? {};
  const pair = (from, a, b) => (unsaid(from[a]) || unsaid(from[b]) ? null : [from[a], from[b]]);
  return { app: name, site, left, alerts: pair(app, 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'), relayAlerts: pair(relay, 'RELAY_VAPID_PUBLIC_KEY', 'RELAY_VAPID_PRIVATE_KEY'), wire: unsaid(app.WIRE_JWT_PRIVATE_JWK) ? null : JSON.parse(app.WIRE_JWT_PRIVATE_JWK) };
}
/** The files that people sent, from the store where they were to the disk of this machine: first the app reads from both, and at the end from one. */
export function filesHome(site, step) {
  const was = Object.entries(site), old = (k) => /^R2_OLD_/.test(k), store = (k) => /^R2_/.test(k) && !old(k);
  if (step === 'both') return was.some(([k]) => store(k)) ? { ...Object.fromEntries(was.filter(([k]) => !/^R2_/.test(k)).concat(was.filter(([k]) => store(k)).map(([k, v]) => [k.replace(/^R2_/, 'R2_OLD_'), v]))), FILES_HERE: '1' } : site;
  if (site.FILES_HERE !== '1') throw new Error('the files are not on their way here');
  return Object.fromEntries(was.filter(([k]) => !/^R2_/.test(k)));
}
/** The open half of the key that signs who may come in to the messages. */
export const openKey = ({ kty, crv, x, y, kid }) => ({ keys: [{ kty, crv, x, y, kid }] });
export const pack = (site) => Buffer.from(JSON.stringify(site)).toString('base64');
export const unpack = (text) => JSON.parse(Buffer.from(text, 'base64').toString('utf8'));

/** The address of the database of the app as it can be reached from outside of Railway, if the folder has it. For the one who runs it, never shown. */
export function databaseOutside(all) {
  const urls = Object.values(all).flatMap((v) => ['DATABASE_PUBLIC_URL', 'DATABASE_URL_UNPOOLED', 'DATABASE_URL'].map((k) => v[k])).filter((v) => typeof v === 'string' && /^postgres(?:ql)?:\/\//.test(v) && !v.includes('${{') && !/\.railway\.internal\b/.test(v));
  return urls[0] ?? '';
}
/** What the app is built with: the names that the Dockerfile asks for, of what it is told. */
export function buildArgs(site, dockerfile) {
  const asks = new Set([...dockerfile.matchAll(/^ARG ([A-Z][A-Z0-9_]*)/gm)].map((m) => m[1]));
  return Object.entries(site).filter(([k, v]) => asks.has(k) && !v.includes('\n')).map(([k, v]) => `${k}=${v}`).sort();
}
