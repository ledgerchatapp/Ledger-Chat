/**
 * ledgerchat.org itself, whole, on a machine of ours (`./ledgerchat bring`, docs/runbooks/mudanza.md): from the emergency folder, open
 * (scripts/soberania/carpeta.mjs), to what this kit tells each part. selfhost/setup.mjs keeps it in state/.env, which is in the copies.
 *
 * What the app was told on Railway goes as it was, in one value (SITE), and the app gets it back whole (site/run.cjs): no line of a file has to
 * understand it on the way. Only what depends on where it lives is left out, and the kit says it: its database, its Redis, its relays.
 * No value is ever printed. Names, yes.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SITE_HOST = 'ledgerchat.org';
/** The other names that lead to the same machine. The relay had one of its own, which is inside the apps that people have. */
export const SITE_NAMES = [SITE_HOST, `www.${SITE_HOST}`], RELAY_HOST = `relay.${SITE_HOST}`;
/** What says where things are, and here they are somewhere else. Of Cloudflare's calls and of the message server of before, everything. */
const PLACE = /^(?:RAILWAY_|NIXPACKS_|RAILPACK_|PG(?:HOST|PORT|USER|PASSWORD|DATABASE|DATA|BOUNCER_)|POSTGRES_|UPSTASH_|CLOUDFLARE_(?:TURN|SFU)_|CALL_SFU_|TURN_|LEDGER_(?:TEST_COPY|SELF_HOST|IMAGE)$|SELF_HOST_|DATABASE_|REDIS_URL$|REDISCLOUD|PORT$|HOSTNAME|HOST$|NODE_OPTIONS$|NODE_ENV$|MIGRATIONS_IN_PREDEPLOY$|START_CLUSTER|WEB_CONCURRENCY$|SHUTDOWN_|NEXT_PUBLIC_WIRE_URL$|NEXT_PUBLIC_TURN_)/;
const empty = (v) => v === undefined || v === null || String(v).trim() === '';
/** Railway did not give it: it is sealed, or it points at another one that was not there. Whoever moves has to know, because the app had it. */
const hidden = (v) => !empty(v) && (/^[*•·]+$/.test(String(v).trim()) || String(v).includes('${{'));
const unsaid = (v) => empty(v) || hidden(v);
/** Inside Railway only. Nobody answers there from here. */
const inside = (v) => /\.railway\.internal\b|\bproxy\.rlwy\.net\b/.test(v);
/** Without one of these, what is stored cannot be read, or everybody is somebody else (docs/runbooks/backup.md). */
const NEEDED = ['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'ENCLAVE_PIN_PEPPER', 'ENCLAVE_PIN_SECRET', 'PERSONHOOD_ID_SECRET'];
/** Production may live without these. If it had one and the folder does not say it, something would be lost all the same. */
const IF_IT_HAD = ['ALPHA_INVITE_PEPPER', 'AGENT_KEY_PEPPER', 'VAPID_PRIVATE_KEY', 'WIRE_JWT_PRIVATE_JWK'];
/** With what a rehearsal could reach real people or their files: the store, the alerts, the mails, whoever is paid for it, and what signs in the name of the site. */
const REACHES = /^(?:R2_|RESEND_|SMTP_|EMAIL_|VAPID_PRIVATE_KEY$|OPS_ALERT|TELEGRAM_|SLACK_|DISCORD_|STRIPE_|MOONPAY_|SUMSUB_|TWILIO_)|(?:_WEBHOOK(?:_URL)?|_RELAYER(?:_[A-Z]+)*|_PRIVATE_KEY|_MNEMONIC)$/;

export function services(folder) {
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error(`${folder} is not a folder. It is the one that «carpeta.mjs abrir» makes`);
  const out = {};
  for (const f of fs.readdirSync(folder).filter((n) => n.endsWith('.json')).sort()) {
    let v; try { v = JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')); } catch { throw new Error(`${f} is not whole`); }
    if (v && typeof v === 'object' && !Array.isArray(v)) out[f.slice(0, -5)] = v;
  }
  return out;
}
const has = (v, ...names) => names.filter((k) => !unsaid(v[k])).length;
/** The app is the service that has the database and the session secret. */
const appOf = (all) => {
  const found = Object.entries(all).filter(([, v]) => has(v, 'JWT_SECRET', 'PERSONHOOD_ID_SECRET') && has(v, 'DATABASE_URL', 'DATABASE_URL_UNPOOLED')).sort((a, b) => Object.keys(b[1]).length - Object.keys(a[1]).length);
  if (!found.length) throw new Error('None of its services is the app: it would have DATABASE_URL and JWT_SECRET');
  // The copy that is for trials has them too.
  const real = found.filter(([, v]) => empty(v.LEDGER_TEST_COPY) && empty(v.LEDGER_SELF_HOST));
  if (!real.length) throw new Error(`«${found[0][0]}» is a copy for trials (LEDGER_TEST_COPY), and there is no other app in the folder`);
  return real[0];
};
const relayOf = (all, app) => Object.entries(all).find(([n, v]) => n !== app && has(v, 'RELAY_ALLOWED_ORIGINS', 'RELAY_PUSH', 'RELAY_NAME')) ?? ['', {}];

/** What the folder says, for this kit. `left`: names of what is not used here, and why. `made`: secrets that nobody had, with --short. */
export function siteFrom(all, { short = false, rehearsal = false } = {}) {
  const [name, app] = appOf(all), [relayName, relay] = relayOf(all, name);
  const gone = [...NEEDED.filter((k) => unsaid(app[k])), ...IF_IT_HAD.filter((k) => hidden(app[k]))];
  if (gone.length && !short) throw new Error(`The folder does not have ${gone.join(', ')}. Without ${gone.length > 1 ? 'them' : 'it'} part of what is stored would be lost for good (docs/runbooks/backup.md). If production does not have ${gone.length > 1 ? 'them' : 'it'} either: --short`);
  const site = {}, left = { place: [], unsaid: [], hidden: [], inside: [], reaches: [], closed: [], relay: [] };
  for (const [k, v] of Object.entries(app)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || PLACE.test(k)) left.place.push(k);
    else if (empty(v)) left.unsaid.push(k);
    else if (hidden(v)) left.hidden.push(k);
    else if (inside(String(v))) left.inside.push(k);
    else if (rehearsal && REACHES.test(k) && !NEEDED.includes(k)) left.reaches.push(k);
    // The folder may be of a moment when it was closed for the move itself.
    else if (k === 'MAINTENANCE_MODE' && /^on$/i.test(String(v).trim())) left.closed.push(k);
    else site[k] = String(v);
  }
  const made = NEEDED.filter((k) => !site[k]); for (const k of made) site[k] = randomBytes(48).toString('hex');
  site.NEXT_PUBLIC_STUN_URLS = `stun:${SITE_HOST}:3478`;
  if (site.NEXT_PUBLIC_WIRE === 'on') site.NEXT_PUBLIC_WIRE_URL = `wss://${SITE_HOST}/wire`;
  const broken = Object.keys(site).filter((k) => /^NEXT_PUBLIC_/.test(k) && site[k].includes('\n'));
  if (broken.length) throw new Error(`${broken.join(', ')}: a value of what the app is built with has a line break, and it would be lost. Write it in one line in Railway and make the folder again`);
  const pair = (from, a, b) => (unsaid(from[a]) || unsaid(from[b]) || rehearsal ? null : [from[a], from[b]]);
  let wire = null;
  if (!unsaid(app.WIRE_JWT_PRIVATE_JWK)) { try { wire = JSON.parse(app.WIRE_JWT_PRIVATE_JWK); } catch { /* said below, without its value */ } if (!wire?.d || !wire.x) throw new Error('WIRE_JWT_PRIVATE_JWK is not a private key: with another one nobody would be let in to the messages'); }
  // Of the relay, who may use it. The rest of what it was told depends on where it lived.
  const RELAY = { RELAY_PUSH: /^(?:1|token)$/, RELAY_ACCESS_TOKENS: /^[^'\n]+$/, RELAY_ALLOWED_ORIGINS: /^[^'\s]+$/ }, relayTold = {};
  for (const [k, v] of Object.entries(relay)) if (!unsaid(v) && RELAY[k]?.test(String(v).trim())) relayTold[k] = String(v).trim(); else if (/^RELAY_/.test(k) && !/^RELAY_(?:VAPID_|NAME|OPERATOR|TURN_|PORT|TRUST_PROXY|PROXY_HOPS|PUSH_DIR)/.test(k)) left.relay.push(k);
  return { app: name, relay: relayName, site, left, made, relayTold, alerts: pair(app, 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'), relayAlerts: pair(relay, 'RELAY_VAPID_PUBLIC_KEY', 'RELAY_VAPID_PRIVATE_KEY'), wire, engine: site.NEXT_PUBLIC_WIRE === 'on' };
}
/** Names, for the operator to read. Never a value. */
export const said = ({ app, site, left, made }) => [
  `${Object.keys(site).length} values of «${app}»`,
  ...[
    ['LOOK: Railway keeps them sealed, or they point at something that is not there, so the app does not have them here', left.hidden], ['LOOK: they lead inside Railway, where nobody answers from here', left.inside],
    ['LOOK: made new, because nobody had them', made], ['of the relay, and not used here', left.relay], ['left out because this is a rehearsal: nothing of here reaches people, their files or their alerts', left.reaches],
    ['it was on, and here the app opens', left.closed], ['of the place where it was, said here by this kit', left.place], ['with nothing in them', left.unsaid],
  ].filter(([, names]) => names.length).map(([why, names]) => `  ${why}: ${names.join(', ')}`),
].join('\n');

/** The files that people sent, from the store where they were to the disk of this machine: first the app reads from both, and at the end from one. */
export function filesHome(site, step) {
  const was = Object.entries(site), old = (k) => /^R2_OLD_/.test(k), store = (k) => /^R2_/.test(k) && !old(k);
  if (step === 'both') {
    if (was.some(([k]) => store(k))) return { ...Object.fromEntries(was.filter(([k]) => !/^R2_/.test(k)).concat(was.filter(([k]) => store(k)).map(([k, v]) => [k.replace(/^R2_/, 'R2_OLD_'), v]))), FILES_HERE: '1' };
    if (was.some(([k]) => old(k))) return site;
    throw new Error('ledgerchat.org has no store of files (R2_*): they are here already');
  }
  if (site.FILES_HERE !== '1') throw new Error('the files are not on their way here');
  return Object.fromEntries(was.filter(([k]) => !/^R2_/.test(k)));
}
/** One value of what the app is told, changed or taken out: what Railway's screen of variables was for. Says whether the app has to be built again. */
export function change(site, name, value, dockerfile) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new Error(`${name} is not the name of a variable`);
  if (PLACE.test(name)) throw new Error(`${name} is said by this kit, and not here: ./ledgerchat install, or rotate`);
  const now = { ...site };
  if (value === null) { if (!(name in now)) throw new Error(`the app is not told any ${name}`); if (NEEDED.includes(name)) throw new Error(`without ${name} the app does not start, or cannot read what is stored`); delete now[name]; }
  else { if (!value.trim()) throw new Error('that is empty. To take it out: unset'); now[name] = value; }
  return { site: now, build: asksFor(dockerfile).has(name) };
}
/** The open half of the key that signs who may come in to the messages. */
export const openKey = ({ kty, crv, x, y, kid }) => ({ keys: [{ kty, crv, x, y, kid }] });
/** Linux gives no more than 128 KB to one value of a program. */
export const pack = (site) => { const t = Buffer.from(JSON.stringify(site)).toString('base64'); if (t.length > 120_000) throw new Error('what the app is told does not fit in one value'); return t; };
export const unpack = (text) => JSON.parse(Buffer.from(text, 'base64').toString('utf8'));

const read = (v) => { try { const u = new URL(String(v)); return /^postgres(?:ql)?:$/.test(u.protocol) && u.hostname ? u : null; } catch { return null; } };
/**
 * The database of the app, as it can be reached from outside of Railway: which service says it, and what psql needs, in its own words. There may be more
 * than one in the folder (the one of trials has the same tables): it is the one with the same person, password and name as the one that the app uses. If
 * that is not exactly one, nobody guesses.
 */
export function databaseOutside(all) {
  const [name, app] = appOf(all), mine = [app.DATABASE_URL_UNPOOLED, app.DATABASE_URL].filter((v) => !hidden(v)).map(read).filter(Boolean);
  if (!mine.length) throw new Error(`«${name}» does not say which its database is. Give me a copy: --database file`);
  const same = (u) => mine.some((m) => m.password && u.password === m.password && u.username === m.username && u.pathname === m.pathname);
  const found = new Map();
  for (const [service, v] of Object.entries(all)) for (const k of ['DATABASE_PUBLIC_URL', 'DATABASE_URL_UNPOOLED', 'DATABASE_URL']) {
    const u = hidden(v[k]) ? null : read(v[k]); if (u && !/\.railway\.internal$/.test(u.hostname) && same(u)) { const at = `${u.hostname}:${u.port || 5432}${u.pathname}`; if (!found.has(at)) found.set(at, { service, u }); }
  }
  if (found.size !== 1) throw new Error(found.size ? `The database of the app is said in ${found.size} places (${[...found.values()].map((x) => x.service).join(', ')}). Give me a copy: --database file` : 'The folder has no address of the database of the app that can be reached from outside. Give me a copy: --database file');
  const [{ service, u }] = found.values(), env = { PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)), PGSSLMODE: u.searchParams.get('sslmode') || 'prefer' };
  if (Object.values(env).some((v) => /[\r\n]/.test(v))) throw new Error('the address of the database has a line break');
  return { service, env };
}
const asksFor = (dockerfile) => new Set([...dockerfile.matchAll(/^ARG ([A-Z][A-Z0-9_]*)/gm)].map((m) => m[1]));
/** What the app is built with: the names that the Dockerfile asks for, of what it is told. */
export function buildArgs(site, dockerfile) {
  const asks = asksFor(dockerfile);
  return Object.entries(site).filter(([k]) => asks.has(k)).map(([k, v]) => `${k}=${v}`).sort();
}
