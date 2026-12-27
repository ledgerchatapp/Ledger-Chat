#!/usr/bin/env node
// Audit scoreboard. No dependencies. It decides whether a session may close; the agent does not.
//   node scripts/audit/tablero.mjs iniciar <prog> <prompt.md>   seeds one row per table line that starts with an ID
//   node scripts/audit/tablero.mjs latido  <prog> [note]        at least every 20 minutes while working
//   node scripts/audit/tablero.mjs marca   <prog> <ID> <estado> [--prueba c] [--salida f] [--control t] [--segunda t] [--pr n] [--motivo t] [--privado t]
//   node scripts/audit/tablero.mjs ver     <prog> [bloque]
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const [cmd, prog, ...rest] = process.argv.slice(2);
const HOURS = Number(process.env.TABLERO_HORAS || 10);
const GAP_MIN = 45; // a longer silence is a pause (usage limit, closed laptop) and does not count
const STATES = ['pendiente', 'en-curso', 'probado', 'fallo', 'arreglado', 'bloqueado', 'no-aplica'];
const die = (m) => { console.error('ERROR: ' + m); process.exit(2); };
if (!/^[a-z][a-z0-9-]{1,20}$/.test(prog || '')) die('usage: tablero.mjs iniciar|latido|marca|ver <prog> ...');

const dir = `docs/audit/TABLERO_${prog.toUpperCase()}`;
const file = `${dir}/MATRIZ.jsonl`;
const clock = `${dir}/RELOJ.txt`;
const secretDir = '.auditoria-privada'; // git does not see it
const secrets = `${secretDir}/${prog}.jsonl`;
const load = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : die(`no matrix: run "iniciar ${prog} <prompt.md>" first`));
const save = (rows) => writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const beat = (note = '') => appendFileSync(clock, `${new Date().toISOString()} ${note.replace(/\s+/g, ' ').trim()}\n`);

function seed(prompt) {
  const out = [];
  let block = '';
  for (const line of readFileSync(prompt, 'utf8').split('\n')) {
    const h = /^##+ (?:[\d.]+ )?(Bloque .+)$/.exec(line);
    if (h) block = h[1].trim();
    const cells = line.startsWith('|') ? line.split('|').slice(1, -1).map((c) => c.trim()) : [];
    const id = /^\**([A-Z]{1,3}\d{0,2}-\d{2,3})\**$/.exec(cells[0] || '')?.[1];
    if (id && cells.length >= 4 && /^[CAMB]$/.test(cells.at(-1))) out.push({ id, bloque: block, que: cells[1].slice(0, 200), g: cells.at(-1), estado: 'pendiente' });
  }
  return out;
}

/** Why a row does not count, or null. */
function problem(r) {
  if (!STATES.includes(r.estado)) return 'unknown state';
  if (r.estado === 'probado' || r.estado === 'arreglado') {
    if (!r.prueba) return 'no command';
    if (!r.salida || !existsSync(r.salida) || statSync(r.salida).size === 0) return 'the output file is missing or empty';
    if (!r.control) return 'no negative control';
    if (r.g === 'C' && !r.segunda) return 'critical row without a second reader';
    if (r.estado === 'arreglado' && !r.pr) return 'fixed without a PR';
  }
  if ((r.estado === 'bloqueado' || r.estado === 'no-aplica') && (r.motivo || '').length < 15) return 'no reason';
  return null;
}

function activeMinutes() {
  const t = existsSync(clock) ? readFileSync(clock, 'utf8').split('\n').filter(Boolean).map((l) => Date.parse(l.split(' ')[0])).filter(Number.isFinite) : [];
  let ms = 0;
  for (let i = 1; i < t.length; i++) { const d = t[i] - t[i - 1]; if (d > 0 && d <= GAP_MIN * 60_000) ms += d; }
  return ms / 60_000;
}

