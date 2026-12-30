/**
 * The secrets of production on Railway: which ones are in the public history of this repository, which are missing, and a new
 * value for those that can change. It never prints a value, nor a piece of one, nor writes one to disk.
 *
 *   node scripts/ops/secrets.mjs            looks and changes nothing
 *   node scripts/ops/secrets.mjs --change   changes them, deploys once and waits for the site to answer
 *
 * RAILWAY_TOKEN: a project token of the production environment (Railway › the project › Settings › Tokens). RAILWAY_API_TOKEN: one of
 * the account, when Railway refuses the first (then RAILWAY_PROJECT_ID and RAILWAY_ENVIRONMENT_ID too). Delete it when you finish.
 * It needs a copy with the whole history (HISTORY=path when it is not this one). What each secret does when it changes: docs/runbooks/secrets.md.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Ours, and nothing stored depends on them. `add`: safe to create when missing; the others open a door that is closed on purpose. */
export const OURS = {
  JWT_SECRET: { add: true, says: 'todo el mundo vuelve a entrar' },
  NEXTAUTH_SECRET: { add: true, says: 'nadie lo nota' },
  ENCRYPTION_KEY: { add: true, says: 'nadie lo nota' },
  ADMIN_SECRET: { says: 'cópiala de Railway para usarla' },
  CRON_SECRET: { says: 'cópiala de Railway a quien llame a los cron' },
  INTERNAL_CRON_SECRET: { says: 'cópiala de Railway a quien llame a los cron' },
  INTERNAL_INGEST_KEY: { says: 'cópiala de Railway a quien la use' },
};
/** Changing one loses something for good, or breaks another machine: only by hand, with the runbook. */
export const BY_HAND = {
  PERSONHOOD_ID_SECRET: 'se olvida quién se ha verificado ya', PII_ENCRYPTION_KEY: 'lo cifrado con ella se pierde',
  ENCLAVE_PIN_PEPPER: 'se pierden todos los PIN', ENCLAVE_PIN_SECRET: 'ver la guía antes', ALPHA_INVITE_PEPPER: 'los códigos sin usar dejan de valer',
  AGENT_KEY_PEPPER: 'hay que vincular otra vez los agentes', XMTP_BACKEND_SUB_PEPPER: 'ver «XMTP propio» antes', GIFTS_RELAYER_KEY: 'tiene saldo: muévelo antes',
  DOCUMENT_SEAL_KEY: 'scripts/document/new-seal-key.ts', NAMES_LOG_KEY: 'scripts/transparency/new-key.mjs', TURN_SECRET: 'cambia a la vez en el servidor de llamadas',
  JWT_EDDSA_PRIVATE_JWK: 'va con su pública', VAPID_PRIVATE_KEY: 'va con su pública; la gente reactiva los avisos',
};
/** Only the service that made it can end it. */
export const ELSEWHERE = {
  RESEND_API_KEY: 'resend.com › API Keys', ALCHEMY_API_KEY: 'dashboard.alchemy.com', ETHERSCAN_API_KEY: 'etherscan.io › API Keys',
  COINGECKO_KEY: 'coingecko.com › Developer', ONEINCH_API_KEY: 'portal.1inch.dev', GIPHY_API_KEY: 'developers.giphy.com',
  STRIPE_SECRET_KEY: 'dashboard.stripe.com › Developers', CLOUDFLARE_TURN_API_TOKEN: 'dash.cloudflare.com',
};
const SECRETISH = /SECRET|KEY|JWK|PRIVATE|TOKEN|PEPPER|PASS|CREDENTIAL|DATABASE.*URL|REDIS.*URL|DSN/;
// Also what Railway writes by itself (names of services and their addresses), and where public keys are read.
const PUBLIC = /^NEXT_PUBLIC_|^RAILWAY_|_KEY_ID$|PUBLIC_(KEY|JWK)$|JWKS_URL$/;
export const looksSecret = (name) => SECRETISH.test(name) && !PUBLIC.test(name);

