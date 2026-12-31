#!/usr/bin/env node
/**
 * A server of your own on fly.io, whole, with one order and from your computer:
 *
 *   node selfhost/fly/deploy.mjs --app my-chat [--domain chat.example.org] [--region fra] [--org name] [--operator "…"] [--contact …]
 *   node selfhost/fly/deploy.mjs --app my-chat            after that: a sealed copy, and the version of this folder
 *   node selfhost/fly/deploy.mjs --app my-chat --check    changes nothing: says what there is and whether it answers
 *   … --image <address>                                   an image that is already made, and nothing is built
 *   … --yes                                               for a workflow, where nobody can answer
 *
 * It needs Node.js 22 and `fly` with the session open. It says what it is going to make and what it costs, and does nothing before a yes. It can
 * be cut and run again. It prints no key: the one that opens the copies stays in a file of yours, because without it there are no copies.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { BUILD } from '../../scripts/selfhost/stamp.mjs';
import { settings } from '../setup.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), KEYS = process.env.LEDGERCHAT_KEYS ?? path.join(os.homedir(), 'ledgerchat-keys');
const es = /^es/i.test(process.env.LEDGERCHAT_LANG ?? process.env.LC_ALL ?? process.env.LANG ?? Intl.DateTimeFormat().resolvedOptions().locale), t = (en, sp) => (es ? sp : en);
const option = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1] ?? ''; };
const has = (name) => process.argv.includes(`--${name}`), say = (text = '') => console.log(text);
class Stop extends Error {}
const stop = (en, sp) => { throw new Stop(t(en, sp)); };

/** `fly`, wherever its installer left it. A test puts its own with FLY, as a program of Node.js. */
function findFly() {
  if (process.env.FLY) return [process.execPath, process.env.FLY];
  const own = path.join(os.homedir(), '.fly', 'bin');
  for (const name of ['fly', 'flyctl', path.join(own, 'fly'), path.join(own, 'flyctl')]) if (spawnSync(name, ['version'], { stdio: 'ignore' }).status === 0) return [name];
  return stop('There is no «fly» on this computer: https://fly.io/docs/flyctl/install/', 'No encuentro «fly» en este ordenador: https://fly.io/docs/flyctl/install/');
}
let command;
/** What it answers. Its complaints go to the screen, and what it prints does not: `storage create` prints the keys of the copies. */
function ask(args, { input, quiet } = {}) {
  const r = spawnSync(command[0], [...command.slice(1), ...args], { encoding: 'utf8', input: input ?? '', stdio: ['pipe', 'pipe', quiet ? 'pipe' : 'inherit'], maxBuffer: 1 << 26 });
  return { ok: r.status === 0, out: r.stdout ?? '' };
}
function must(args, o) {
  const r = ask(args, o);
  if (!r.ok) stop(`fly ${args.slice(0, 2).join(' ')} did not work: fly.io says why above. Run the same order again: it goes on from there.`, `No ha funcionado «fly ${args.slice(0, 2).join(' ')}»: arriba está lo que dice fly.io. Repite la misma orden: sigue donde estaba.`);
  return r.out;
}
const show = (args) => spawnSync(command[0], [...command.slice(1), ...args], { stdio: 'inherit' }).status === 0;
function json(args) {
  try { return JSON.parse(must([...args, '--json'])) ?? []; } catch (e) { if (e instanceof Stop) throw e; return stop('fly.io answered something else: «fly version upgrade».', 'fly.io ha contestado otra cosa: «fly version upgrade».'); }
}
/** Its answers write the same names with capitals in some places and without them in others. */
const get = (o, ...names) => names.reduce((v, n) => v?.[Object.keys(v).find((k) => k.toLowerCase() === n) ?? n], o);
const answers = async (at) => { try { return (await (await fetch(`${at}/api/health`, { signal: AbortSignal.timeout(15_000) })).json()).ok === true; } catch { return false; } };

