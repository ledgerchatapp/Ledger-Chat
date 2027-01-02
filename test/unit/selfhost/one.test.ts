/**
 * The whole server in one container (selfhost/one/run.mjs): each part is told what docker-compose.yml says, so there is one place to change. And
 * what a browser that comes back downloads (scripts/selfhost/deltas.mjs). The whole of it, running, is tried by .github/workflows/selfhost.yml.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { MAGIC, delta, deltas } from '../../../scripts/selfhost/deltas.mjs';
// @ts-expect-error plain ESM script without types
import { afterFall, door, told } from '../../../selfhost/one/run.mjs';
// @ts-expect-error plain ESM script without types
import { read, write } from '../../../selfhost/setup.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-')); afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const compose = fs.readFileSync('selfhost/docker-compose.yml', 'utf8'), docker = fs.readFileSync('Dockerfile', 'utf8');

describe('one container', () => {
  let v: Record<string, string>;
  beforeAll(async () => { const file = path.join(dir, 'state/.env'); await write(file, { domain: 'chat.example.org' }); v = read(file); });
  it('tells each part all that docker-compose.yml tells it', () => {
    for (const p of ['app', 'wire', 'relay']) {
      const block = new RegExp(`^  ${p}:\\n([\\s\\S]*?)(?=^  \\w+:\\n|^\\w)`, 'm').exec(compose)![1], names = [.../^ {4}environment:\n((?: {6}.*\n)+)/m.exec(block)![1].matchAll(/^ {6}([A-Z]\w+):/gm)].map((m) => m[1]);
      const t = told(p, v); expect(names.length, p).toBeGreaterThan(2); expect(Object.keys(t).sort(), p).toEqual(names.sort());
      expect(JSON.stringify(t), p).not.toMatch(/\$\{/);
    }
    expect(told('app', v)).toMatchObject({ STRICT_START: '1', JWT_SECRET: v.JWT_SECRET }); expect(told('app', v).DATABASE_URL).toContain(`${v.APP_DB_PASSWORD}@postgres:5432/app`);
    expect(() => told('app', { ...v, JWT_SECRET: '' })).toThrow('JWT_SECRET');
  });
  it('reads a value inside another as docker compose does', () => {
    // With a «}» too many at the end, the message server turned every browser away, and nobody could open the chat.
    expect(told('wire', v).WIRE_ORIGINS).toBe('https://chat.example.org'); expect(told('relay', v).RELAY_ALLOWED_ORIGINS).toBe('https://chat.example.org');
    // A server from before there were several names.
    expect(told('wire', { ...v, ORIGINS: '' }).WIRE_ORIGINS).toBe('https://chat.example.org');
    const say = (value: string, values: Record<string, string>) => told('it', values, `services:\n  it:\n    environment:\n      WHAT: ${value}\nvolumes:\n`).WHAT;
    expect(say('a ${A:-${B:-${C}}} z', { C: 'c' })).toBe('a c z'); expect(say('${A:-${B:-${C}}}', { A: 'a', C: 'c' })).toBe('a'); expect(say('${A:-x${B}y}/${C}', { B: 'b', C: 'c' })).toBe('xby/c');
    // What a value says is not read again: a name can have anything in it.
    expect(say('${A:-${B}}', { B: '{"k":"${C}"}', C: 'c' })).toBe('{"k":"${C}"}');
    // What is missing matters only where it is needed.
    expect(say('${A:-${B:?say B}}', { A: 'a' })).toBe('a'); expect(() => say('${A:-${B:?say B}}', {})).toThrow('B: say B'); expect(() => say('${A:-${B}', { B: 'b' })).toThrow('WHAT');
  });
  it('ends when one part falls again and again, and not because several fell once', () => {
    const falls: { at: number; name: string }[] = [], parts = ['postgres', 'redis', 'wire', 'relay', 'app', 'sfu', 'turn', 'door'];
    // What the trial does in two minutes (test/selfhost/one.sh): each one killed, the one of the sound too, and four that hang.
    for (const [i, name] of [...parts, 'sfu', 'wire', 'redis', 'door', 'turn'].entries()) expect(afterFall(falls, name, i * 9_000, 8).enough, `${name}, ${i + 1}`).toBe(false);
    const one: typeof falls = []; for (let i = 1; i < 12; i++) expect(afterFall(one, 'app', i * 1_000, 8)).toEqual({ again: i, enough: false });
    expect(afterFall(one, 'app', 12_000, 8)).toEqual({ again: 12, enough: true });
    // All of them, three times each: it is the machine.
    const many: typeof falls = []; const last = Array.from({ length: 24 }, (_, i) => afterFall(many, parts[i % 8], i * 1_000, 8).enough); expect(last.indexOf(true)).toBe(23);
    // What fell more than five minutes ago is over.
    expect(afterFall(one, 'app', 400_000, 8)).toEqual({ again: 1, enough: false });
  });
  it('its door is the same door, and knocks at this machine', () => {
    const d = door(fs.readFileSync('selfhost/door/Caddyfile', 'utf8'));
    expect(d.match(/import part 127\.0\.0\.1:\d+\n/g)).toHaveLength(3); expect(new Set(d.match(/import part \S+/g)).size).toBe(3);
    // No name to look up, and no promise of a port that nobody may have opened: a browser that believed it would find it closed.
    expect(d).not.toContain('dynamic a'); expect(d).toContain('protocols h1 h2\n'); expect(d).toContain('header_up X-Forwarded-For {client_ip}'); expect(d).toContain('trusted_proxies_strict');
  });
  it('is built from the same pieces, and has what each part needs', () => {
    const one = /FROM selfhost-app AS selfhost-one\n([\s\S]*?)\n# STAGE 5/.exec(docker)?.[1] ?? '';
    for (const w of ['postgresql-17', 'redis-server', 'coturn', 'restic', '/srv/now', 'wire-server', 'selfhost/one/run.mjs']) expect(one, w).toContain(w);
    // The copies, the messages and the keys are in the folder that stays, and in no layer.
    expect(one).toMatch(/DATA=\/data/);
  });
});

describe('what a browser that comes back downloads', () => {
  const old = path.join(dir, 'old/_next/static/chunks'), now = path.join(dir, 'now/_next/static/chunks'), code = Array.from({ length: 400 }, (_, i) => `function f${i}(){return "${createHash('sha256').update(String(i)).digest('hex')}"}`).join(';');
  it('is what changed: it opens with the version before and with no other', () => {
    fs.mkdirSync(old, { recursive: true }); fs.mkdirSync(now, { recursive: true });
    fs.writeFileSync(path.join(old, '123-aaaaaaaaaa.js'), code); fs.writeFileSync(path.join(now, '123-bbbbbbbbbb.js'), `${code};more()`);
    fs.writeFileSync(path.join(old, 'same-cccccccccc.js'), code); fs.writeFileSync(path.join(now, 'same-cccccccccc.js'), code); fs.writeFileSync(path.join(now, 'new-dddddddddd.js'), code);
    const r = deltas(path.join(dir, 'now'), path.join(dir, 'old')); expect(r.files).toBe(1); expect(r.delta).toBeLessThan(400); expect(r.whole).toBeGreaterThan(20_000);
    const hash = createHash('sha256').update(code).digest(), at = `${path.join(now, '123-bbbbbbbbbb.js')}.:${hash.toString('base64')}:.dcz`, d = fs.readFileSync(at);
    // RFC 9842, section 5: eight bytes, the hash of the dictionary, and Zstandard.
    expect(d.subarray(0, 8).toString('hex')).toBe('5e2a4d1820000000'); expect(d.subarray(8, 40)).toEqual(hash); expect(MAGIC).toHaveLength(8);
    expect(zlib.zstdDecompressSync(d.subarray(40), { dictionary: Buffer.from(code) } as zlib.ZstdOptions).toString()).toBe(`${code};more()`);
    expect(() => { const x = zlib.zstdDecompressSync(d.subarray(40), { dictionary: Buffer.from(code.replaceAll('return', 'RETURN')) } as zlib.ZstdOptions); if (x.toString() !== `${code};more()`) throw new Error('another'); }).toThrow();
    expect(fs.readdirSync(now, { recursive: true }).filter((f) => String(f).endsWith('.part'))).toEqual([]);
  });
  it('a file that is another altogether goes whole', () => { const a = Buffer.from(createHash('sha512').update('a').digest('hex')), b = Buffer.from(createHash('sha512').update('b').digest('hex')); expect(delta(a, b).length).toBeGreaterThan(a.length * 0.5); });
  it('the door gives it only to who says that it has the other one, and no cache in between may keep it', () => {
    const d = fs.readFileSync('selfhost/door/Caddyfile', 'utf8'), changes = /handle @changes \{([\s\S]*?)\n\t\t\}\n/.exec(d)![1];
    expect(d).toMatch(/header_regexp Available-Dictionary \^:\[A-Za-z0-9\+\/\]\{43\}=:\$/); expect(d).toContain('header Vary "Accept-Encoding, Available-Dictionary"');
    expect(changes).toContain('Cache-Control "private, '); expect(changes).toContain('Content-Encoding dcz');
  });
});
