/**
 * The emergency folder: the variables of production in one closed file, that two of three people can open and one cannot. It is for the day
 * when Railway, or the operator, is not there (docs/runbooks/carpeta-de-emergencia.md). It never shows a value.
 *
 *   node carpeta.mjs cerrar <new folder>                               reads Railway. Leaves there `cerrada`, to copy, and the three parts
 *   node carpeta.mjs mirar <cerrada>                                   what is inside, by name. It needs no part
 *   node carpeta.mjs comprobar <cerrada>                               with RAILWAY_TOKEN: which names are new or gone. It needs no part
 *   node carpeta.mjs comprobar <cerrada> <part> <part>                 opens it, says whether it is whole and writes nothing. With RAILWAY_TOKEN,
 *                                                                      also which values are not the same now, by name
 *   node carpeta.mjs abrir <cerrada> <part> <part> <new folder>        for each service, a .json and a .env
 *
 * RAILWAY_TOKEN as in scripts/ops/secrets.mjs, which only `cerrar` and `comprobar` need. For the rest this file is enough by itself, with Node
 * and nothing else: a copy of it goes in `cerrada`, with the format explained in LEEME.txt, because the repository may not be there that day.
 *
 * AES-256-GCM under a key made for it alone. The key is the XOR of three random pieces, and each part has two of them: any two parts have the
 * three, and one alone is missing one whole piece, so it says nothing of the key, now or with a quantum computer.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WHAT = 'ledger-chat-carpeta', SHARED = '(compartidas)';
const xor = (...bs) => bs.reduce((a, b) => Buffer.from(a.map((x, i) => x ^ b[i])));
const sha = (...x) => { const h = createHash('sha256'); for (const b of x) h.update(b); return h.digest(); };
/** What goes with the closed box and nobody can change without it being noticed. */
const label = ({ v, made, from, names }) => Buffer.from(JSON.stringify([WHAT, v, made, from, names]));

