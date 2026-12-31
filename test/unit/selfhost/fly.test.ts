/**
 * A server of one's own on fly.io with one order (selfhost/fly/deploy.mjs), against a `fly` that only remembers what it was asked. What matters:
 * nothing is made without a yes, no key is shown, it goes on from where it was cut, and a server that works is copied before it is touched.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const FAKE = `
import fs from 'node:fs';
const file = process.env.FAKE_STATE, s = JSON.parse(fs.readFileSync(file, 'utf8')), a = process.argv.slice(2), line = a.join(' ');
const input = a[1] === 'import' ? fs.readFileSync(0, 'utf8') : '', is = (t) => line.startsWith(t); s.asked.push(line);
let code = 0, out = '';
if (is('auth whoami')) code = s.out ? 1 : 0;
else if (is('apps list')) out = JSON.stringify(s.apps.map((Name) => ({ Name, Organization: { Slug: 'casa' } })));
else if (is('apps create')) s.apps.push(a[2]);
else if (is('secrets list')) out = JSON.stringify(s.secrets.map((name) => ({ name })));
else if (is('secrets import')) { s.given = input; s.secrets.push(...input.trim().split('\\n').map((l) => l.split('=')[0])); }
else if (is('storage create')) { s.secrets.push('BUCKET_NAME', 'AWS_SECRET_ACCESS_KEY'); out = 'AWS_SECRET_ACCESS_KEY: tsec_not_to_be_seen'; }
else if (is('ips list')) out = JSON.stringify(s.ips.map((Type) => ({ Type, Address: Type === 'v4' ? '203.0.113.7' : '2001:db8::7' })));
else if (is('ips allocate-')) { if (s.failOnce) { delete s.failOnce; code = 1; process.stderr.write('no card'); } else s.ips.push(a[1].slice(-2)); }
else if (is('volumes list')) out = JSON.stringify(s.disks);
else if (is('certs list')) out = '[]';
else if (is('ssh console')) { code = s.noCopy ? 1 : 0; }
else if (is('deploy')) s.disks = [{ id: 'vol_1' }];
fs.writeFileSync(file, JSON.stringify(s)); process.stdout.write(out); process.exitCode = code;
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fly-')), state = path.join(dir, 'state.json'), fly = path.join(dir, 'fly.mjs');
let keys: string, server: http.Server, at: string, alive = true;
const now = () => JSON.parse(fs.readFileSync(state, 'utf8'));
const put = (o: object = {}) => fs.writeFileSync(state, JSON.stringify({ apps: [], secrets: [], ips: [], disks: [], asked: [], ...o }));
const run = (answer: string, ...args: string[]) => new Promise<{ code: number | null; text: string }>((ok) => {
  const p = spawn(process.execPath, ['selfhost/fly/deploy.mjs', ...args], { env: { ...process.env, NODE_OPTIONS: '', FLY: fly, FAKE_STATE: state, LEDGERCHAT_KEYS: keys, SELFHOST_AT: at, SELFHOST_TRIES: '1', LEDGERCHAT_LANG: 'es' } });
  let text = ''; p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
  p.stdin.end(`${answer}\n`); p.on('close', (code) => ok({ code, text }));
});
const made = () => now().asked.filter((l: string) => !/ list|whoami/.test(l)).map((l: string) => l.split(' ').slice(0, 2).join(' '));
const note = (app = 'mi-chat') => JSON.parse(fs.readFileSync(path.join(keys, `${app}.json`), 'utf8'));

describe('a server of one’s own on fly.io, with one order', () => {
  beforeAll(async () => {
    fs.writeFileSync(fly, FAKE);
    server = http.createServer((_q, s) => { s.statusCode = alive ? 200 : 503; s.end(JSON.stringify({ ok: alive })); });
    await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); }); at = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  beforeEach(() => { keys = fs.mkdtempSync(path.join(dir, 'keys-')); alive = true; put(); });

  it('says what it costs, and without a yes it makes nothing', async () => {
    const r = await run('no', '--app', 'mi-chat');
    expect(r.code).toBe(0); expect(r.text).toMatch(/En total, unos 17 \$/); expect(r.text).toMatch(/no se puede cambiar después/); expect(r.text).toContain('No he hecho nada');
    expect(made()).toEqual([]); expect(fs.readdirSync(keys)).toEqual([]);
  });
  it('with a yes it makes everything, in order, and shows no key', async () => {
    const r = await run('SI', '--app', 'mi-chat', '--operator', 'Casa', '--contact', 'yo@example.org');
    expect(r.code, r.text).toBe(0);
    expect(made()).toEqual(['apps create', 'secrets import', 'storage create', 'ips allocate-v4', 'ips allocate-v6', 'deploy ' + process.cwd(), 'ssh console']);
    const { key } = note(); expect(key.length).toBe(43); expect(now().given).toContain(`VAULT_KEY='${key}'`); expect(now().given).toContain("DOMAIN='mi-chat.fly.dev'"); expect(now().given).toContain("OPERATOR='Casa'");
    expect(r.text).not.toContain(key); expect(r.text).not.toContain('tsec_not_to_be_seen'); expect(fs.statSync(path.join(keys, 'mi-chat.json')).mode & 0o077).toBe(0);
    const deploy = now().asked.find((l: string) => l.startsWith('deploy')); expect(deploy).toContain('--ha=false'); expect(deploy).toContain('--build-target selfhost-one');
    expect(now().asked.join('\n')).not.toContain(key);
  });
  it('cut in the middle, it goes on with the same key', async () => {
    put({ failOnce: true }); const a = await run('SI', '--app', 'mi-chat'); expect(a.code).toBe(1); expect(a.text).toContain('Repite la misma orden'); const { key } = note();
    put({ ...now(), asked: [] }); const b = await run('SI', '--app', 'mi-chat'); expect(b.code, b.text).toBe(0); expect(note().key).toBe(key);
    expect(made()).toEqual(['ips allocate-v4', 'ips allocate-v6', 'deploy ' + process.cwd(), 'ssh console']);
  });
  it('a newer version: first a copy, and if there is none nothing changes', async () => {
    await run('SI', '--app', 'mi-chat'); put({ ...now(), asked: [] });
    const r = await run('SI', '--app', 'mi-chat'); expect(r.code, r.text).toBe(0); expect(made()).toEqual(['ssh console', 'deploy ' + process.cwd()]); expect(now().asked.find((l: string) => l.startsWith('ssh'))).toContain('ledgerchat backup');
    put({ ...now(), asked: [], noCopy: true }); const bad = await run('SI', '--app', 'mi-chat'); expect(bad.code).toBe(1); expect(made()).toEqual(['ssh console']);
    // One that does not answer cannot make a copy, and a newer version may be what it needs.
    alive = false; put({ ...now(), asked: [] }); expect((await run('SI', '--app', 'mi-chat')).code).toBe(0); expect(made()).toEqual(['deploy ' + process.cwd()]);
  });
  it('looks without touching, keeps to its name, and leaves the ones of ledgerchat.org alone', async () => {
    await run('SI', '--app', 'mi-chat'); put({ ...now(), asked: [] });
    const r = await run('', '--app', 'mi-chat', '--check'); expect(r.text).toContain('El servidor: contesta'); expect(made()).toEqual([]);
    expect((await run('SI', '--app', 'mi-chat', '--domain', 'otro.example.org')).text).toContain('no abrirían nada en otro');
    expect((await run('SI', '--app', 'ledgerchat-wire')).code).toBe(1); expect((await run('SI')).code).toBe(1); expect(made()).toEqual([]);
  });
  it('the settings say what a chat needs: always on, one disk, and the port of the calls', () => {
    const f = fs.readFileSync('selfhost/fly/fly.toml', 'utf8');
    expect(f).not.toMatch(/auto_stop_machines = "(stop|suspend)"/); expect(f).toMatch(/destination = "\/data"/); expect(f).toMatch(/internal_port = 3478\n {2}protocol = "udp"/); expect(f).toMatch(/auto_extend_size_limit = "50GB"/);
  });
});