/** What could be found in a file: the value, the password alone when it is an address, and the private part when it is a JWK. */
export function searchable(value) {
  const out = [value];
  try { const u = new URL(value); if (u.password) out.push(decodeURIComponent(u.password), u.password); } catch { /* not an address */ }
  try { const k = JSON.parse(value); if (typeof k?.d === 'string') out.push(k.d); } catch { /* not a JWK */ }
  return [...new Set(out)].filter((x) => x.length >= 12);
}

const LIMIT = 1_000_000;
/** Which of these strings are in some text file (up to 1 MB) or message of some commit. They travel in memory only, never as an argument. */
export async function inHistory(strings, cwd = process.cwd()) {
  const found = new Set();
  if (!strings.length) return found;
  const re = new RegExp(strings.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|'), 'g');
  const run = (args, stdin) => {
    const p = spawn('git', args, { cwd, stdio: [stdin ? 'pipe' : 'ignore', 'pipe', 'inherit'] });
    return { p, end: new Promise((ok, no) => { p.on('error', no); p.on('close', (c) => (c === 0 ? ok() : no(new Error(`git ha terminado con ${c}`)))); }) };
  };
  const list = run(['cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype) %(objectsize)', '--unordered']);
  let all = '';
  for await (const c of list.p.stdout) all += c;
  await list.end;
  const wanted = all.split('\n').map((l) => l.split(' ')).filter(([, type, size]) => type && type !== 'tree' && +size <= LIMIT).map(([id]) => id);
  if (!wanted.length) throw new Error('No he podido leer la historia');
  const read = run(['cat-file', '--batch'], true);
  read.p.stdin.end(wanted.join('\n') + '\n');
  // `<id> <type> <size>\n`, that many bytes and `\n`, one after another. What has a zero byte near the start is an image or a program.
  let parts = [], held = 0, need = 0, binary = false;
  for await (let chunk of read.p.stdout) {
    while (chunk.length) {
      if (!need) {
        const end = chunk.indexOf(10);
        parts.push(end < 0 ? chunk : chunk.subarray(0, end));
        if (end < 0) break;
        need = Number(Buffer.concat(parts).toString('latin1').split(' ')[2]) + 1;
        if (!(need > 0)) throw new Error('No he entendido la respuesta de git');
        parts = []; held = 0; binary = false; chunk = chunk.subarray(end + 1);
        continue;
      }
      const piece = chunk.subarray(0, need - held);
      if (held < 8000) binary ||= piece.subarray(0, 8000 - held).includes(0);
      if (binary) parts = []; else parts.push(piece);
      held += piece.length; chunk = chunk.subarray(piece.length);
      if (held < need) continue;
      if (!binary) for (const m of Buffer.concat(parts).toString('latin1').matchAll(re)) found.add(m[0]);
      parts = []; need = 0;
    }
  }
  await read.end;
  return found;
}

/** A copy with every commit. A part of the history would call clean a key that is in the rest. */
function wholeHistory(dir = process.env.HISTORY || process.cwd()) {
  if (execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: dir, encoding: 'utf8' }).trim() !== 'false') {
    throw new Error('Esta copia no tiene toda la historia (ocupa unos 15 GB). Usa una que la tenga: HISTORY=ruta, o git fetch --unshallow. Y los PR cerrados: docs/runbooks/secrets.md');
  }
  return dir;
}

/**
 * What to do with each variable. `services`: [{ id, name, raw, value }], raw with its references (`${{…}}`) and value with them solved.
 * `known`: the names that the code reads. Pure: it makes no value and asks nothing.
 */
