/**
 * The emergency folder: every variable of production in one closed file, that two of three people can open and one cannot. It is for
 * the day when Railway, or the operator, is not there (docs/runbooks/carpeta-de-emergencia.md). It never shows a value.
 *
 *   node scripts/soberania/carpeta.mjs cerrar <file>                          reads Railway and writes the file and its three parts
 *   node scripts/soberania/carpeta.mjs mirar <file>                           what is inside, by name. It needs no part
 *   node scripts/soberania/carpeta.mjs comprobar <file> <part> <part>         opens it, says whether it is whole, and writes nothing. With
 *                                                                             RAILWAY_TOKEN, also which names have changed since
 *   node scripts/soberania/carpeta.mjs abrir <file> <part> <part> <new folder>  one .env for each service, that only you can read
 *
 * RAILWAY_TOKEN as in scripts/ops/secrets.mjs. Delete it when you finish.
 *
 * The file is AES-256-GCM under a key made for it alone. The key is the XOR of three random pieces, and each part has two of them: any two
 * parts have the three, and one alone is missing one whole piece, so it says nothing of the key, now or with a quantum computer.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BY_HAND, client, readServices } from '../ops/secrets.mjs';

const WHAT = 'ledger-chat-carpeta', PART = 'hl-parte';
const xor = (...bs) => bs.reduce((a, b) => Buffer.from(a.map((x, i) => x ^ b[i])));
const sum = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
/** What goes with the closed box and nobody can change without it being noticed. */
const label = ({ v, made, names }) => Buffer.from(JSON.stringify([WHAT, v, made, names]));

/** `services`: [{ name, raw, value }], raw with Railway's references (`${{Postgres.URL}}`) and value with them solved. Gives the file and its three parts, as text. */
export function close(services, made = new Date().toISOString()) {
  const inside = services.filter((s) => Object.keys(s.raw).length).map((s) => ({ name: s.name, raw: s.raw, value: s.value ?? s.raw }));
  if (!inside.length) throw new Error('No hay ninguna variable que guardar.');
  const names = Object.fromEntries(inside.map((s) => [s.name, Object.keys(s.raw).sort()]));
  const pieces = [0, 1, 2].map(() => randomBytes(32)), iv = randomBytes(12), head = { v: 1, made, names };
  const c = createCipheriv('aes-256-gcm', xor(...pieces), iv); c.setAAD(label(head));
  const box = Buffer.concat([c.update(JSON.stringify(inside)), c.final()]);
  const file = JSON.stringify({ what: WHAT, ...head, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), box: box.toString('base64') }, null, 1);
  const parts = [0, 1, 2].map((i) => { const body = [PART, 1, sum(box), i + 1, Buffer.concat([pieces[i], pieces[(i + 1) % 3]]).toString('base64url')].join('.'); return `${body}.${sum(body)}`; });
  return { file, parts };
}

function readFolder(text) {
  let f; try { f = JSON.parse(text); } catch { f = null; }
  if (f?.what !== WHAT) throw new Error('Este fichero no es una carpeta de emergencia.');
  if (f.v !== 1) throw new Error(`Esta carpeta es de otra versión (${f.v}). Usa el programa de cuando se hizo.`);
  return f;
}
function readPart(text) {
  const line = text.split('\n').map((l) => l.trim()).find((l) => l.startsWith(`${PART}.`)), [name, v, box, n, body, check] = (line ?? '').split('.');
  if (name !== PART || v !== '1' || !/^[123]$/.test(n) || sum([name, v, box, n, body].join('.')) !== check) throw new Error('Una de las partes está mal copiada o no es una parte.');
  const b = Buffer.from(body, 'base64url');
  return { box, n: Number(n) - 1, pieces: [b.subarray(0, 32), b.subarray(32, 64)] };
}

/** With two different parts of that same folder. */
export function open(fileText, partTexts) {
  const f = readFolder(fileText), parts = partTexts.map(readPart), box = Buffer.from(f.box, 'base64');
  if (new Set(parts.map((p) => p.n)).size < 2) throw new Error('Hacen falta dos partes distintas.');
  if (parts.some((p) => p.box !== sum(box))) throw new Error('Alguna parte es de otra carpeta, o la carpeta está estropeada.');
  const pieces = [];
  for (const p of parts) { pieces[p.n] = p.pieces[0]; pieces[(p.n + 1) % 3] = p.pieces[1]; }
  const d = createDecipheriv('aes-256-gcm', xor(...pieces), Buffer.from(f.iv, 'base64')); d.setAAD(label(f)); d.setAuthTag(Buffer.from(f.tag, 'base64'));
  try { return JSON.parse(Buffer.concat([d.update(box), d.final()]).toString()); } catch { throw new Error('La carpeta está estropeada o alguien la ha cambiado.'); }
}

