/**
 * What `./ledgerchat` writes and starts (selfhost/setup.mjs, docker-compose.yml, door/Caddyfile). The whole of it, installed and with people
 * inside, is tried by .github/workflows/selfhost.yml; here, what would do harm without anybody noticing.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { CHANGE, fit, read, settings, write } from '../../../selfhost/setup.mjs';

const compose = readFileSync('selfhost/docker-compose.yml', 'utf8'), tool = readFileSync('selfhost/ledgerchat', 'utf8'), door = readFileSync('selfhost/door/Caddyfile', 'utf8');
let dir: string, file: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'kit-')); file = path.join(dir, 'state/.env'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => execFileSync('node', ['selfhost/setup.mjs', ...a], { encoding: 'utf8', stdio: 'pipe' }).trim();
const part = (name: string) => new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  \\w+:\\n|^\\w)`, 'm').exec(compose)![1];

describe('its secrets', () => {
  it('are made once, are all different, and only their owner can read them', async () => {
    expect(await write(file, { domain: 'chat.example.org' })).toEqual({ stamp: true });
    const one = read(file), long = Object.entries(one).filter(([k]) => /SECRET|PASSWORD|PEPPER|_KEY$/.test(k) && k !== 'VAPID_PUBLIC_KEY') as [string, string][];
    expect(long.length).toBeGreaterThanOrEqual(14);
    expect(new Set(long.map(([, v]) => v)).size).toBe(long.length);
    for (const [k, v] of long) expect(v.length, k).toBeGreaterThanOrEqual(43);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(path.dirname(file)).mode & 0o777).toBe(0o700);
    // Changing something of the server changes none of them: with others, nobody could open what is stored.
    expect(await write(file, { operator: 'The house' })).toEqual({ stamp: false });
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
  it('are in no image: what is built knows no server, and what is written in it later is what every browser downloads', () => {
    expect(run('build-args', 'x').split('\n').map((l) => l.split('=')[0]).sort()).toEqual(['LEDGER_SELF_HOST', 'NEXT_OUTPUT_STANDALONE', 'NEXT_PUBLIC_HUMAN_GATE', 'NEXT_PUBLIC_LEDGER_RELAY', 'NEXT_PUBLIC_LEDGER_RELAYS', 'NEXT_PUBLIC_LEDGER_RELAY_PIN', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'NEXT_PUBLIC_WAKE_RELAY', 'NEXT_PUBLIC_WIRE', 'NEXT_PUBLIC_WIRE_URL']);
    const stamping = readFileSync('selfhost/stamp.Dockerfile', 'utf8');
    expect([...new Set([...stamping.matchAll(/^ARG (\w+)/gm)].map((m) => m[1]))].sort()).toEqual(['ALERTS', 'HOST']);
    expect(tool).toContain('--build-arg "ALERTS=$ALERTS"');
    expect(tool).toMatch(/read -r ALERTS;.*VAPID_PUBLIC_KEY/);
    // Its folder is not handed to the builder: it has the secrets.
    expect(tool).toMatch(/-t "\$ours\/\$p:next" "\$made"/);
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
    for (const bad of [{ mode: 'x' }, { access: 'all' }, { email: 'a b' }, { port: '0' }, { keep_days: '0' }, { tell: 'nowhere' }]) expect(() => settings({ domain: 'chat.example.org', ...bad }), JSON.stringify(bad)).toThrow();
  });
  it('the name does not change by mistake: the passkeys of its people belong to it', async () => {
    await write(file, { domain: 'chat.example.org' });
    await expect(write(file, { domain: 'other.example.org' })).rejects.toThrow(/passkeys/);
  });
});

describe('what it starts', () => {
  it('only the door and the calls can be reached from outside, and the databases have no way out', () => {
    expect(compose.match(/^\s+ports:.*$/gm)).toEqual(['    ports: ["3478:3478/tcp", "3478:3478/udp"]']);
    expect(part('turn')).toContain('ports:');
    expect(compose).not.toMatch(/network_mode: host/);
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
  it('the calls: the relay reaches itself and the server of the group ones, in a network where there is nothing else, and nothing by TCP. Only 3478 is open', () => {
    // It gives both the address that it has in there. One of outside would need all its 16,384 ports open (31 Dec 2026).
    const at = "$$(getent hosts turn-media | cut -d' ' -f1)", net = '$$(getent hosts turn-media | cut -d. -f1-3)';
    for (const a of [`--relay-ip=${at}`, `--allowed-peer-ip=${net}.2-${net}.255`, '--no-tcp-relay']) expect(part('turn')).toContain(`- ${a}\n`);
    expect(part('turn')).not.toContain('--external-ip');
    expect(part('turn')).toMatch(/networks:\n\s+out:\n\s+calls: \{ aliases: \[turn-media\] \}/); expect(part('sfu')).toMatch(/networks:\n\s+inside:\n\s+calls: \{ aliases: \[sfu-media\] \}/);
    expect(compose).toMatch(/\n  calls:\n\s+internal: true/); expect(compose.match(/^\s+(?:networks:.*\bcalls\b|calls:)/gm)).toHaveLength(3); // the two of them, and the network itself
    // The server of the group calls has no door to outside, writes nothing, and the app knows it by the same key.
    expect(part('sfu')).not.toMatch(/ports:|volumes:/); for (const w of ['cap_drop: [ALL]', 'read_only: true', 'profiles: [group]']) expect(part('sfu')).toContain(w);
    // A server of before has no such key until it is upgraded, and its copies and its watch have to go on: who refuses to start without one is it.
    expect(part('sfu')).toContain('SFU_TOKEN: ${SFU_TOKEN:-}'); expect(part('app')).toContain('CALL_SFU_TOKEN: ${SFU_TOKEN:-}');
    expect(settings({ domain: 'chat.example.org' }).CALL_SFU_URL).toBe('http://sfu:8090');
    // The rest of the private addresses stay closed: a call does not get into the network of the house.
    // Eight networks, over UDP and TCP, what goes up and what comes down, and once more when the network changes. The server has a port for each one.
    const quota = (k: string) => Number(new RegExp(`^${k}=(\\d+)$`, 'm').exec(readFileSync('relay/coturn/turnserver.conf', 'utf8'))?.[1]); expect(quota('user-quota')).toBeGreaterThanOrEqual(8 * 2 * 2 * 2); expect(quota('total-quota')).toBeLessThan(quota('max-port') - quota('min-port')); expect(quota('total-quota') / quota('user-quota')).toBeGreaterThan(50);
    expect(readFileSync('relay/coturn/turnserver.conf', 'utf8')).toMatch(/^denied-peer-ip=192\.168\.0\.0-192\.168\.255\.255$/m);
    expect(settings({ domain: 'chat.example.org' }).TURN_URLS).toBe('stun:chat.example.org:3478,turn:chat.example.org:3478?transport=udp,turn:chat.example.org:3478?transport=tcp');
  });
  it('each part has the memory that its machine can give, and none can take it all', () => {
    for (const mb of [1000, 2000, 4000, 16_000, 256_000]) {
      const { PG_SHARED, APP_HEAP, APP_LIMIT } = Object.fromEntries(Object.entries(fit(mb)).map(([k, v]) => [k, Number(v)]));
      expect(APP_LIMIT, `${mb}`).toBeGreaterThan(APP_HEAP + 256);
      if (mb >= 2000) expect(APP_LIMIT + PG_SHARED, `${mb}`).toBeLessThan(mb * 0.8);
    }
    expect(part('app')).toMatch(/mem_limit: \$\{APP_LIMIT:-1024\}m/);
    expect(part('app')).toContain('--max-old-space-size=${APP_HEAP:-512}');
  });
  it('what the terminal has does not get into the server', () => {
    expect(tool).toMatch(/unset \$\(sed -n 's\/\^\\\(\[A-Z_\]\[A-Z0-9_\]\*\\\)=\.\*\/\\1\/p' "\$envf"\) TAG COMPOSE_FILE/);
  });
  it('the door says who came, not what who came says, and keeps ledgerchat.org\'s promise about subdomains to ledgerchat.org', () => {
    expect(door).toMatch(/header_up X-Forwarded-For \{client_ip\}/);
    expect(door.match(/import part (?:app|wire|relay)\n/g)).toHaveLength(3);
    expect(door).not.toMatch(/^\s*admin (?!unix\/\/)/m);
    expect(door).toMatch(/Strict-Transport-Security/);
    expect(door).not.toContain('includeSubDomains');
    // Behind another proxy, from the end: what that proxy wrote. From the beginning anybody was somebody else at each request (31 Dec 2026).
    expect(door).toMatch(/\{\$TRUSTED\}\n(?:\s*#.*\n)*\s*trusted_proxies_strict\n/);
  });
  it('sends as fast as the road is, only where the system can', async () => {
    expect(tool).toMatch(/--sysctl net\.ipv4\.tcp_congestion_control=bbr --entrypoint true \S+ >\/dev\/null 2>&1 && pace=bbr/);
    expect(tool).toContain('[ "$PACE" = bbr ] && extra+=(-f "$here/door.bbr.yml")');
    expect([settings({ domain: 'chat.example.org' }).DOOR_PACE, settings({ domain: 'chat.example.org', pace: 'bbr' }).DOOR_PACE]).toEqual(['system', 'bbr']);
    await write(file, { domain: 'chat.example.org', pace: 'bbr' }); await write(file, { operator: 'Casa' }); expect(read(file).DOOR_PACE).toBe('bbr');
  });
  it('looks whether its ports are taken before it starts, and says by whom', () => {
    expect(tool).toMatch(/if running; then renew; else ports_free; up; fi/); expect(tool).toContain('ports=(80 443); [ "$MODE" = behind ] && ports=("$DOOR_PORT")');
  });
  it('a new version learns the new settings, and its door changes at once (31 Dec 2026: from the version before it was closed 12 seconds)', () => {
    expect(tool).toMatch(/local copy before; same_machine; images_here; stamp\n/);
    expect(tool).toMatch(/dc up -d --no-deps -t 1 door/); expect(tool).toMatch(/^renew\(\) \{ roll app && roll wire && new_door && up && /m);
  });
  it('its secrets and its copies are neither in the repository nor in an image', () => {
    writeFileSync(path.join(dir, 'x'), '');
    expect(execFileSync('git', ['check-ignore', 'selfhost/state/.env'], { encoding: 'utf8' }).trim()).toBe('selfhost/state/.env');
    expect(readFileSync('.dockerignore', 'utf8')).toMatch(/^\/?selfhost\/state$/m);
  });
  it('the program speaks both languages: every order of the help exists', () => {
    execFileSync('bash', ['-n', 'selfhost/ledgerchat']);
    for (const LEDGERCHAT_LANG of ['en', 'es']) {
      const help = execFileSync('bash', ['selfhost/ledgerchat', 'help'], { encoding: 'utf8', env: { ...process.env, LEDGERCHAT_LANG } });
      for (const o of ['install', 'doctor', 'invite', 'members', 'backup', 'restore', 'upgrade', 'rollback', 'images', 'rotate', 'uninstall']) expect(help, `${LEDGERCHAT_LANG} ${o}`).toContain(o);
    }
  });
  it('a file of the app goes whole, and as whole (31 Dec 2026: compressed beforehand it went as «206, a part», which the worker of the app does not keep)', () => {
    const files = /handle \/_next\/static\/\* \{([\s\S]*?)\n\t\}\n/.exec(door)![1];
    for (const h of ['Range', 'If-None-Match', 'If-Modified-Since']) expect(files).toContain(`request_header -${h}\n`);
    expect(files.match(/precompressed br gzip\n\s+status 200/g)).toHaveLength(2);
  });
});