export function plan(services, exposed, known) {
  const rows = [], isRef = (v) => String(v ?? '').includes('${{');
  const names = new Set(services.flatMap((s) => Object.keys(s.value)));
  // The app is the service that has the database and the session secret. Missing ones go only there.
  const app = services.find((s) => s.value.DATABASE_URL && (s.value.JWT_SECRET || s.value.PERSONHOOD_ID_SECRET));
  for (const name of [...names].sort()) {
    const holders = services.filter((s) => s.value[name]);
    if (!holders.length || !looksSecret(name)) continue;
    const values = new Set(holders.map((s) => s.value[name]));
    const out = [...values].some((v) => searchable(v).some((x) => exposed.has(x)));
    const own = holders.filter((s) => !isRef(s.raw[name]));
    const row = { name, exposed: out, in: holders.map((s) => s.name), write: [] };
    const weak = name in OURS && [...values].some((v) => v.length < 32);
    if (/DATABASE.*URL|^PG|^DB_|POSTGRES|REDIS/.test(name)) rows.push({ ...row, do: out ? 'database' : 'fine', copies: own.map((s) => s.name) });
    // Two different values with one name are two secrets: that needs somebody to look.
    else if (name in OURS && (out || weak)) rows.push(values.size > 1 || !own.length ? { ...row, do: 'hand', why: 'no es la misma en todos los servicios' } : { ...row, do: 'new', why: weak && !out ? 'demasiado corta' : '', write: own.map((s) => s.id) });
    else if (!out) rows.push({ ...row, do: 'fine' });
    else if (name in BY_HAND) rows.push({ ...row, do: 'hand', why: BY_HAND[name] });
    // Another service (calls, the pooler) may need a name that this code does not read.
    else if (!known.has(name) && !own.every((s) => s === app)) rows.push({ ...row, do: 'hand', why: 'la usa otro servicio' });
    else if (!known.has(name)) rows.push({ ...row, do: 'delete', why: ELSEWHERE[name] ?? '', write: own.map((s) => s.id) });
    else rows.push({ ...row, do: 'elsewhere', why: ELSEWHERE[name] ?? 'en la web del servicio' });
  }
  for (const [name, o] of Object.entries(OURS)) if (app && !app.value[name]) rows.push({ name, exposed: false, in: [], do: o.add ? 'new' : 'closed', why: 'falta', write: o.add ? [app.id] : [] });
  for (const [name, why] of Object.entries(BY_HAND)) if (app && !app.value[name]) rows.push({ name, exposed: false, in: [], do: 'closed', why, write: [] });
  return rows;
}

const ENDPOINT = 'https://backboard.railway.com/graphql/v2';
export function client({ fetchImpl = fetch, env = process.env } = {}) {
  const auth = env.RAILWAY_API_TOKEN ? { Authorization: `Bearer ${env.RAILWAY_API_TOKEN}` } : env.RAILWAY_TOKEN ? { 'Project-Access-Token': env.RAILWAY_TOKEN } : {};
  return async (query, variables = {}) => {
    const res = await fetchImpl(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify({ query, variables }) });
    const body = await res.json().catch(() => null);
    // Never the answer itself: Railway can repeat in it what was sent.
    if (!res.ok || !body || body.errors) throw new Error(`Railway ha contestado ${res.status}${body?.errors ? `: ${String(body.errors[0]?.message ?? '').slice(0, 60).replace(/[A-Za-z0-9_\-+/=]{20,}/g, '…')}` : ''}`);
    return body.data;
  };
}

export async function readServices(ask, env = process.env) {
  const where = env.RAILWAY_API_TOKEN ? { projectId: env.RAILWAY_PROJECT_ID, environmentId: env.RAILWAY_ENVIRONMENT_ID } : (await ask('query { projectToken { projectId environmentId } }')).projectToken;
  if (!where?.projectId || !where.environmentId) throw new Error('Falta el proyecto o el entorno');
  const { project } = await ask('query ($id: String!) { project(id: $id) { services { edges { node { id name } } } } }', { id: where.projectId });
  const read = 'query ($projectId: String!, $environmentId: String!, $serviceId: String, $unrendered: Boolean) { variables(projectId: $projectId, environmentId: $environmentId, serviceId: $serviceId, unrendered: $unrendered) }';
  const services = [];
  for (const { node } of project.services.edges) {
    const [value, raw] = await Promise.all([false, true].map(async (unrendered) => (await ask(read, { ...where, serviceId: node.id, unrendered })).variables ?? {}));
    services.push({ ...node, value, raw });
  }
  return { where, services };
}

