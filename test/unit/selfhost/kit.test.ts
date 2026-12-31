/**
 * What `./ledgerchat` writes and starts (selfhost/setup.mjs, docker-compose.yml, Caddyfile). The whole of it, installed and with people
 * inside, is tried by .github/workflows/selfhost.yml; here, what would do harm without anybody noticing.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { BUILT, CHANGE, read, settings, write } from '../../../selfhost/setup.mjs';

const compose = readFileSync('selfhost/docker-compose.yml', 'utf8'), tool = readFileSync('selfhost/ledgerchat', 'utf8'), door = readFileSync('selfhost/Caddyfile', 'utf8');
let dir: string, file: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'kit-')); file = path.join(dir, 'state/.env'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => execFileSync('node', ['selfhost/setup.mjs', ...a], { encoding: 'utf8', stdio: 'pipe' }).trim();
const part = (name: string) => new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  \\w+:\\n|^\\w)`, 'm').exec(compose)![1];

describe('its secrets', () => {
  it('are made once, are all different, and only their owner can read them', async () => {
    expect(await write(file, { domain: 'chat.example.org' })).toEqual({ built: true });
    const one = read(file), long = Object.entries(one).filter(([k]) => /SECRET|PASSWORD|PEPPER|_KEY$/.test(k) && k !== 'VAPID_PUBLIC_KEY') as [string, string][];
    expect(long.length).toBeGreaterThanOrEqual(14);
    expect(new Set(long.map(([, v]) => v)).size).toBe(long.length);
    for (const [k, v] of long) expect(v.length, k).toBeGreaterThanOrEqual(43);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(path.dirname(file)).mode & 0o777).toBe(0o700);
    // Changing something of the server changes none of them: with others, nobody could open what is stored.
    expect(await write(file, { operator: 'The house' })).toEqual({ built: false });
    const two = read(file);
    for (const [k, v] of long) expect(two[k], k).toBe(v);
    expect([two.OPERATOR, two.WIRE_TOKEN_KEYS]).toEqual(['The house', one.WIRE_TOKEN_KEYS]);
  });
  it('change only when nothing is lost, and none is printed', async () => {
    await write(file, { domain: 'chat.example.org' });
    const was = read(file), said = run('rotate', file, 'JWT_SECRET', 'WIRE'), now = read(file);
    expect([now.JWT_SECRET === was.JWT_SECRET, now.WIRE_TOKEN_KEYS === was.WIRE_TOKEN_KEYS, now.PII_ENCRYPTION_KEY === was.PII_ENCRYPTION_KEY]).toEqual([false, false, true]);
    expect(said).not.toContain(now.JWT_SECRET);
    for (const k of ['PII_ENCRYPTION_KEY', 'PG_PASSWORD', 'PERSONHOOD_ID_SECRET', 'VAPID_PRIVATE_KEY']) { expect(k in CHANGE).toBe(false); expect(() => run('rotate', file, k)).toThrow(/without losing/); }
  });
  it('are not in the recipe to build elsewhere, which has only what a browser downloads', async () => {
    await write(file, { domain: 'chat.example.org' });
    const recipe = JSON.parse(Buffer.from(run('recipe', file), 'base64url').toString()), all = read(file);
    expect(Object.keys(recipe).sort()).toEqual([...BUILT].sort());
    run('from-recipe', path.join(dir, 'other/.env'), run('recipe', file));
    const other = read(path.join(dir, 'other/.env'));
    for (const k of BUILT) expect(other[k]).toBe(all[k]);
    expect(other.JWT_SECRET).not.toBe(all.JWT_SECRET);
    expect(() => run('from-recipe', path.join(dir, 'x/.env'), 'bm9wZQ')).toThrow(/not a recipe/);
  });
});

describe('what it is told', () => {
  it('cannot break out of its file, nor become another setting', async () => {
    const nasty = "x'\nJWT_SECRET='mine";
    await write(file, { domain: 'chat.example.org', operator: nasty, contact: nasty });
    const now = read(file);
    expect(now.JWT_SECRET).toHaveLength(96);
    expect(now.OPERATOR).toBe('x’ JWT_SECRET=’mine');
    expect(readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('JWT_SECRET='))).toHaveLength(1);
  });
  it('is refused, in words, when it cannot be', () => {
    for (const domain of ['', 'localhost', '192.168.1.4', 'ledgerchat.org', 'my.ledgerchat.org', 'a b.org', '-a.org', 'chat.example.org/x']) expect(() => settings({ domain }), domain).toThrow();
    for (const bad of [{ mode: 'x' }, { access: 'all' }, { email: 'a b' }, { port: '0' }, { keep_days: '0' }, { public_ip: '999.1.1.1' }, { local_ip: 'eth0' }]) expect(() => settings({ domain: 'chat.example.org', ...bad }), JSON.stringify(bad)).toThrow();
  });
  it('the name does not change by mistake: the passkeys of its people belong to it', async () => {
    await write(file, { domain: 'chat.example.org' });
    await expect(write(file, { domain: 'other.example.org' })).rejects.toThrow(/passkeys/);
  });
});

describe('what it starts', () => {
  it('only the door and the calls can be reached from outside, and the databases have no way out', () => {
    expect(compose).not.toMatch(/^\s+ports:/m);
    expect(readFileSync('selfhost/door.public.yml', 'utf8').match(/"[\d:.a-z/]+"/g)).toEqual(['"80:80"', '"443:443"', '"443:443/udp"']);
    expect(readFileSync('selfhost/door.behind.yml', 'utf8')).toContain('127.0.0.1:');
    for (const p of ['postgres', 'redis']) expect(part(p), p).toMatch(/networks: \[back\]/);
    expect(part('wire')).toMatch(/networks: \[inside, back\]/);
    expect(compose).toMatch(/inside:\n\s+internal: true\n\s+back:\n\s+internal: true/);
    for (const p of ['app', 'wire', 'relay', 'door']) expect(part(p), p).toContain('cap_drop: [ALL]');
  });
  it('the app does not start without its secrets, and asks for the person when anybody may come in', () => {
    expect(part('app')).toContain('STRICT_START: "1"');
    for (const k of ['JWT_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'WIRE_JWT_PRIVATE_JWK', 'SELF_HOST_INVITE_KEY', 'TURN_SECRET']) expect(part('app')).toMatch(new RegExp(`${k}: \\$\\{${k}:\\?`));
    expect([settings({ domain: 'chat.example.org' }).HUMAN_GATE, settings({ domain: 'chat.example.org', access: 'open' }).HUMAN_GATE]).toEqual(['', '1']);
  });
  it('the calls: one address of the machine, which it may reach, and nothing by TCP (31 Dec 2026: without them none connected at home)', () => {
    for (const a of ['--external-ip=${PUBLIC_IP:-127.0.0.1}/${LOCAL_IP:-127.0.0.1}', '--relay-ip=${LOCAL_IP:-127.0.0.1}', '--allowed-peer-ip=${LOCAL_IP:-127.0.0.1}', '--no-tcp-relay']) expect(part('turn')).toContain(`- ${a}`);
    const s = settings({ domain: 'chat.example.org', public_ip: '203.0.113.9', local_ip: '10.0.0.4' });
    expect([s.PUBLIC_IP, s.LOCAL_IP]).toEqual(['203.0.113.9', '10.0.0.4']);
    const home = settings({ domain: 'chat.example.org', local_ip: '192.168.1.4' });
    expect([home.PUBLIC_IP, home.LOCAL_IP]).toEqual(['192.168.1.4', '192.168.1.4']);
  });
  it('what the terminal has does not get into the server', () => {
    expect(tool).toMatch(/unset \$\(sed -n 's\/\^\\\(\[A-Z_\]\[A-Z0-9_\]\*\\\)=\.\*\/\\1\/p' "\$envf"\) TAG COMPOSE_FILE/);
  });
  it('the door says who came, not what who came says, and keeps ledgerchat.org\'s promise about subdomains to ledgerchat.org', () => {
    expect(door).toMatch(/header_up X-Forwarded-For \{client_ip\}/);
    expect(door).toMatch(/Strict-Transport-Security/);
    expect(door).not.toContain('includeSubDomains');
  });
  it('its secrets and its copies are neither in the repository nor in an image', () => {
    writeFileSync(path.join(dir, 'x'), '');
    expect(execFileSync('git', ['check-ignore', 'selfhost/state/.env'], { encoding: 'utf8' }).trim()).toBe('selfhost/state/.env');
    expect(readFileSync('.dockerignore', 'utf8')).toMatch(/^\/?selfhost$/m);
  });
  it('the program speaks both languages: every order of the help exists', () => {
    execFileSync('bash', ['-n', 'selfhost/ledgerchat']);
    for (const LEDGERCHAT_LANG of ['en', 'es']) {
      const help = execFileSync('bash', ['selfhost/ledgerchat', 'help'], { encoding: 'utf8', env: { ...process.env, LEDGERCHAT_LANG } });
      for (const o of ['install', 'doctor', 'invite', 'members', 'backup', 'restore', 'upgrade', 'rollback', 'images', 'rotate', 'uninstall']) expect(help, `${LEDGERCHAT_LANG} ${o}`).toContain(o);
    }
  });
});
