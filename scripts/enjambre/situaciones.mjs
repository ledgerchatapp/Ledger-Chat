#!/usr/bin/env node
/**
 * The situations of the swarm (docs/plan/PROMPT_ENJAMBRE.md, Part 4). There are 331,914,240 of them; almost every failure
 * comes from two or three circumstances together, so this makes a short list of sessions that holds every pair, or every triple.
 *
 *   node scripts/enjambre/situaciones.mjs [--fuerza 2|3] [--semilla 1] [--cadena] [--salida file.jsonl]
 *   node scripts/enjambre/situaciones.mjs --comprobar file.jsonl [--fuerza 2|3] [--cadena]
 *
 * The functions come from lib/landing/capabilities.ts, so a new one enters by itself. With the same seed, the same list.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** If one of these fails, the rest does not matter. */
export const CADENA = ['passkey', 'messages', 'devices', 'backup', 'username'];

export function funciones(text = readFileSync(join(ROOT, 'lib/landing/capabilities.ts'), 'utf8')) {
  const ids = [...text.matchAll(/^\s*\{ id: '([a-z-]+)', group:/gm)].map((m) => m[1]);
  if (ids.length < 10) throw new Error('lib/landing/capabilities.ts no longer has one row per function: change how it is read');
  return ids;
}

export function dimensiones({ cadena = false } = {}) {
  const all = funciones();
  if (cadena) for (const id of CADENA) if (!all.includes(id)) throw new Error(`${id} is not in lib/landing/capabilities.ts`);
  return {
    funcion: cadena ? CADENA : all,
    aparato: ['chromium', 'firefox', 'webkit', 'chromium-360', 'chromium-390', 'webkit-390', 'android-twa', 'tableta'],
    red: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'sin-red', 'cambia-a-mitad'],
    idioma: ['es', 'en', 'ru', 'de', 'zh', 'ro', 'ar'],
    viene: ['cuenta-nueva', 'vuelve-a-los-8-dias', 'almacenamiento-borrado', 'segundo-dispositivo', 'historial-antiguo', 'sesion-caducada', 'dos-pestanas', 'disco-casi-lleno'],
    con: ['desconocido', 'contacto-nuevo', 'conversacion-larga', 'bloqueado', 'grupo-de-3', 'grupo-de-50', 'comunidad-privada', 'comunidad-publica'],
    maneja: ['lector-de-pantalla', 'solo-teclado', 'letra-200', 'contraste-alto', 'una-mano', 'menos-movimiento', 'nada-especial'],
    hace: ['con-prisa', 'desconfia', 'no-lee', 'se-equivoca', 'lo-dejan-a-medias', 'vuelve-atras', 'lo-hace-dos-veces'],
    pasa: ['nada', 'cierre-forzado', 'pestana-dormida', 'app-actualizada', 'reloj-mal', 'avisos-bloqueados'],
  };
}

