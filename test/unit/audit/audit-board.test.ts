/**
 * scripts/audit/tablero.mjs decides whether an audit session may close, so nobody has to take the word of whoever did the work.
 * What it must refuse matters more than what it counts. Each test runs the real program in an empty folder.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BOARD = path.resolve('scripts/audit/tablero.mjs');
const PROMPTS = { wire: 'docs/plan/PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md', total: 'docs/plan/PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md' };
const PROMPT = ['## 1. Bloque 1 · Uno', '| ID | Qué | Cómo | G |', '|---|---|---|---|', '| A-01 | una crítica | así | C |', '| A-02 | una media | así | M |', '| not a row | x | y | M |'].join('\n');

let dir = '';
const run = (...args: string[]) => { const r = spawnSync('node', [BOARD, ...args], { cwd: dir, encoding: 'utf8' }); return { code: r.status, text: r.stdout + r.stderr }; };
const matrix = () => fs.readFileSync(path.join(dir, 'docs/audit/TABLERO_XX/MATRIZ.jsonl'), 'utf8');
const clock = (minutes: number[]) => fs.writeFileSync(path.join(dir, 'docs/audit/TABLERO_XX/RELOJ.txt'), minutes.map((m) => `${new Date(Date.UTC(2026, 11, 28) + m * 60_000).toISOString()} x\n`).join(''));
const every20 = (from: number, to: number) => Array.from({ length: (to - from) / 20 + 1 }, (_, i) => from + i * 20);
const output = (name: string, text = 'ok') => { const f = `docs/audit/TABLERO_XX/salidas/${name}`; fs.writeFileSync(path.join(dir, f), text); return f; };

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.writeFileSync(path.join(dir, 'p.md'), PROMPT); expect(run('iniciar', 'xx', 'p.md').code).toBe(0); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('the audit board', () => {
  it('makes one row of each line of the tables, and keeps what is done when it is seeded again', () => {
    expect(matrix().trim().split('\n')).toHaveLength(2);
    expect(run('marca', 'xx', 'A-02', 'no-aplica', '--motivo', 'esto no existe todavía').code).toBe(0);
    expect(run('iniciar', 'xx', 'p.md').text).toContain('0 new, 2 kept');
    expect(matrix()).toContain('no-aplica');
  });

  it('refuses a row without its command, its output, its negative control or its reason', () => {
    const f = output('a.txt'), empty = output('empty.txt', '');
    for (const flags of [[], ['--prueba', 'x'], ['--prueba', 'x', '--salida', 'nada.txt', '--control', 'c'], ['--prueba', 'x', '--salida', empty, '--control', 'c'], ['--prueba', 'x', '--salida', f]]) {
      expect(run('marca', 'xx', 'A-02', 'probado', ...flags).code).toBe(2);
    }
    expect(run('marca', 'xx', 'A-02', 'bloqueado', '--motivo', 'luego').code).toBe(2);
    expect(run('marca', 'xx', 'A-02', 'arreglado', '--prueba', 'x', '--salida', f, '--control', 'c').text).toContain('fixed without a PR');
    expect(matrix().match(/"estado":"pendiente"/g)).toHaveLength(2);
    expect(run('marca', 'xx', 'A-02', 'probado', '--prueba', 'x', '--salida', f, '--control', 'c').code).toBe(0);
  });

  it('wants a second reader for what is critical', () => {
    const done = ['--prueba', 'x', '--salida', output('a.txt'), '--control', 'c'];
    expect(run('marca', 'xx', 'A-01', 'probado', ...done).text).toContain('without a second reader');
    expect(run('marca', 'xx', 'A-01', 'probado', ...done, '--segunda', 'otro agente').code).toBe(0);
  });

  it('never writes an open critical failure where the public repository would show it', () => {
    expect(run('marca', 'xx', 'A-01', 'fallo').code).toBe(2);
    expect(run('marca', 'xx', 'A-01', 'en-curso', '--privado', 'the detail').code).toBe(0);
    expect(matrix()).not.toContain('the detail');
    expect(matrix()).not.toMatch(/privado|reservado/);
    expect(fs.readFileSync(path.join(dir, '.auditoria-privada/xx.jsonl'), 'utf8')).toContain('the detail');
    expect(run('ver', 'xx').text).toContain('Reservadas para el operador: 1');
  });

  it('counts work and not waiting: a silence of more than 45 minutes is a pause', () => {
    clock([...every20(0, 300), ...every20(900, 1180)]);
    expect(run('ver', 'xx').text).toMatch(/Horas de trabajo: 9\.67 de 10/);
    expect(run('ver', 'xx').text).toContain('VEREDICTO: SEGUIR');
  });

  it('closes only after ten hours, and says when something was left', () => {
    clock(every20(0, 600));
    expect(run('ver', 'xx').text).toContain('VEREDICTO: CERRAR CON PENDIENTES');
    for (const id of ['A-01', 'A-02']) expect(run('marca', 'xx', id, 'probado', '--prueba', 'x', '--salida', output(`${id}.txt`), '--control', 'c', '--segunda', 's').code).toBe(0);
    clock(every20(0, 600));
    expect(run('ver', 'xx').text.trim().endsWith('VEREDICTO: CERRAR')).toBe(true);
    // The output was deleted afterwards: the row no longer counts.
    fs.rmSync(path.join(dir, 'docs/audit/TABLERO_XX/salidas/A-02.txt'));
    expect(run('ver', 'xx').text).toMatch(/A-02 \(the output file is missing or empty\)[\s\S]*CERRAR CON PENDIENTES/);
  });
});

describe('the two audits that use it', () => {
  it.each(Object.entries(PROMPTS))('%s: carries this same program, and every table makes its rows', (name, file) => {
    const text = fs.readFileSync(file, 'utf8');
    expect(/^```js tablero\n([\s\S]*?)\n```$/m.exec(text)?.[1].trim()).toBe(fs.readFileSync(BOARD, 'utf8').trim());
    const r = spawnSync('node', [BOARD, 'iniciar', name, path.resolve(file)], { cwd: dir, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(Number(/^(\d+) rows/.exec(r.stdout)?.[1])).toBeGreaterThan(250);
  });
});