// ---- A part, to be written on paper: 32 letters and figures that are not taken for one another, in six lines, and each says if it is well copied.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const to32 = (b) => { let n = BigInt(`0x${b.toString('hex')}`), s = ''; for (let i = 0; i < (b.length * 8) / 5; i++) { s = ABC[Number(n & 31n)] + s; n >>= 5n; } return s; };
const from32 = (s) => { let n = 0n; for (const c of s) n = (n << 5n) | BigInt(ABC.indexOf(c)); return Buffer.from(n.toString(16).padStart((s.length * 5) / 4, '0'), 'hex'); };
const check = (n, s) => { const h = sha(`${n}${s}`); return ABC[h[0] & 31] + ABC[h[1] & 31]; };
/** 75 bytes: which part (1), of which folder (4), two pieces of the key (64) and the start of the SHA-256 of all that (6). */
function writePart(i, box, pieces) {
  const body = Buffer.concat([Buffer.from([i + 1]), sha(box).subarray(0, 4), pieces[i], pieces[(i + 1) % 3]]), s = to32(Buffer.concat([body, sha(body).subarray(0, 6)]));
  return [1, 2, 3, 4, 5, 6].map((n) => { const l = s.slice((n - 1) * 20, n * 20); return `${n}  ${l.match(/.{4}/g).join('-')}  ${check(n, l)}`; }).join('\n');
}
function readPart(text, which) {
  // As it may arrive from a paper or from a Windows notepad: UTF-16, small letters, O for 0, spaces for dashes, quotes.
  const lines = new Map();
  for (const l of text.replace(/[\0\uFEFF"'`]/g, '').split(/[\r\n]+/)) {
    const m = /^\s*([1-6])[\s.:)-]+((?:[0-9A-Za-z][ -]*){20})\s*([0-9A-Za-z])\s*([0-9A-Za-z])\s*$/.exec(l); if (!m) continue;
    const plain = (x) => x.replace(/[ -]/g, '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
    if (check(m[1], plain(m[2])) !== plain(m[3] + m[4])) throw new Error(`${which}: la línea ${m[1]} está mal copiada.`);
    lines.set(m[1], plain(m[2]));
  }
  const gone = ['1', '2', '3', '4', '5', '6'].filter((n) => !lines.has(n));
  if (gone.length === 6) throw new Error(`${which} no es una parte: tiene seis líneas, cada una con su número delante.`);
  if (gone.length) throw new Error(`${which}: ${gone.length === 1 ? `falta la línea ${gone[0]}, o está` : `faltan las líneas ${gone.join(', ')}, o están`} mal copiada${gone.length === 1 ? '' : 's'}.`);
  const b = from32(['1', '2', '3', '4', '5', '6'].map((n) => lines.get(n)).join('')), body = b.subarray(0, 69);
  if (!sha(body).subarray(0, 6).equals(b.subarray(69)) || b[0] < 1 || b[0] > 3) throw new Error(`${which} no cuadra: alguna línea está mal copiada o es de otra parte.`);
  return { n: b[0] - 1, box: body.subarray(1, 5), pieces: [body.subarray(5, 37), body.subarray(37, 69)] };
}

// ---- What is not there. Railway does not give a sealed variable to anybody, so a folder without it has to say so.
const nothing = (v) => v === undefined || v === null || String(v).trim() === '' || /^[*•·]+$/.test(String(v).trim()), unsolved = (v) => /\$\{\{/.test(String(v ?? ''));
/** What the operator has to look at, by name. `expected`: the names that production is known to have. */
export function missing(services, expected = []) {
  const all = services.flatMap((s) => [...new Set([...Object.keys(s.raw), ...Object.keys(s.value)])].sort().map((k) => ({ at: `${s.name}: ${k}`, k, v: s.value[k] })));
  return {
    empty: all.filter((x) => nothing(x.v)).map((x) => x.at),
    unsolved: all.filter((x) => !nothing(x.v) && unsolved(x.v)).map((x) => x.at),
    absent: expected.filter((k) => !all.some((x) => x.k === k && !nothing(x.v))),
    services: services.filter((s) => s.name !== SHARED && !Object.keys(s.value).length).map((s) => s.name),
  };
}

/** `services`: [{ name, raw, value }], raw with Railway's references (`${{Postgres.URL}}`) and value with them solved. Gives the file and its three parts, as text. */
export function close(services, from = {}, made = new Date().toISOString()) {
  const inside = services.map((s) => ({ name: s.name, raw: s.raw, value: s.value })).filter((s) => Object.keys({ ...s.raw, ...s.value }).length);
  if (!inside.length) throw new Error('No hay ninguna variable que guardar.');
  const names = inside.map((s) => [s.name, [...new Set([...Object.keys(s.raw), ...Object.keys(s.value)])].sort()]);
  const pieces = [0, 1, 2].map(() => randomBytes(32)), iv = randomBytes(12), head = { v: 1, made, from, names };
  const c = createCipheriv('aes-256-gcm', xor(...pieces), iv, { authTagLength: 16 }); c.setAAD(label(head));
  const box = Buffer.concat([c.update(JSON.stringify(inside)), c.final()]);
  const file = JSON.stringify({ what: WHAT, ...head, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), box: box.toString('base64') }, null, 1);
  return { file, parts: [0, 1, 2].map((i) => writePart(i, box, pieces)) };
}

function readFolder(text) {
  let f; try { f = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { f = null; }
  if (f?.what !== WHAT) throw new Error('Esto no es una carpeta de emergencia.');
  if (f.v !== 1) throw new Error(`Esta carpeta es de otra versión (${f.v}). Usa el programa que va con ella.`);
  return f;
}

/** With two different parts of that same folder. */
export function open(fileText, partTexts) {
  const f = readFolder(fileText), parts = partTexts.map((t, i) => readPart(t, ['La primera parte', 'La segunda parte'][i] ?? 'Una parte')), box = Buffer.from(f.box, 'base64');
  if (new Set(parts.map((p) => p.n)).size < 2) throw new Error('Hacen falta dos partes distintas.');
  const strange = parts.findIndex((p) => !p.box.equals(sha(box).subarray(0, 4)));
  if (strange >= 0) throw new Error(`La parte ${parts[strange].n + 1} es de otra carpeta, o esta carpeta está estropeada.`);
  const pieces = [];
  for (const p of parts) { pieces[p.n] = p.pieces[0]; pieces[(p.n + 1) % 3] = p.pieces[1]; }
  const tag = Buffer.from(f.tag, 'base64');
  try {
    const d = createDecipheriv('aes-256-gcm', xor(...pieces), Buffer.from(f.iv, 'base64'), { authTagLength: 16 }); d.setAAD(label(f)); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(box), d.final()]).toString());
  } catch { throw new Error('La carpeta está estropeada o alguien la ha cambiado.'); }
}

const count = (all) => all.reduce((n, s) => n + new Set([...Object.keys(s.raw), ...Object.keys(s.value)]).size, 0);
/** The names that are not the same now as in the folder, by what they say and by what they come to. What Railway writes by itself does not count. Never a value. */
export function changed(inside, services) {
  const flat = (all) => new Map(all.flatMap((s) => Object.keys({ ...s.raw, ...s.value }).filter((k) => !/^RAILWAY_/.test(k)).map((k) => [`${s.name}: ${k}`, JSON.stringify([s.raw[k] ?? null, s.value[k] ?? null])]))), was = flat(inside), now = flat(services);
  return [...new Set([...was.keys(), ...now.keys()])].filter((k) => was.get(k) !== now.get(k)).sort();
}

/** One line of a .env that Node, dotenv and Next.js read back as it was; null if there is no way that suits all of them. */
export function line(k, v) {
  if (/^[\w./:@%+=,-]*$/.test(v) && v) return `${k}=${v}`;
  if (/[\r$\\]/.test(v)) return null; // Next.js solves the $, and each one reads the \ in its own way.
  return !v.includes("'") ? `${k}='${v}'` : !v.includes('`') ? `${k}=\`${v}\`` : null;
}

const HOW = (from, made) => `LA CARPETA DE EMERGENCIA DE LEDGER CHAT
Hecha el ${made.slice(0, 10)}. Es de: ${[from.project, from.environment].filter(Boolean).join(', ') || 'un proyecto sin nombre'}.

Aquí están, cerradas, las claves de los servidores de Ledger Chat. Se abren con dos de las tres partes, que guardan personas distintas.
Quien la abra lo puede todo en esos servidores. No puede leer los mensajes privados, que no están ahí.

CÓMO SE ABRE

1. En un ordenador de confianza instala Node, versión 22 o más nueva, de nodejs.org. No hace falta internet después, ni el código de Ledger Chat.
2. Si las partes están en papel, copia cada una en un fichero de texto: parte-1.txt, parte-2.txt. Son seis líneas. Da igual en mayúsculas o en
   minúsculas, y el programa dice qué línea está mal copiada.
3. Abre una terminal en esta carpeta y escribe:
     node carpeta.mjs abrir . parte-1.txt parte-2.txt ../abierta
4. En «abierta» hay un .json y un .env por cada servidor. El .json es el que vale siempre. Al acabar, borra «abierta» y las partes copiadas.

QUÉ HACER DESPUÉS
docs/runbooks/continuidad.md y backup.md, en github.com/ledgerchatapp/Ledger-Chat.

SI EL PROGRAMA NO FUNCIONA, ESTO ES LO QUE HACE
Cada parte son seis líneas: su número, veinte signos y dos de comprobación. Los veinte de las seis, seguidos, son 75 bytes en base 32 (los signos,
en orden: ${ABC}). Esos bytes son: 1, qué parte es (1, 2 o 3); 4, el principio del SHA-256 de la caja; 32, el trozo de clave que lleva
su número; 32, el trozo siguiente (después del 3 va el 1); 6, el principio del SHA-256 de los 69 anteriores.
La clave son los tres trozos combinados con XOR. En carpeta.json, box, iv y tag están en base 64: es AES-256-GCM, y los datos asociados son el
JSON, sin espacios, de ["${WHAT}", v, made, from, names]. Dentro hay un JSON: por cada servidor, name, raw (como estaba escrito) y value.
`;
const PAGE = (n, from, made, part) => `Parte ${n} de 3 de la carpeta de emergencia de Ledger Chat (${[from.project, from.environment].filter(Boolean).join(', ')}, ${made.slice(0, 10)}).

Con esta parte sola no se abre nada. Hacen falta dos de las tres, y la carpeta cerrada.
Guárdala donde solo llegues tú, y nunca junto a otra parte ni junto a la carpeta.
Las seis líneas se pueden copiar a mano: cada una dice si está bien.

${part}
`;
const secretFile = (at, text) => writeFileSync(at, text, { mode: 0o600, flag: 'wx' });
/** Never inside a copy of the code: one `git add` and one push would give them to everybody. */
function outsideGit(at) {
  for (let d = path.resolve(at); ; d = path.dirname(d)) {
    if (existsSync(path.join(d, '.git'))) throw new Error(`«${at}» está dentro de una copia del código (${d}), y de ahí podría acabar en GitHub. Elige un sitio fuera.`);
    if (d === path.dirname(d)) return;
  }
}
/** A new folder, that goes away whole if something fails on the way: half of it would look like all of it. */
async function inNew(dir, work) {
  if (existsSync(dir)) throw new Error(`Ya existe ${dir}. No se escribe encima de nada.`);
  outsideGit(dir); mkdirSync(dir, { mode: 0o700 });
  try { return await work(); } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; }
}
/** Also as the Windows notepad and PowerShell may leave it. */
const partFile = (at) => { const b = readFileSync(at); return b.toString(b[0] === 0xff && b[1] === 0xfe ? 'utf16le' : 'utf8'); };
const given = (at) => readFileSync(statSync(at).isDirectory() ? path.join(at, 'carpeta.json') : at, 'utf8');

