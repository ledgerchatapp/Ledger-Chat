#!/usr/bin/env node
/**
 * The record of an opinion (docs/plan/PROMPT_ENJAMBRE.md, Part 5.5): what makes one count, and what sends it back.
 *
 *   node scripts/enjambre/ficha.mjs <opiniones.jsonl> [folder of the evidence]
 *   node scripts/enjambre/ficha.mjs --cuenta <causas.jsonl>     how many causes have a destination (Part 8)
 *
 * Exits with 1 if one record is refused or one cause is left without a destination.
 */
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dimensiones } from './situaciones.mjs';

export const TIPOS = ['fallo', 'atasco', 'no-se-entiende', 'dice-y-no-hace', 'falta', 'acierto', 'gusto'];
export const NIVELES = ['V0', 'V1', 'V2', 'V3', 'V4'];
export const DESTINOS = { hecha: ['pr', 'antes', 'despues'], cubierta: ['por', 'sesion'], decidida: ['opcion', 'motivo'], descartada: ['motivo', 'reabriria'], bloqueada: ['quien', 'minutos'], aparcada: ['hasta'] };
/** How sure one can be with each level: it caps the certainty of the score (Part 7). */
export const CERTEZA = { V0: 0, V1: 2, V2: 3, V3: 4, V4: 5 };

const words = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Why a record does not count, or null. `seen` holds the words of those already accepted. */
export function rechazo(o, { base = '.', seen = new Map(), dims = dimensiones() } = {}) {
  if (!o || typeof o !== 'object') return 'no es una ficha';
  if (!/^OP-[A-Z]-[\w-]+-\d+$/.test(o.id ?? '')) return 'el id no tiene la forma OP-A-0137-2';
  if (!['agente', 'persona'].includes(o.origen)) return 'no dice si habla un agente o una persona';
  if (o.origen === 'agente' && !o.modelo) return 'no dice qué modelo habló';
  if (!/^[0-9a-f]{7,40}$/.test(o.commit ?? '')) return 'no dice sobre qué commit';
  if (!TIPOS.includes(o.tipo)) return 'el tipo no es de la lista';
  if (!NIVELES.includes(o.nivel)) return 'el nivel no es de V0 a V4';
  for (const [k, values] of Object.entries(dims)) if (!values.includes(o.situacion?.[k])) return `la situación no tiene un valor bueno en «${k}»`;
  if (words(o.vi).split(' ').length < 4) return 'no cuenta lo que vio';
  if (!Number.isInteger(o.dano) || o.dano < 1 || o.dano > 5) return 'el daño no va de 1 a 5';
  if (o.nivel === 'V0') return null; // an idea: kept, and it proves nothing
  if (!Array.isArray(o.evidencia) || !o.evidencia.length) return 'no trae captura';
  for (const f of o.evidencia) { const p = resolve(base, f); if (!existsSync(p) || statSync(p).size === 0) return `la captura no existe o está vacía: ${f}`; }
  if (['no-se-entiende', 'dice-y-no-hace'].includes(o.tipo) && !words(o.cita)) return 'habla de un texto y no lo cita';
  if (!words(o.me_haria_cambiar) && !['acierto', 'gusto'].includes(o.tipo)) return 'no dice qué le haría cambiar';
  if (o.nivel === 'V2' && !o.testigo) return 'es V2 y no dice quién lo repitió';
  if (o.nivel === 'V3' && !(o.orden && o.control)) return 'es V3 y le falta la orden o el control';
  if (o.nivel === 'V4' && o.origen !== 'persona') return 'V4 es solo de personas';
  const twin = seen.get(words(o.vi));
  if (twin) return `repite palabra por palabra la de ${twin}`;
  return null;
}

export function revisar(list, base = '.') {
  const seen = new Map(), dims = dimensiones(), buenas = [], malas = [], ids = new Set();
  for (const o of list) {
    const why = ids.has(o?.id) ? 'el id está repetido' : rechazo(o, { base, seen, dims });
    if (why) { malas.push({ id: o?.id ?? '?', por: why }); continue; }
    ids.add(o.id); seen.set(words(o.vi), o.id); buenas.push(o);
  }
  return { buenas, malas };
}

/** Where every cause ended. A cause with no destination, or with half of one, is pending. */
export function cuenta(causas) {
  const total = Object.fromEntries([...Object.keys(DESTINOS), 'pendiente'].map((d) => [d, 0])), pendientes = [];
  for (const c of causas) {
    const needs = DESTINOS[c.destino], short = needs?.filter((k) => c[k] === undefined || c[k] === '');
    if (needs && !short.length) { total[c.destino]++; continue; }
    total.pendiente++; pendientes.push({ id: c.id, por: needs ? `a «${c.destino}» le falta ${short.join(', ')}` : 'sin destino' });
  }
  return { total, pendientes, linea: `causas ${causas.length} = ${Object.entries(total).map(([d, n]) => `${d} ${n}`).join(' + ')}` };
}

const lines = (f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } });
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [a, b] = process.argv.slice(2);
  if (!a) { console.error('usage: ficha.mjs <opiniones.jsonl> [evidence folder] | --cuenta <causas.jsonl>'); process.exit(2); }
  if (a === '--cuenta') {
    const { linea, pendientes } = cuenta(lines(b));
    console.log(linea); for (const p of pendientes.slice(0, 20)) console.log(`  ${p.id}: ${p.por}`);
    process.exit(pendientes.length ? 1 : 0);
  }
  const { buenas, malas } = revisar(lines(a), b ?? dirname(a));
  const by = (k) => Object.entries(Object.groupBy(buenas, (o) => o[k])).map(([v, l]) => `${v} ${l.length}`).join(' · ');
  console.log(`${buenas.length} buenas, ${malas.length} rechazadas\n${by('nivel')}\n${by('tipo')}`);
  for (const m of malas.slice(0, 20)) console.log(`  ${m.id}: ${m.por}`);
  process.exit(malas.length ? 1 : 0);
}
