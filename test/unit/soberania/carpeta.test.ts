/** The emergency folder (scripts/soberania/carpeta.mjs): two of three open it, one does not, and nothing of it is ever on the screen. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, run by the operator with node
import { changed, close, open } from '../../../scripts/soberania/carpeta.mjs';

const JWK = '{"kty":"EC","d":"made-up"}\nsecond line "quoted" $HOME';
const REF = '${{Postgres.DATABASE_URL}}';
const SERVICES = [{ name: 'web', raw: { DATABASE_URL: REF, JWT_SECRET: 'made-up-jwt-value', WIRE_JWT_PRIVATE_JWK: JWK, NEXT_PUBLIC_APP_URL: 'https://ledgerchat.org' } }, { name: 'Postgres prueba', raw: { PGPASSWORD: 'made-up-db-value' } }].map((s) => ({ ...s, value: { ...s.raw, ...(s.name === 'web' ? { DATABASE_URL: 'postgresql://made-up-db-value@db.example/app' } : {}) } as Record<string, string> }));
const VALUES = ['made-up-jwt-value', 'made-up-db-value', 'made-up"'];

describe('two of three', () => {
  const { file, parts } = close(SERVICES) as { file: string; parts: string[] };
  it('any two parts open it, in any order, with the text around them', () => {
    for (const two of [[0, 1], [1, 2], [0, 2], [2, 0]]) expect(open(file, two.map((i) => `Some words.\n\n  ${parts[i]}  \n`))).toEqual(SERVICES);
  });
  it('one does not, not even twice', () => {
    for (const p of parts) for (const t of [[p], [p, p], []]) expect(() => open(file, t)).toThrow('dos partes distintas');
  });
  it('the part that one person has says nothing of the key: two folders with the same secrets share nothing', () => {
    const other = close(SERVICES) as { file: string; parts: string[] };
    expect(new Set([...parts, ...other.parts].map((p) => p.split('.')[4])).size).toBe(6);
    expect(() => open(file, [parts[0], other.parts[1]])).toThrow('de otra carpeta');
  });
  it('neither the file nor a part has a value in it; the file has the names, to know what it is without opening it', () => {
    for (const v of VALUES) for (const t of [file, ...parts]) { expect(t).not.toContain(v); expect(t).not.toContain(Buffer.from(v).toString('base64').slice(0, 12)); }
    expect(JSON.parse(file).names).toEqual({ web: ['DATABASE_URL', 'JWT_SECRET', 'NEXT_PUBLIC_APP_URL', 'WIRE_JWT_PRIVATE_JWK'], 'Postgres prueba': ['PGPASSWORD'] });
  });
  it('a change anywhere is noticed: in the box, in the names, in the date, in a letter of a part', () => {
    const f = JSON.parse(file), box = Buffer.from(f.box, 'base64'); box[5] ^= 1;
    for (const bad of [{ ...f, box: box.toString('base64') }, { ...f, made: '2027-01-01T00:00:00.000Z' }, { ...f, names: { web: [] } }, { ...f, tag: Buffer.alloc(16).toString('base64') }]) expect(() => open(JSON.stringify(bad), parts.slice(0, 2))).toThrow(/estropeada/);
    const letter = parts[0].replace(/.(?=.{20}$)/, (c) => (c === 'A' ? 'B' : 'A'));
    expect(() => open(file, [letter, parts[1]])).toThrow('mal copiada');
    expect(() => open('{}', parts)).toThrow('no es una carpeta'); expect(() => open(JSON.stringify({ ...f, v: 2 }), parts)).toThrow('otra versión');
  });
  it('says which names have changed, and never to what', () => {
    const now = [{ name: 'web', raw: { ...SERVICES[0].raw, JWT_SECRET: 'another', NEW_ONE: 'x' } }];
    expect(changed(SERVICES, now)).toEqual(['Postgres prueba: PGPASSWORD', 'web: JWT_SECRET', 'web: NEW_ONE']);
    expect(changed(SERVICES, SERVICES)).toEqual([]);
  });
});

describe('as the operator runs it', () => {
  let dir: string, server: Server, url: string;
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'carpeta-'));
    // A Railway that is not real: fetch goes to it instead.
    server = createServer((req, res) => { let b = ''; req.on('data', (x) => { b += x; }).on('end', () => {
      const { query, variables } = JSON.parse(b);
      const data = /projectToken/.test(query) ? { projectToken: { projectId: 'p', environmentId: 'e' } } : /services/.test(query) ? { project: { services: { edges: SERVICES.map((s) => ({ node: { id: s.name, name: s.name } })) } } }
        : { variables: SERVICES.find((s) => s.name === variables.serviceId)?.[variables.unrendered ? 'raw' : 'value'] ?? {} };
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data })); }); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    writeFileSync(path.join(dir, 'railway.mjs'), `const real = fetch; globalThis.fetch = (u, o) => (String(u).includes('railway') ? real('${url}', o) : real(u, o));`);
  });
  afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
  const run = async (...args: string[]) => {
    const { spawn } = await import('node:child_process');
    return new Promise<{ code: number | null; said: string }>((done) => {
      const p = spawn(process.execPath, ['--import', path.join(dir, 'railway.mjs'), path.resolve('scripts/soberania/carpeta.mjs'), ...args], { cwd: dir, env: { ...process.env, RAILWAY_TOKEN: 'made-up', RAILWAY_API_TOKEN: '' } });
      let said = ''; p.stdout.on('data', (x) => { said += x; }); p.stderr.on('data', (x) => { said += x; }); p.on('close', (code) => done({ code, said }));
    });
  };
  it('closes it, looks at it, tries it and opens it, and shows no value at any moment', async () => {
    const all: string[] = [], step = async (code: number, ...a: string[]) => { const r = await run(...a); all.push(r.said); expect(r.code, `${a.join(' ')}\n${r.said}`).toBe(code); return r.said; };
    expect(await step(0, 'cerrar', 'c.json')).toMatch(/Guardadas 5 variables de 2 servicios[\s\S]*No están en Railway[\s\S]*PERSONHOOD_ID_SECRET/);
    expect(readdirSync(dir).filter((f) => f.startsWith('c.json')).sort()).toEqual(['c.json', 'c.json.parte-1.txt', 'c.json.parte-2.txt', 'c.json.parte-3.txt']);
    if (process.platform !== 'win32') for (const f of readdirSync(dir).filter((x) => x.startsWith('c.json'))) expect(statSync(path.join(dir, f)).mode & 0o077, f).toBe(0);
    expect(await step(1, 'cerrar', 'c.json')).toContain('Ya existe');
    expect(await step(0, 'mirar', 'c.json')).toContain('web: DATABASE_URL, JWT_SECRET, NEXT_PUBLIC_APP_URL, WIRE_JWT_PRIVATE_JWK');
    expect(await step(0, 'comprobar', 'c.json', 'c.json.parte-1.txt', 'c.json.parte-3.txt')).toContain('Railway tiene lo mismo');
    await step(1, 'abrir', 'c.json', 'c.json.parte-2.txt', 'c.json.parte-2.txt', 'out'); expect(existsSync(path.join(dir, 'out'))).toBe(false);
    await step(0, 'abrir', 'c.json', 'c.json.parte-2.txt', 'c.json.parte-3.txt', 'out');
    for (const v of VALUES) expect(all.join('\n')).not.toContain(v);
    // What comes out is a .env that Node reads back as it was.
    const read = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify([process.env.JWT_SECRET, process.env.NEXT_PUBLIC_APP_URL]))'], { encoding: 'utf8', env: { ...Object.fromEntries(readFileSync(path.join(dir, 'out/web.env'), 'utf8').trim().split('\n').filter((l) => !l.startsWith('#')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), JSON.parse(l.slice(i + 1))]; })) } });
    expect(JSON.parse(read.stdout)).toEqual(['made-up-jwt-value', 'https://ledgerchat.org']);
    expect(readFileSync(path.join(dir, 'out/web.env'), 'utf8')).toContain(`# En Railway es una referencia: ${REF}\nDATABASE_URL="postgresql://made-up-db-value@db.example/app"`);
    expect(readdirSync(path.join(dir, 'out')).sort()).toEqual(['Postgres_prueba.env', 'web.env']);
  });
});