/** Production as Railway gives it: every service, what they share and the names of the project and of the environment. */
async function railway() {
  const { BY_HAND, OURS, client, readServices } = await import('../ops/secrets.mjs');
  const ask = client(), { where, services } = await readServices(ask);
  const { project } = await ask('query ($id: String!) { project(id: $id) { name services { pageInfo { hasNextPage } } environments { edges { node { id name } } } } }', { id: where.projectId });
  if (project.services?.pageInfo?.hasNextPage) throw new Error('Railway no ha dado todos los servicios. No se ha guardado nada.');
  const [value, raw] = await Promise.all([false, true].map(async (unrendered) => (await ask('query ($projectId: String!, $environmentId: String!, $unrendered: Boolean) { variables(projectId: $projectId, environmentId: $environmentId, unrendered: $unrendered) }', { ...where, unrendered })).variables ?? {}));
  const from = { project: project.name ?? '', environment: project.environments?.edges.find((e) => e.node.id === where.environmentId)?.node.name ?? '' };
  return { from, services: [...services, ...(Object.keys({ ...raw, ...value }).length ? [{ name: SHARED, raw, value }] : [])], expected: ['DATABASE_URL', ...Object.keys(OURS), ...Object.keys(BY_HAND)] };
}
const say = (title, list) => { if (list.length) console.log(`\n${title}\n  ${list.join('\n  ')}`); };