/** The names that are not the same now as in the folder. Never a value. */
export function changed(inside, services) {
  const flat = (all) => new Map(all.flatMap((s) => Object.entries(s.raw).map(([k, v]) => [`${s.name}: ${k}`, String(v)]))), was = flat(inside), now = flat(services);
  return [...new Set([...was.keys(), ...now.keys()])].filter((k) => was.get(k) !== now.get(k)).sort();
}

const PAGE = (n, name, made) => `Parte ${n} de 3 de la carpeta de emergencia de Ledger Chat (${name}, ${made.slice(0, 10)}).

Con esta parte sola no se abre nada. Hacen falta dos de las tres, y el fichero.
Guárdala donde solo llegues tú, y nunca junto a otra parte ni junto al fichero.
Cómo se usa: docs/runbooks/carpeta-de-emergencia.md, en github.com/ledgerchatapp/Ledger-Chat.

`;
const secretFile = (at, text) => writeFileSync(at, text, { mode: 0o600, flag: 'wx' });

async function main([what, file, ...rest]) {
  if (!file || !['cerrar', 'mirar', 'comprobar', 'abrir'].includes(what)) { console.error('carpeta.mjs cerrar|mirar|comprobar|abrir <fichero> …  (docs/runbooks/carpeta-de-emergencia.md)'); return 2; }
  if (what === 'cerrar') {
    const places = [file, ...[1, 2, 3].map((n) => `${file}.parte-${n}.txt`)], there = places.find((p) => existsSync(p));
    if (there) throw new Error(`Ya existe ${there}. No se escribe encima de nada.`);
    const { services } = await readServices(client()), { file: text, parts } = close(services), made = JSON.parse(text).made;
    secretFile(file, text); parts.forEach((p, i) => secretFile(places[i + 1], `${PAGE(i + 1, path.basename(file), made)}${p}\n`));
    // Read back from the disk, with each of the three couples: a folder that nobody has opened is not a folder.
    for (const [a, b] of [[1, 2], [2, 3], [1, 3]]) if (changed(open(readFileSync(file, 'utf8'), [a, b].map((n) => readFileSync(places[n], 'utf8'))), services).length) throw new Error('No se abre igual que se cerró. No la uses.');
    const have = new Set(services.flatMap((s) => Object.keys(s.raw))), lost = Object.keys(BY_HAND).filter((n) => !have.has(n));
    console.log(`Guardadas ${have.size} variables de ${services.length} servicios en ${file}. Abierta y comparada con cada pareja de partes.`);
    if (lost.length) console.log(`No están en Railway, así que tampoco aquí: ${lost.join(', ')}.`);
    console.log('Ahora: cada parte a un sitio distinto, el fichero a dos, y borra las partes y el token de este ordenador.');
    return 0;
  }
  const text = readFileSync(file, 'utf8');
  if (what === 'mirar') { const f = readFolder(text); console.log(`Cerrada el ${f.made}`); for (const [s, names] of Object.entries(f.names)) console.log(`${s}: ${names.join(', ')}`); return 0; }
  const inside = open(text, rest.slice(0, 2).map((p) => readFileSync(p, 'utf8')));
  if (what === 'comprobar') {
    console.log(`Se abre y está entera: ${inside.reduce((n, s) => n + Object.keys(s.raw).length, 0)} variables de ${inside.length} servicios.`);
    if (!process.env.RAILWAY_TOKEN && !process.env.RAILWAY_API_TOKEN) return 0;
    const now = changed(inside, (await readServices(client())).services);
    console.log(now.length ? `Han cambiado desde entonces, haz una nueva:\n  ${now.join('\n  ')}` : 'Railway tiene lo mismo.');
    return now.length ? 1 : 0;
  }
  const dir = rest[2]; if (!dir) throw new Error('Falta la carpeta nueva donde dejarlo.');
  mkdirSync(dir, { mode: 0o700 });
  for (const s of inside) secretFile(path.join(dir, `${s.name.replace(/[^\w.-]/g, '_')}.env`), `${Object.entries(s.value).map(([k, v]) => `${s.raw[k] !== v && s.raw[k] !== undefined ? `# En Railway es una referencia: ${s.raw[k]}\n` : ''}${k}=${JSON.stringify(String(v))}`).join('\n')}\n`);
  console.log(`Un .env por servicio en ${dir}, que solo tú puedes leer. Bórralos al acabar.`);
  return 0;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 1; });