async function main() {
  const app = option('app');
  if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(app ?? '')) stop('Say how it is called on fly.io: --app my-chat', 'Di cómo se llama en fly.io: --app mi-chat');
  if (/^ledgerchat-(wire|xmtp|app)$/.test(app)) stop(`${app} is of ledgerchat.org: this is for another server.`, `${app} es de ledgerchat.org: esto es para otro servidor.`);
  command = findFly();
  if (!ask(['auth', 'whoami'], { quiet: true }).ok) stop('Open the session with «fly auth login» and repeat.', 'Abre la sesión con «fly auth login» y repite.');
  const there = json(['apps', 'list']).find((a) => get(a, 'name') === app), org = option('org') ?? get(there, 'organization', 'slug') ?? 'personal';
  const secrets = () => new Set(json(['secrets', 'list', '-a', app]).map((s) => get(s, 'name')));
  const have = there ? secrets() : new Set(), note = path.join(KEYS, `${app}.json`), kept = fs.existsSync(note) ? JSON.parse(fs.readFileSync(note, 'utf8')) : {};
  const domain = option('domain') ?? kept.domain ?? `${app}.fly.dev`, at = process.env.SELFHOST_AT ?? `https://${domain}`;
  if (kept.domain && kept.domain !== domain) stop(`This server is ${kept.domain}. The passkeys of its people are of that name and would open nothing at another.`, `Este servidor es ${kept.domain}. Las llaves de su gente son de ese nombre y no abrirían nada en otro.`);
  if (there && !kept.key && have.has('VAULT_KEY')) stop(`${app} was made from another computer: bring ${note} from there, or give the copies a new key.`, `${app} se hizo desde otro ordenador: trae de allí ${note}.`);
  const ips = there ? json(['ips', 'list', '-a', app]) : [], four = ips.some((i) => get(i, 'type') === 'v4'), six = ips.some((i) => get(i, 'type') === 'v6'), disk = there && json(['volumes', 'list', '-a', app]).length > 0;

  say(`fly.io · ${org} · ${app} · ${at}`);
  const mark = (v) => t(v ? 'there' : 'not there', v ? 'está' : 'no está');
  say(t(`  App: ${mark(there)}. Disk: ${mark(disk)}. Address of its own: ${mark(four)}. Copies outside: ${mark(have.has('BUCKET_NAME'))}`, `  Aplicación: ${mark(there)}. Disco: ${mark(disk)}. Dirección propia: ${mark(four)}. Copias fuera: ${mark(have.has('BUCKET_NAME'))}`));
  if (has('check')) { say(t(`  The server: ${await answers(at) ? 'answers' : 'does not answer'}`, `  El servidor: ${await answers(at) ? 'contesta' : 'no contesta'}`)); return; }

  const said = settings({ domain, mode: 'behind', operator: option('operator') ?? kept.operator, contact: option('contact') ?? kept.contact });
  if (!disk || !four) {
    say(t(`
It is going to make what is missing. A month, with the prices of December 2026 and before taxes:
  · A machine of 2 GB, always on: some 13.4 $.
  · A disk of 10 GB: 1.5 $. It grows by itself with the files of the people, up to 50 GB (7.5 $).
  · An IPv4 address of its own, which calls need: 2 $.
  · A place apart for the sealed copies: free up to 5 GB, and then some cents for each GB.
  In all, some 17 $. What goes out to the internet is paid apart.
Its name, ${domain}, cannot be changed later: the passkeys of its people will be of that name.`, `
Voy a crear lo que falta. Al mes, con precios de diciembre de 2026 y sin impuestos:
  · Una máquina de 2 GB, siempre encendida: unos 13,4 $.
  · Un disco de 10 GB: 1,5 $. Crece solo con los archivos de la gente, hasta 50 GB (7,5 $).
  · Una dirección IPv4 propia, que hace falta para las llamadas: 2 $.
  · Un sitio aparte para las copias selladas: gratis hasta 5 GB, y luego unos céntimos por GB.
  En total, unos 17 $. El tráfico de salida se paga aparte.
Su nombre, ${domain}, no se puede cambiar después: las llaves de su gente serán de ese nombre.`));
  } else say(t('\nEverything is made. A copy, and then the version of this folder. Nobody can enter for some seconds. It adds no cost.', '\nTodo está creado. Hago una copia y pongo la versión de esta carpeta. Unos segundos sin poder entrar. No añade coste.'));
  if (!has('yes')) {
    const line = readline.createInterface({ input: process.stdin, output: process.stdout }), answer = await line.question(t('\nWrite YES to go on: ', '\nEscribe SI para seguir: ')); line.close();
    if (!/^(yes|s[ií])$/i.test(answer.trim())) { say(t('Nothing was done.', 'No he hecho nada.')); return; }
  }

  if (!there) must(['apps', 'create', app, '--org', org]);
  // What opens the copies, first here and then there: a server that is lost comes back from them, and only with it.
  if (!kept.key) { fs.mkdirSync(KEYS, { recursive: true, mode: 0o700 }); kept.key = randomBytes(32).toString('base64url'); }
  fs.writeFileSync(`${note}.new`, JSON.stringify({ app, domain, operator: said.OPERATOR, contact: said.CONTACT, key: kept.key }, null, 2), { mode: 0o600 }); fs.renameSync(`${note}.new`, note);
  const give = { DOMAIN: domain, OPERATOR: said.OPERATOR, CONTACT: said.CONTACT, VAULT_KEY: kept.key };
  if (!have.has('VAULT_KEY') || option('operator') !== undefined || option('contact') !== undefined) must(['secrets', 'import', '-a', app, '--stage'], { input: Object.entries(give).filter(([, v]) => v).map(([k, v]) => `${k}='${v}'\n`).join('') });
  if (!have.has('BUCKET_NAME')) must(['storage', 'create', '--name', `${app}-copies-${randomBytes(3).toString('hex')}`, '--org', org, '--app', app, '--yes']);
  if (!four) must(['ips', 'allocate-v4', '--yes', '-a', app]);
  if (!six) must(['ips', 'allocate-v6', '-a', app]);
  if (domain !== `${app}.fly.dev` && !json(['certs', 'list', '-a', app]).some((c) => (get(c, 'hostname') ?? get(c, 'clientstatus', 'hostname')) === domain)) must(['certs', 'add', domain, '-a', app]);
  // Of a server that is working, a copy of this moment. If it cannot be made, nothing is touched.
  if (disk && await answers(at) && !show(['ssh', 'console', '-a', app, '-C', 'ledgerchat backup'])) stop('The copy could not be made, and nothing was changed.', 'No se ha podido hacer la copia, y no he cambiado nada.');
  const image = option('image'), built = Object.entries({ ...BUILD, NEXT_OUTPUT_STANDALONE: 'true' }).flatMap(([k, v]) => ['--build-arg', `${k}=${v}`]);
  if (!image) say(t('\nIt is built on fly.io. The first time, some twenty minutes.', '\nSe compila en fly.io. La primera vez, unos veinte minutos.'));
  const done = show(['deploy', root, '--config', path.join(root, 'selfhost/fly/fly.toml'), '-a', app, '--primary-region', option('region') ?? kept.region ?? 'fra', '--ha=false', '--wait-timeout', '15m', ...(image ? ['--image', image] : ['--dockerfile', path.join(root, 'Dockerfile'), '--build-target', 'selfhost-one', '--remote-only', ...built])]);
  if (!done) stop(`fly.io could not put it in place: fly logs -a ${app}`, `fly.io no ha podido ponerlo: fly logs -a ${app}`);
  if (domain !== `${app}.fly.dev`) {
    const of = (type) => get(json(['ips', 'list', '-a', app]).find((i) => get(i, 'type') === type), 'address');
    say(t(`\nIn the DNS of ${domain}:   A ${of('v4')}   AAAA ${of('v6')}`, `\nEn el DNS de ${domain}:   A ${of('v4')}   AAAA ${of('v6')}`));
  }
  let up = false; for (let i = 0; i < Number(process.env.SELFHOST_TRIES ?? 20) && !(up = await answers(at)); i++) await new Promise((ok) => { setTimeout(ok, 3_000); });
  say(up ? t(`\nIt answers: ${at}`, `\nContesta: ${at}`) : t(`\nIt is in place, and ${at} does not answer yet. If the name is yours, first its DNS: then --check.`, `\nEstá puesto, y ${at} aún no contesta. Si el nombre es tuyo, primero su DNS: después, --check.`));
  if (!disk) { say(t('\nThis link opens the first account, yours. It is good once, for a day:', '\nEste enlace abre la primera cuenta, la tuya. Vale una vez y un día:')); show(['ssh', 'console', '-a', app, '-C', 'ledgerchat invite 1 1']); }
  say(t(`\nThe key of the copies is in ${note}. Keep it also somewhere else: without it nobody can open them.`, `\nLa llave de las copias está en ${note}. Guárdala también en otro sitio: sin ella no las abre nadie.`));
}

main().catch((e) => { console.error(e instanceof Stop ? `\n${e.message}` : e); process.exitCode = 1; });