async function main([what, at, ...rest]) {
  if (!at || !['cerrar', 'mirar', 'comprobar', 'abrir'].includes(what)) { console.error('carpeta.mjs cerrar|mirar|comprobar|abrir <carpeta> …  (docs/runbooks/carpeta-de-emergencia.md)'); return 2; }
  const token = process.env.RAILWAY_TOKEN || process.env.RAILWAY_API_TOKEN;

  if (what === 'cerrar') return inNew(at, async () => {
    const { from, services, expected } = await railway(), { file, parts } = close(services, from), { made, names } = JSON.parse(file), shut = path.join(at, 'cerrada');
    mkdirSync(shut, { mode: 0o700 });
    secretFile(path.join(shut, 'carpeta.json'), file); secretFile(path.join(shut, 'LEEME.txt'), HOW(from, made)); copyFileSync(fileURLToPath(import.meta.url), path.join(shut, 'carpeta.mjs'));
    const places = parts.map((p, i) => { const f = path.join(at, `parte-${i + 1}.txt`); secretFile(f, PAGE(i + 1, from, made, p)); return f; });
    // Read back from the disk, with each of the three couples: a folder that nobody has opened is not a folder.
    for (const two of [[0, 1], [1, 2], [0, 2]]) if (changed(open(given(shut), two.map((i) => readFileSync(places[i], 'utf8'))), services).length) throw new Error('No se abre igual que se cerró. No se ha guardado nada.');
    console.log(`De ${from.project || 'un proyecto sin nombre'}, entorno ${from.environment || 'sin nombre'}: ${count(services)} variables de ${names.length} servicios. Abierta y comparada con cada pareja de partes.`);
    const m = missing(services, expected), whole = !Object.values(m).some((l) => l.length) && /^prod/i.test(from.environment);
    if (!/^prod/i.test(from.environment)) console.log('\nATENCIÓN: este entorno no se llama production. ¿Es el token que querías?');
    say('Railway no las ha dado: o no existen, o están selladas. Una sellada no se puede leer, tampoco en su web:', m.absent);
    say('Están vacías o tapadas, y la carpeta no tiene su valor:', m.empty);
    say('Apuntan a otra que no existe:', m.unsolved);
    say('Servicios sin ninguna variable:', m.services);
    if (whole) console.log('\nNo falta ninguna de las que Ledger Chat necesita.');
    else console.log('\nLa carpeta sirve, pero NO está todo. Mira cada una en docs/runbooks/carpeta-de-emergencia.md, «Si falta algo».');
    console.log('\nAhora: copia «cerrada» a dos sitios, lleva cada parte a uno distinto, y borra las partes y el token de este ordenador.');
    return whole ? 0 : 3;
  });

  const text = given(at), f = readFolder(text);
  if (what === 'mirar') {
    console.log(`Cerrada el ${f.made}. Es de ${[f.from.project, f.from.environment].filter(Boolean).join(', ') || 'un proyecto sin nombre'}. Sin dos partes no se puede saber si alguien ha cambiado esta lista.`);
    for (const [s, names] of f.names) console.log(`${s}: ${names.join(', ')}`);
    return 0;
  }
  if (what === 'comprobar' && !rest.length) {
    if (!token) throw new Error('Sin partes hace falta RAILWAY_TOKEN, para comparar los nombres.');
    const flat = (l) => new Set(l.flatMap(([s, names]) => names.filter((n) => !/^RAILWAY_/.test(n)).map((n) => `${s}: ${n}`)));
    const was = flat(f.names), now = flat((await railway()).services.map((s) => [s.name, Object.keys({ ...s.raw, ...s.value })]));
    const fresh = [...now].filter((x) => !was.has(x)).sort(), gone = [...was].filter((x) => !now.has(x)).sort();
    say('Nuevas, que no están en la carpeta. Haz otra:', fresh); say('Ya no están en Railway:', gone);
    if (!fresh.length && !gone.length) console.log('Los nombres son los mismos. Si has cambiado el valor de alguna desde entonces, esto no lo ve: haz otra.');
    return fresh.length || gone.length ? 1 : 0;
  }
  if (rest.length < 2) throw new Error('Hacen falta dos partes.');
  const inside = open(text, rest.slice(0, 2).map(partFile));
  if (what === 'comprobar') {
    console.log(`Se abre y está entera: ${count(inside)} variables de ${inside.length} servicios.`);
    if (!token) return 0;
    const now = changed(inside, (await railway()).services);
    say('No son iguales ahora, haz otra carpeta:', now); if (!now.length) console.log('Railway tiene lo mismo.');
    return now.length ? 1 : 0;
  }
  const dir = rest[2]; if (!dir) throw new Error('Falta la carpeta nueva donde dejarlo.');
  return inNew(dir, () => {
    let only = 0;
    inside.forEach((s, i) => {
      // With its number: two services may have the same name for the disk, and Windows does not tell capitals.
      const name = path.join(dir, `${String(i + 1).padStart(2, '0')}-${s.name.replace(/[^\w-]/g, '_')}`), refs = Object.keys(s.raw).filter((k) => s.raw[k] !== s.value[k]);
      secretFile(`${name}.json`, `${JSON.stringify(s.value, null, 1)}\n`);
      secretFile(`${name}.env`, `${Object.entries(s.value).map(([k, v]) => { const l = line(k, String(v)); if (l === null) only++; return `${refs.includes(k) ? `# En Railway es una referencia: ${String(s.raw[k]).replace(/\s+/g, ' ')}\n` : ''}${l ?? `# ${k}: está en el .json. En un .env cada programa la leería a su manera.`}`; }).join('\n')}\n`);
    });
    console.log(`En ${dir}, por cada servicio, un .json, que vale siempre, y un .env.${only ? ` ${only} solo están en el .json, y el .env lo dice.` : ''}`);
    console.log(process.platform === 'win32' ? 'En Windows las puede leer cualquiera que entre en este ordenador.' : 'Solo las puedes leer tú.', 'Bórralas al acabar.');
    return 0;
  });
}
const same = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };
if (process.argv[1] && same(fileURLToPath(import.meta.url), process.argv[1])) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 1; });