if (cmd === 'iniciar') {
  if (!rest[0] || !existsSync(rest[0])) die('the prompt file does not exist');
  const seeded = seed(rest[0]);
  const dup = seeded.map((r) => r.id).filter((x, i, a) => a.indexOf(x) !== i);
  if (dup.length) die('repeated IDs in the prompt: ' + dup.join(', '));
  if (!seeded.length) die('no rows found in the prompt');
  mkdirSync(`${dir}/salidas`, { recursive: true });
  const old = existsSync(file) ? load() : [];
  const have = new Set(old.map((r) => r.id));
  const fresh = seeded.filter((r) => !have.has(r.id));
  save([...old, ...fresh]);
  mkdirSync(secretDir, { recursive: true });
  const ex = '.git/info/exclude';
  if (existsSync('.git/info') && !(existsSync(ex) && readFileSync(ex, 'utf8').includes(secretDir))) appendFileSync(ex, `\n${secretDir}/\n`);
  beat('iniciar');
  console.log(`${seeded.length} rows in the prompt, ${fresh.length} new, ${old.length} kept.`);
} else if (cmd === 'latido') {
  load(); beat(rest.join(' '));
  console.log(`beat · ${(activeMinutes() / 60).toFixed(2)} h of work`);
} else if (cmd === 'marca') {
  const [id, estado, ...flags] = rest;
  const rows = load();
  const r = rows.find((x) => x.id === id) || die(`unknown ID ${id}`);
  if (!STATES.includes(estado)) die('state must be one of ' + STATES.join(', '));
  const f = {};
  for (let i = 0; i < flags.length; i += 2) {
    if (!/^--(prueba|salida|control|segunda|pr|motivo|privado)$/.test(flags[i]) || !flags[i + 1]) die('bad flag ' + flags[i]);
    f[flags[i].slice(2)] = flags[i + 1];
  }
  if (estado === 'fallo' && /[CA]/.test(r.g)) die('a critical or high failure is not published before its fix: use "en-curso --privado <detail>" and tell the operator in the chat');
  if (f.privado) { mkdirSync(secretDir, { recursive: true }); appendFileSync(secrets, JSON.stringify({ id, at: new Date().toISOString(), detalle: f.privado }) + '\n'); delete f.privado; } // never in the public matrix
  const next = { ...r, ...f, estado, at: new Date().toISOString() };
  const why = problem(next);
  if (why) die(`${id}: ${why}`);
  Object.assign(r, next); save(rows); beat(`${id} ${estado}`);
  console.log(`${id} → ${estado}`);
} else if (cmd === 'ver') {
  const rows = load();
  const list = [...new Set(rows.map((r) => r.bloque))];
  const count = (rs, s) => rs.filter((r) => r.estado === s).length;
  const bad = rows.map((r) => [r.id, problem(r)]).filter(([, p]) => p);
  console.log(['Bloque'.padEnd(46), 'filas', 'pend', 'curso', 'prob', 'fallo', 'arreg', 'bloq', 'n/a'].join('  '));
  for (const b of list) {
    const rs = rows.filter((r) => r.bloque === b);
    console.log([b.slice(0, 46).padEnd(46), String(rs.length).padStart(5), ...STATES.map((s) => String(count(rs, s)).padStart(4))].join('  '));
  }
  const open = rows.filter((r) => r.estado === 'pendiente');
  const told = new Set(existsSync(secrets) ? readFileSync(secrets, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
  const reserved = rows.filter((r) => told.has(r.id) && r.estado === 'en-curso');
  const running = rows.filter((r) => r.estado === 'en-curso' && !told.has(r.id));
  const useOf = {};
  for (const r of rows) if (r.salida) useOf[r.salida] = (useOf[r.salida] || 0) + 1;
  const reused = Object.entries(useOf).filter(([, n]) => n > 12);
  const h = activeMinutes() / 60;
  if (rest[0]) for (const r of rows.filter((x) => x.bloque.includes(rest[0]))) console.log(`${r.id.padEnd(7)} ${r.g} ${r.estado.padEnd(10)} ${r.que.slice(0, 110)}`);
  console.log(`\nHoras de trabajo: ${h.toFixed(2)} de ${HOURS} · Filas: ${rows.length} · Pendientes: ${open.length} · En curso: ${running.length} · Reservadas para el operador: ${reserved.length}`);
  if (bad.length) console.log('Filas que no valen: ' + bad.map(([i, p]) => `${i} (${p})`).join('; '));
  if (reused.length) console.log('Una misma salida sirve a demasiadas filas: ' + reused.map(([s, n]) => `${s} ×${n}`).join('; '));
  if (open.length) console.log('Siguientes: ' + [...open].sort((a, b) => 'CAMB'.indexOf(a.g) - 'CAMB'.indexOf(b.g)).slice(0, 12).map((r) => `${r.id}(${r.g})`).join(' '));
  const clean = !open.length && !running.length && !bad.length && !reused.length;
  if (h < HOURS) console.log(clean ? 'VEREDICTO: SEGUIR (tabla completa: pasa a la vuelta siguiente)' : 'VEREDICTO: SEGUIR');
  else console.log(clean && !reserved.length ? 'VEREDICTO: CERRAR' : 'VEREDICTO: CERRAR CON PENDIENTES');
} else die('unknown command');
