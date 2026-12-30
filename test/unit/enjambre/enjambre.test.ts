/**
 * The tools of the swarm (docs/plan/PROMPT_ENJAMBRE.md): a list of sessions that says it covers everything has to be caught when it
 * does not, a record without its evidence does not count, and the slow network does not change the order of what it carries.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from '@/lib/landing/capabilities';
import { cubrir, dimensiones, faltan, funciones, sesiones } from '@/scripts/enjambre/situaciones.mjs';
import { cuenta, rechazo, revisar } from '@/scripts/enjambre/ficha.mjs';
import { espera, montaje, road } from '@/scripts/enjambre/sala.mjs';

describe('the situations', () => {
  it('take every function of the app, and no other', () => {
    expect(funciones()).toEqual(CAPABILITIES.map((c) => c.id));
  });
  it('hold every pair in 400 sessions or fewer, the same ones with the same seed', () => {
    const rows = sesiones({ semilla: 1 });
    expect(rows.length).toBeLessThanOrEqual(400);
    expect(faltan(rows, dimensiones(), 2).faltan).toEqual([]);
    expect(sesiones({ semilla: 1 })).toEqual(rows);
    expect(sesiones({ semilla: 2 })).not.toEqual(rows);
  });
  it('say which pair is missing when one session is taken out', () => {
    const [first, ...rest] = sesiones({ semilla: 1 });
    const { faltan: missing } = faltan(rest, dimensiones(), 2);
    expect(missing.length).toBeGreaterThan(0);
    for (const m of missing) for (const [k, v] of Object.entries(m)) expect((first as Record<string, unknown>)[k]).toBe(v);
  });
  it('hold every triple of a small case', () => {
    const sizes = [3, 3, 2, 4], names = ['a', 'b', 'c', 'd'], dims = Object.fromEntries(names.map((n, i) => [n, Array.from({ length: sizes[i] }, (_, v) => String(v))]));
    const rows = cubrir(sizes, 3, 5).map((r: number[]) => Object.fromEntries(names.map((n, i) => [n, String(r[i])])));
    expect(faltan(rows, dims, 3).faltan).toEqual([]);
  });
});

const base = mkdtempSync(join(tmpdir(), 'enjambre-'));
writeFileSync(join(base, 'a.png'), 'x'); writeFileSync(join(base, 'vacia.png'), '');
const { id: _id, paciencia: _p, notas: _n, ...situacion } = sesiones({ semilla: 1 })[0];
const good = { id: 'OP-A-0001-1', origen: 'agente', modelo: 'uno', commit: '862261c', situacion, tipo: 'atasco', vi: 'Pulsé enviar y no pasó nada en la pantalla', cita: 'Send', esperaba: 'Que saliera', coste: { toques: 3, segundos: 20, se_rindio: false }, dano: 3, nivel: 'V1', evidencia: ['a.png'], me_haria_cambiar: 'Ver que sale a la primera' };

describe('a record', () => {
  it('that is complete counts', () => { expect(rechazo(good, { base })).toBeNull(); });
  it.each([
    ['without evidence', { evidencia: [] }, /captura/],
    ['with an empty picture', { evidencia: ['vacia.png'] }, /vacía/],
    ['about words that it does not quote', { tipo: 'no-se-entiende', cita: '' }, /no lo cita/],
    ['that calls itself V2 with no witness', { nivel: 'V2' }, /quién lo repitió/],
    ['that calls itself V3 with no control', { nivel: 'V3', orden: 'node x.mjs' }, /orden o el control/],
    ['of an agent that passes for a person', { nivel: 'V4' }, /solo de personas/],
    ['of nobody', { origen: undefined }, /agente o una persona/],
    ['of a situation that does not exist', { situacion: { ...situacion, red: 'P9' } }, /red/],
  ])('%s does not', (_, change, why) => { expect(rechazo({ ...good, ...change }, { base })).toMatch(why); });
  it('that says the same words as another does not', () => {
    const { buenas, malas } = revisar([good, { ...good, id: 'OP-A-0002-1', vi: 'pulsé ENVIAR, y no pasó nada en la pantalla.' }], base);
    expect(buenas).toHaveLength(1); expect(malas[0].por).toMatch(/palabra por palabra/);
  });
});

it('a cause with half a destination is still pending', () => {
  const { total, linea } = cuenta([{ id: 'a', destino: 'hecha', pr: 1, antes: 9, despues: 0 }, { id: 'b', destino: 'hecha', pr: 2 }, { id: 'c' }]);
  expect(total).toMatchObject({ hecha: 1, pendiente: 2 }); expect(linea).toMatch(/^causas 3 = hecha 1 /);
});

describe('the room', () => {
  it('carries everything in order, however slow the network is', async () => {
    const from = new PassThrough(), to = new PassThrough(), person = { hilos: new Set(), cortada: false, perfil: { up: 4_000, down: 4_000, delay: 3, jitter: 9, loss: 0.05 } };
    road(from as never, to as never, 'down', person);
    const sent = Array.from({ length: 300 }, (_, i) => `<${i}>`), got: string[] = [];
    to.on('data', (d) => got.push(String(d)));
    for (const s of sent) { from.write(s); if (Math.random() < 0.2) await new Promise((r) => { setTimeout(r, 1); }); }
    from.end();
    await new Promise((r) => { to.on('end', r); });
    expect(got.join('')).toBe(sent.join(''));
  });
  it('is slower with less speed and with losses', () => {
    const p = { bytes: 14_000, kbps: 100, delay: 50, jitter: 0, loss: 0 };
    expect(espera(p, 0, 0, () => 0.5).at).toBe(1_170);
    expect(espera({ ...p, loss: 1 }, 0, 0, () => 0.5).at).toBe(1_170 + 10 * 300);
  });
  it('says what it cannot set up', () => {
    expect(montaje({ aparato: 'webkit-390', viene: 'historial-antiguo', pasa: 'reloj-mal' }).notas).toHaveLength(3);
    expect(montaje({ aparato: 'chromium', maneja: 'letra-200' }).opts.viewport).toEqual({ width: 640, height: 400 });
  });
});
