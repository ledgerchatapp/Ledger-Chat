/** The emergency folder (scripts/soberania/carpeta.mjs): two of three open it, one does not, it says what it lacks, and no value is ever on the screen. */
import { spawn, spawnSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, run by the operator with node
import { changed, close, line, missing, open } from '../../../scripts/soberania/carpeta.mjs';

type Vars = Record<string, string>;
type Service = { name: string; raw: Vars; value: Vars };
const JWK = '{"kty":"EC","d":"made-up-jwk"}', REF = '${{Postgres.DATABASE_URL}}', TWO_LINES = '${{A.X}}\n${{B.Y}}';
const HARD = 'made-up pa$HOME "quoted" \'and\' \\n back';
const SERVICES: Service[] = [
  { name: 'web', raw: { DATABASE_URL: REF, JWT_SECRET: 'made-up-jwt-value', WIRE_JWT_PRIVATE_JWK: JWK, NEXT_PUBLIC_APP_URL: 'https://ledgerchat.org', HARD, JOINED: TWO_LINES }, value: { DATABASE_URL: 'postgresql://made-up-db-value@db.example/app', JWT_SECRET: 'made-up-jwt-value', WIRE_JWT_PRIVATE_JWK: JWK, NEXT_PUBLIC_APP_URL: 'https://ledgerchat.org', HARD, JOINED: 'one\ntwo' } },
  { name: 'calls app', raw: { TURN_SECRET: 'made-up-turn' }, value: { TURN_SECRET: 'made-up-turn' } },
  // For the disk, and for Windows, the same name as the one before.
  { name: 'Calls/app', raw: { OTHER: 'made-up-other' }, value: { OTHER: 'made-up-other' } },
];
const SECRETS = ['made-up-jwt-value', 'made-up-db-value', 'made-up-jwk', 'made-up-turn', 'made-up-other', 'made-up pa'];
const from = { project: 'Prueba', environment: 'production' };

describe('two of three', () => {
  const { file, parts } = close(SERVICES, from) as { file: string; parts: string[] };
  it('any two parts open it, in any order, with the text around them', () => {
    for (const two of [[0, 1], [1, 2], [0, 2], [2, 0]]) expect(open(file, two.map((i) => `Parte 1 de 3 (2026-12-31).\n\n${parts[i]}\n`))).toEqual(SERVICES);
  });
  it('one does not, not even twice', () => {
    for (const p of parts) for (const t of [[p], [p, p], []]) expect(() => open(file, t)).toThrow('dos partes distintas');
  });
  it('a part lacks one whole piece of the key: two folders with the same secrets share nothing', () => {
    const other = close(SERVICES, from) as { file: string; parts: string[] };
    expect(new Set([...parts, ...other.parts].flatMap((p) => p.split('\n'))).size).toBe(36);
    expect(() => open(file, [parts[0], other.parts[1]])).toThrow('La parte 2 es de otra carpeta');
  });
  it('neither the file nor a part has a value in it; the file has the names, to know what it is without opening it', () => {
    for (const v of SECRETS) for (const t of [file, ...parts]) { expect(t).not.toContain(v); expect(t).not.toContain(Buffer.from(v).toString('base64').slice(0, 12)); }
    expect(JSON.parse(file).names[1]).toEqual(['calls app', ['TURN_SECRET']]);
  });
  it('a change anywhere is noticed, and a short seal too', () => {
    const f = JSON.parse(file), box = Buffer.from(f.box, 'base64'), tag = Buffer.from(f.tag, 'base64'); box[5] ^= 1;
    expect(() => open(JSON.stringify({ ...f, box: box.toString('base64') }), parts.slice(0, 2))).toThrow(/estropeada/);
    for (const bad of [{ made: '2027-01-01T00:00:00.000Z' }, { from: { project: 'Otro' } }, { names: [] }, { tag: Buffer.alloc(16).toString('base64') }, ...[4, 8, 12, 15].map((n) => ({ tag: tag.subarray(0, n).toString('base64') }))]) expect(() => open(JSON.stringify({ ...f, ...bad }), parts.slice(0, 2)), JSON.stringify(bad)).toThrow(/estropeada/);
    expect(() => open('{}', parts)).toThrow('no es una carpeta'); expect(() => open(JSON.stringify({ ...f, v: 2 }), parts)).toThrow('otra versión');
  });
});

describe('a part written on paper', () => {
  const { file, parts } = close(SERVICES, from) as { file: string; parts: string[] };
  it('has six short lines, without letters that look like a figure', () => {
    for (const p of parts) { const l = p.split('\n'); expect(l).toHaveLength(6); for (const [i, x] of l.entries()) expect(x).toMatch(new RegExp(`^${i + 1}  ([0-9A-HJKMNP-TV-Z]{4}-){4}[0-9A-HJKMNP-TV-Z]{4}  [0-9A-HJKMNP-TV-Z]{2}$`)); }
  });
  it('opens though it is copied by hand in small letters, with O for 0, with spaces, in quotes or as Windows writes it', () => {
    const ways = [(p: string) => p.toLowerCase(), (p: string) => p.replace(/0/g, 'O').replace(/(?<=[^\n].*)1/g, 'l'), (p: string) => p.replace(/-/g, ' '), (p: string) => p.replace(/-/g, ''), (p: string) => p.replace(/\n/g, '\r\n'), (p: string) => p.split('\n').map((l) => `"${l}"`).join('\n'), (p: string) => p.split('\n').reverse().join('\n\n'), (p: string) => `\uFEFF${[...p].join('\0')}`, (p: string) => p.replace(/^(\d) /gm, '$1. ')];
    for (const [i, w] of ways.entries()) expect(open(file, [w(parts[0]), w(parts[2])]), `way ${i}`).toEqual(SERVICES);
  });
  it('says which line of which part is wrong', () => {
    const l = parts[1].split('\n'), wrong = [...l]; wrong[3] = l[3].replace(/^(4  .{7})(.)/, (_, a, c) => a + (c === 'A' ? 'B' : 'A'));
    expect(() => open(file, [parts[0], wrong.join('\n')])).toThrow('La segunda parte: la línea 4 está mal copiada');
    expect(() => open(file, [l.filter((_, i) => i !== 2).join('\n'), parts[0]])).toThrow('La primera parte: falta la línea 3');
    expect(() => open(file, [parts[0], [...parts[1].split('\n').slice(0, 3), ...parts[2].split('\n').slice(3)].join('\n')])).toThrow('no cuadra');
    expect(() => open(file, ['a shopping list\n1 kilo of sugar', parts[0]])).toThrow('no es una parte');
  });
});

describe('what is not there', () => {
  it('is said by name: what Railway does not give, what is empty or masked, what points nowhere, and a service with nothing', () => {
    const s = [{ name: 'web', raw: { A: 'x1', EMPTY: '', MASKED: '*****', ONLY_RAW: '${{Gone.X}}', NOWHERE: '${{Gone.Y}}', JWT_SECRET: '••••' }, value: { A: 'x1', EMPTY: '', MASKED: '*****', NOWHERE: '${{Gone.Y}}', JWT_SECRET: '••••' } }, { name: 'calls', raw: {}, value: {} }];
    expect(missing(s, ['A', 'JWT_SECRET', 'DATABASE_URL'])).toEqual({ empty: ['web: EMPTY', 'web: JWT_SECRET', 'web: MASKED', 'web: ONLY_RAW'], unsolved: ['web: NOWHERE'], absent: ['JWT_SECRET', 'DATABASE_URL'], services: ['calls'] });
    expect(missing(SERVICES, ['JWT_SECRET'])).toEqual({ empty: [], unsolved: [], absent: [], services: [] });
  });
  it('a value that changes behind a reference is a change', () => {
    const now = SERVICES.map((s) => ({ ...s, value: { ...s.value, ...(s.name === 'web' ? { DATABASE_URL: 'postgresql://another@db.example/app' } : {}) } }));
    expect(changed(SERVICES, now)).toEqual(['web: DATABASE_URL']); expect(changed(SERVICES, SERVICES)).toEqual([]);
    expect(changed([{ name: 'a', raw: { RAILWAY_X: '1' }, value: { RAILWAY_X: '1' } }], [{ name: 'a', raw: {}, value: {} }])).toEqual([]);
  });
});

describe('a .env', () => {
  const VALUES = ['', 'plain', 'https://a.example/x?y=1#z', JWK, 'one\ntwo', 'a # b', ' spaces ', "it's", 'say "hi"', `${'`'}tick${'`'}`, 'ends=with==', HARD, 'pa$HOME', 'back\\slash', 'both \' and `', 'cr\r\nlf'];
  const need = createRequire(import.meta.url);
  it('is read back as it was by Node, by dotenv and by Next.js, or the variable is not in it', () => {
    const { parseEnv } = need('node:util'), dotenv = need('dotenv'), next = need('@next/env');
    const left: string[] = [];
    for (const v of VALUES) {
      const l = line('K', v); if (l === null) { left.push(v); continue; }
      const text = `BEFORE=1\n${l}\nAFTER=2\n`, want = { BEFORE: '1', K: v, AFTER: '2' };
      expect({ ...parseEnv(text) }, `node: ${l}`).toEqual(want); expect(dotenv.parse(text), `dotenv: ${l}`).toEqual(want);
      const dir = mkdtempSync(path.join(tmpdir(), 'next-env-'));
      try { writeFileSync(path.join(dir, '.env'), text); expect(next.loadEnvConfig(dir, false, { info() {}, error() {} }, true).parsedEnv, `next: ${l}`).toMatchObject(want); } finally { rmSync(dir, { recursive: true }); }
    }
    expect(left).toEqual([HARD, 'pa$HOME', 'back\\slash', 'both \' and `', 'cr\r\nlf']);
  });
});

describe('as the operator runs it', () => {
  let dir: string, server: Server, url: string, environment = 'production', now: Service[] = SERVICES, shared: Vars = {};
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'carpeta-'));
    // A Railway that is not real: fetch goes to it instead.
    server = createServer((req, res) => { let b = ''; req.on('data', (x) => { b += x; }).on('end', () => {
      const { query, variables } = JSON.parse(b);
      const data = /projectToken/.test(query) ? { projectToken: { projectId: 'p', environmentId: 'e' } }
        : /environments/.test(query) ? { project: { name: 'Prueba', services: { pageInfo: { hasNextPage: false } }, environments: { edges: [{ node: { id: 'x', name: 'staging' } }, { node: { id: 'e', name: environment } }] } } }
          : /services/.test(query) ? { project: { services: { edges: now.map((s) => ({ node: { id: s.name, name: s.name } })) } } }
            : { variables: variables.serviceId ? now.find((s) => s.name === variables.serviceId)?.[variables.unrendered ? 'raw' : 'value'] ?? null : shared };
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data })); }); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    writeFileSync(path.join(dir, 'railway.mjs'), `const real = fetch; globalThis.fetch = (u, o) => (String(u).includes('railway') ? real('${url}', o) : real(u, o));`);
  });
  afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
  const all: string[] = [];
  const run = (program: string, args: string[], env: Vars = { RAILWAY_TOKEN: 'made-up' }) => new Promise<{ code: number | null; said: string }>((done) => {
    const p = spawn(process.execPath, ['--import', path.join(dir, 'railway.mjs'), program, ...args], { cwd: dir, env: { PATH: process.env.PATH, ...env } as unknown as NodeJS.ProcessEnv });
    let said = ''; p.stdout.on('data', (x) => { said += x; }); p.stderr.on('data', (x) => { said += x; }); p.on('close', (code) => { all.push(said); done({ code, said }); });
  });
  const here = path.resolve('scripts/soberania/carpeta.mjs');
  const step = async (code: number, ...a: string[]) => { const r = await run(here, a); expect(r.code, `${a.join(' ')}\n${r.said}`).toBe(code); return r.said; };
  const P = (n: number) => `c/parte-${n}.txt`;

  it('closes it, looks at it, tries it and opens it, and shows no value at any moment', async () => {
    const said = await step(3, 'cerrar', 'c');
    expect(said).toMatch(/De Prueba, entorno production: 8 variables de 3 servicios[\s\S]*selladas[\s\S]*PERSONHOOD_ID_SECRET[\s\S]*NO está todo/);
    expect(said).not.toMatch(/^ {2}(JWT_SECRET|DATABASE_URL|TURN_SECRET)$/m);
    expect(readdirSync(path.join(dir, 'c')).sort()).toEqual(['cerrada', 'parte-1.txt', 'parte-2.txt', 'parte-3.txt']);
    expect(readdirSync(path.join(dir, 'c/cerrada')).sort()).toEqual(['LEEME.txt', 'carpeta.json', 'carpeta.mjs']);
    if (process.platform !== 'win32') for (const f of ['c', P(1), P(2), P(3), 'c/cerrada/carpeta.json']) expect(statSync(path.join(dir, f)).mode & 0o077, f).toBe(0);
    expect(await step(1, 'cerrar', 'c')).toContain('Ya existe');
    expect(await step(0, 'mirar', 'c/cerrada')).toMatch(/Prueba, production[\s\S]*web: DATABASE_URL, HARD, JOINED, JWT_SECRET/);
    expect(await step(0, 'comprobar', 'c/cerrada')).toContain('Los nombres son los mismos');
    expect(await step(0, 'comprobar', 'c/cerrada', P(1), P(3))).toContain('Railway tiene lo mismo');
    await step(1, 'abrir', 'c/cerrada', P(2), P(2), 'out'); expect(existsSync(path.join(dir, 'out'))).toBe(false);
    await step(0, 'abrir', 'c/cerrada', P(2), P(3), 'out');
    expect(readdirSync(path.join(dir, 'out')).sort()).toEqual(['01-web.env', '01-web.json', '02-calls_app.env', '02-calls_app.json', '03-Calls_app.env', '03-Calls_app.json']);
    SERVICES.forEach((s, i) => expect(JSON.parse(readFileSync(path.join(dir, 'out', readdirSync(path.join(dir, 'out')).filter((f) => f.endsWith('.json')).sort()[i]), 'utf8'))).toEqual(s.value));
    const env = readFileSync(path.join(dir, 'out/01-web.env'), 'utf8');
    expect(env).toContain(`# En Railway es una referencia: ${REF}\nDATABASE_URL=postgresql://made-up-db-value@db.example/app`); expect(env).toContain('# En Railway es una referencia: ${{A.X}} ${{B.Y}}\n'); expect(env).toContain('# HARD: está en el .json');
  });
  it('what goes with it is enough, without the repository, in another place and through a link', async () => {
    const far = mkdtempSync(path.join(tmpdir(), 'lejos-'));
    try {
      cpSync(path.join(dir, 'c/cerrada'), path.join(far, 'usb'), { recursive: true }); symlinkSync(path.join(far, 'usb'), path.join(far, 'atajo'));
      for (const [i, at] of ['usb', 'atajo'].entries()) {
        const r = await run(path.join(far, at, 'carpeta.mjs'), ['abrir', path.join(far, 'usb'), P(1), P(2), path.join(far, `abierta${i}`)], {});
        expect(r.code, r.said).toBe(0); expect(r.said).toContain('un .json');
      }
    } finally { rmSync(far, { recursive: true, force: true }); }
  });
  it('and without the program: by what LEEME.txt says, with another library', async () => {
    const f = JSON.parse(readFileSync(path.join(dir, 'c/cerrada/carpeta.json'), 'utf8')), abc = /en orden: ([0-9A-Z]{32})/.exec(readFileSync(path.join(dir, 'c/cerrada/LEEME.txt'), 'utf8').replace(/\n/g, ' '))![1];
    const pieces: Uint8Array[] = [];
    for (const n of [1, 3]) {
      const signs = [...readFileSync(path.join(dir, P(n)), 'utf8').matchAll(/^[1-6] {2}(\S+) {2}/gm)].map((m) => m[1].replace(/-/g, '')).join('');
      const bits = [...signs].map((c) => abc.indexOf(c).toString(2).padStart(5, '0')).join(''), b = Uint8Array.from(bits.match(/.{8}/g)!, (x) => parseInt(x, 2));
      expect([b.length, b[0]]).toEqual([75, n]); pieces[n - 1] = b.slice(5, 37); pieces[n % 3] = b.slice(37, 69);
    }
    const key = await webcrypto.subtle.importKey('raw', pieces[0].map((x, i) => x ^ pieces[1][i] ^ pieces[2][i]), 'AES-GCM', false, ['decrypt']), b64 = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'));
    const inside = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(f.iv), additionalData: new TextEncoder().encode(JSON.stringify(['ledger-chat-carpeta', f.v, f.made, f.from, f.names])) }, key, new Uint8Array([...b64(f.box), ...b64(f.tag)]));
    expect(JSON.parse(new TextDecoder().decode(inside))).toEqual(SERVICES);
  });
  it('sees what has changed since, with the parts and without them', async () => {
    now = SERVICES.map((s) => (s.name === 'web' ? { ...s, raw: { ...s.raw, NEW_ONE: 'made-up-new' }, value: { ...s.value, NEW_ONE: 'made-up-new', DATABASE_URL: 'postgresql://another@db.example/app' } } : s)); shared = { S3_KEY: 'made-up-shared' };
    expect(await step(1, 'comprobar', 'c/cerrada')).toMatch(/\(compartidas\): S3_KEY\n {2}web: NEW_ONE/);
    expect(await step(1, 'comprobar', 'c/cerrada', P(1), P(2))).toMatch(/\(compartidas\): S3_KEY\n {2}web: DATABASE_URL\n {2}web: NEW_ONE/);
    now = SERVICES; shared = {};
  });
  it('warns when it is not production', async () => {
    environment = 'staging'; expect(await step(3, 'cerrar', 's')).toMatch(/entorno staging[\s\S]*no se llama production/); environment = 'production';
  });
  it('writes nothing in a copy of the code, and leaves nothing when it fails on the way', async () => {
    const code = path.join(dir, 'copia'); mkdirSync(path.join(code, 'dentro'), { recursive: true }); spawnSync('git', ['init', '-q', code]);
    for (const at of ['copia/x', 'copia/dentro/x']) expect(await step(1, 'cerrar', at)).toContain('podría acabar en GitHub');
    expect(await step(1, 'abrir', 'c/cerrada', P(1), P(2), 'copia/abierta')).toContain('podría acabar en GitHub');
    expect(readdirSync(code).sort()).toEqual(['.git', 'dentro']);
    now = []; expect(await step(1, 'cerrar', 'nada')).toContain('ninguna variable'); now = SERVICES; expect(existsSync(path.join(dir, 'nada'))).toBe(false);
  });
  it('and a part is stopped on its way to GitHub', () => {
    const repo = path.join(dir, 'otro'); spawnSync('git', ['init', '-q', repo]); writeFileSync(path.join(repo, 'notes.txt'), readFileSync(path.join(dir, P(1))));
    spawnSync('git', ['add', '-A'], { cwd: repo });
    const r = spawnSync(process.execPath, [path.resolve('scripts/check-staged-secrets.mjs')], { cwd: repo, encoding: 'utf8' });
    expect(r.status).toBe(1);
  });
  it('no value was on the screen', () => { expect(all.length).toBeGreaterThan(12); for (const v of [...SECRETS, 'made-up-new', 'made-up-shared']) expect(all.join('\n')).not.toContain(v); });
});