export async function change(ask, where, rows, make = () => randomBytes(48).toString('base64url')) {
  const perService = new Map();
  for (const r of rows.filter((x) => x.do === 'new')) { const v = make(); for (const id of r.write) perService.set(id, { ...perService.get(id), [r.name]: v }); }
  const touched = new Set(perService.keys());
  // replace: false, or Railway would delete every variable that is not in the list.
  for (const [serviceId, variables] of perService) await ask('mutation ($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }', { input: { ...where, serviceId, replace: false, skipDeploys: true, variables } });
  for (const r of rows.filter((x) => x.do === 'delete')) for (const serviceId of r.write) {
    await ask('mutation ($input: VariableDeleteInput!) { variableDelete(input: $input) }', { input: { ...where, serviceId, name: r.name } });
    touched.add(serviceId);
  }
  // Railway can answer an error and have written it, or the other way round: what counts is what is there now.
  const now = (await readServices(ask, { RAILWAY_API_TOKEN: '1', RAILWAY_PROJECT_ID: where.projectId, RAILWAY_ENVIRONMENT_ID: where.environmentId })).services;
  for (const [id, vars] of perService) for (const [k, v] of Object.entries(vars)) if (now.find((s) => s.id === id)?.value[k] !== v) throw new Error(`${k} no ha quedado guardada. No se ha desplegado nada`);
  for (const id of touched) await ask('mutation ($serviceId: String!, $environmentId: String!) { serviceInstanceRedeploy(serviceId: $serviceId, environmentId: $environmentId) }', { serviceId: id, environmentId: where.environmentId });
  return touched.size;
}

const TITLES = {
  new: 'Clave nueva (lo hace este script con --change)', delete: 'Se borra: estuvo a la vista y el código ya no la lee (con --change)', database: 'Base de datos: contraseña a la vista. En Railway: Postgres › Database › Config › Regenerate',
  elsewhere: 'A la vista: solo se anula en la web del servicio', hand: 'A la vista: a mano, con docs/runbooks/secrets.md', closed: 'Falta, y eso tiene una función apagada a propósito: no se añade', fine: 'Bien: no está en la historia',
};
export function report(rows) {
  const out = [];
  for (const [k, title] of Object.entries(TITLES)) {
    const these = rows.filter((r) => r.do === k);
    if (!these.length) continue;
    out.push('', `${title}: ${these.length}`);
    if (k === 'fine') { out.push(`  ${these.map((r) => r.name).join(', ')}`); continue; }
    for (const r of these) out.push(`  ${r.name}${r.in.length ? ` (${r.in.join(', ')})` : ''}${r.do === 'new' ? `: ${[r.why, OURS[r.name].says].filter(Boolean).join('; ')}` : r.why ? `: ${r.why}` : ''}${r.copies?.length ? `: copia pegada en ${r.copies.join(', ')}; esas no cambian solas` : ''}`);
  }
  return out.join('\n');
}

async function main() {
  const history = wholeHistory();
  const ask = client(), { where, services } = await readServices(ask);
  const known = new Set([...readFileSync('.env.example', 'utf8').matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
  const strings = [...new Set(services.flatMap((s) => Object.entries(s.value).filter(([k]) => looksSecret(k)).flatMap(([, v]) => searchable(String(v)))))];
  console.log(`${services.length} servicios. Busco ${strings.length} valores en toda la historia…`);
  const rows = plan(services, await inHistory(strings, history), known);
  console.log(report(rows));
  if (!process.argv.includes('--change')) return void console.log('\nNo se ha cambiado nada.');
  const n = await change(ask, where, rows);
  console.log(`\nGuardado. ${n} servicio(s) desplegándose.`);
  const site = process.env.SITE ?? 'https://ledgerchat.org';
  const before = await fetch(`${site}/api/health`).then((r) => r.json()).then((h) => h.replicaId).catch(() => null);
  for (let i = 0; n && i < 60; i++) {
    await new Promise((r) => setTimeout(r, 10_000));
    const h = await fetch(`${site}/api/health?strict=1`).then(async (r) => ({ ok: r.ok, ...(await r.json()) })).catch(() => null);
    if (h?.ok && h.replicaId !== before) return void console.log('La web contesta bien con las claves nuevas. Entra, manda un mensaje y borra el token en Railway.');
  }
  if (n) { console.error('La web no ha confirmado el cambio en 10 minutos. Mira el despliegue en Railway.'); process.exitCode = 1; }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