/** mulberry32: small, and the same everywhere. */
export function azar(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const groups = (n, k, from = 0) => (k === 0 ? [[]] : Array.from({ length: n - from }, (_, i) => i + from).flatMap((i) => groups(n, k - 1, i + 1).map((g) => [i, ...g])));

/** What is still to be covered: for each group of dimensions, one mark for each combination of its values. */
function pending(sizes, k) {
  return groups(sizes.length, k).map((dims) => {
    const total = dims.reduce((a, d) => a * sizes[d], 1);
    return { dims, open: new Uint8Array(total).fill(1), left: total, next: 0 };
  });
}
const place = (g, row, sizes) => g.dims.reduce((a, d) => a * sizes[d] + row[d], 0);

/** Greedy: each row starts from one combination nobody has yet, and every other value is the one that adds most. */
export function cubrir(sizes, k, seed) {
  const rnd = azar(seed), todo = pending(sizes, k), rows = [], tries = k === 2 ? 30 : 4;
  const of = sizes.map((_, d) => todo.filter((g) => g.dims.includes(d)));
  const one = () => {
    const most = Math.max(...todo.map((g) => g.left)), rich = todo.filter((g) => g.left >= most * 0.8);
    const g = rich[Math.floor(rnd() * rich.length)], from = Math.floor(rnd() * g.open.length);
    let at = from;
    while (!g.open[at]) at = (at + 1) % g.open.length;
    const row = new Array(sizes.length).fill(-1);
    for (const d of [...g.dims].reverse()) { row[d] = at % sizes[d]; at = Math.floor(at / sizes[d]); }
    const rest = sizes.map((_, d) => d).filter((d) => row[d] < 0);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    for (const d of rest) {
      const gain = new Array(sizes[d]).fill(0);
      for (const h of of[d]) if (h.left && h.dims.every((e) => e === d || row[e] >= 0)) for (let v = 0; v < sizes[d]; v++) { row[d] = v; gain[v] += h.open[place(h, row, sizes)]; }
      const top = Math.max(...gain), best = gain.flatMap((x, v) => (x === top ? [v] : []));
      row[d] = best[Math.floor(rnd() * best.length)];
    }
    return row;
  };
  while (todo.some((g) => g.left)) {
    let best = null, most = -1;
    for (let i = 0; i < tries; i++) { const row = one(), adds = todo.reduce((a, g) => a + (g.left ? g.open[place(g, row, sizes)] : 0), 0); if (adds > most) { most = adds; best = row; } }
    for (const g of todo) { const p = place(g, best, sizes); if (g.open[p]) { g.open[p] = 0; g.left--; } }
    rows.push(best);
  }
  return rows;
}

/** Which combinations a list does not hold. It does not trust the generator: it counts again from the file. */
export function faltan(rows, dims, k) {
  const names = Object.keys(dims), sizes = names.map((n) => dims[n].length), todo = pending(sizes, k);
  for (const r of rows) {
    const row = names.map((n) => dims[n].indexOf(r[n]));
    const bad = row.indexOf(-1);
    if (bad >= 0) throw new Error(`${r.id ?? '?'}: "${r[names[bad]]}" is not a value of ${names[bad]}`);
    for (const g of todo) { const p = place(g, row, sizes); if (g.open[p]) { g.open[p] = 0; g.left--; } }
  }
  const out = [];
  for (const g of todo) g.open.forEach((o, at) => {
    if (!o) return;
    const what = {}; let rest = at;
    for (const d of [...g.dims].reverse()) { what[names[d]] = dims[names[d]][rest % sizes[d]]; rest = Math.floor(rest / sizes[d]); }
    out.push(what);
  });
  return { faltan: out, combinaciones: todo.reduce((a, g) => a + g.open.length, 0) };
}

/** What cannot be tried here, and with what it is tried instead. The session says so. */
export function honesta(s) {
  const notas = [];
  if (s.funcion === 'nearby') notas.push('Bluetooth solo existe en la app de Android: aquí se mira la pantalla que lo explica');
  if (['payments', 'request', 'wallet', 'agreements'].includes(s.funcion)) notas.push('Con datos de ejemplo (/chat?e2e=payments): se prueba la pantalla, no el pago');
  if (s.funcion === 'screen' && /390|360|twa|tableta/.test(s.aparato)) notas.push('Un móvil simulado no comparte pantalla: se mira lo que la app dice de ello');
  if (/390|360|twa|tableta/.test(s.aparato)) notas.push('Es un navegador con esa medida, no un aparato');
  return notas;
}

export function sesiones({ fuerza = 2, semilla = 1, cadena = false } = {}) {
  const dims = dimensiones({ cadena }), names = Object.keys(dims), sizes = names.map((n) => dims[n].length);
  const rnd = azar(semilla ^ 0x9e3779b9);
  return cubrir(sizes, fuerza, semilla).map((row, i) => {
    const s = { id: `S${semilla}-${String(i + 1).padStart(4, '0')}`, ...Object.fromEntries(names.map((n, d) => [n, dims[n][row[d]]])) };
    return { ...s, paciencia: 6 + Math.floor(rnd() * 35), notas: honesta(s) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
  const fuerza = Number(arg('fuerza', 2)), semilla = Number(arg('semilla', 1)), cadena = process.argv.includes('--cadena'), dims = dimensiones({ cadena });
  if (![2, 3].includes(fuerza) || !Number.isInteger(semilla)) { console.error('usage: --fuerza 2|3 --semilla <integer>'); process.exit(2); }
  const file = arg('comprobar');
  const rows = file ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : sesiones({ fuerza, semilla, cadena });
  const { faltan: missing, combinaciones } = faltan(rows, dims, fuerza);
  const space = Object.values(dims).reduce((a, v) => a * v.length, 1);
  const out = arg('salida');
  if (out && !file) writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  console.log(`${space.toLocaleString('es')} situaciones · ${combinaciones.toLocaleString('es')} ${fuerza === 2 ? 'pares' : 'tríos'} · ${rows.length} sesiones · faltan ${missing.length}`);
  for (const m of missing.slice(0, 5)) console.log(`  falta: ${Object.entries(m).map(([k, v]) => `${k}=${v}`).join(' + ')}`);
  process.exit(missing.length ? 1 : 0);
}
