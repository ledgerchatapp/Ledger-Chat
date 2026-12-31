// @vitest-environment node
/** What ./ledgerchat decides when versions change, over a docker that is not one (test/selfhost/not-docker.sh). With the real one: .github/workflows/selfhost.yml. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

// Each one runs the whole program several times.
vi.setConfig({ testTimeout: 90_000 });

const dirs: string[] = []; afterAll(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const PARTS = ['app', 'static', 'wire', 'relay'], kit = path.resolve('selfhost');
/** An installation, as it was before there was a server of the group calls: without its key and without its image. */
function machine() {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'program-')); dirs.push(at); fs.mkdirSync(path.join(at, 'bin')); fs.mkdirSync(path.join(at, 'tags')); fs.mkdirSync(path.join(at, 'state'), { mode: 0o700 });
  fs.copyFileSync('test/selfhost/not-docker.sh', path.join(at, 'bin/docker')); fs.chmodSync(path.join(at, 'bin/docker'), 0o755);
  const env = { ...process.env, PATH: `${at}/bin:${process.env.PATH}`, FAKE: at, KIT: kit, LEDGERCHAT_STATE: path.join(at, 'state'), LEDGERCHAT_WAIT: '2', LEDGERCHAT_PATIENCE: '0', LEDGERCHAT_ROOM: '99999999', LEDGERCHAT_LANG: 'en' }, file = path.join(at, 'state/.env');
  spawnSync(process.execPath, ['selfhost/setup.mjs', 'write', file, 'domain=chat.example.org', 'operator=x', 'contact=x', 'memory=2000'], { env });
  const told = fs.readFileSync(file, 'utf8'); fs.writeFileSync(file, told.replace(/^(?:SFU_TOKEN|CALL_SFU_URL)=.*\n/gm, ''));
  fs.writeFileSync(path.join(at, 'of'), `chat.example.org ${/^VAPID_PUBLIC_KEY='(.*)'/m.exec(told)![1]}`);
  // The probe that the app of before has inside knows nothing of the new part.
  fs.writeFileSync(path.join(at, 'probes'), 'old sfu: wire or relay\n');
  const put = (tag: string, version: string, parts = PARTS) => parts.forEach((p) => fs.writeFileSync(path.join(at, 'tags', `ledgerchat-selfhost_${p}_${tag}`), `${version}\n`)); put('current', 'old');
  return { put, env,
    is: (part: string, tag = 'current') => { try { return fs.readFileSync(path.join(at, 'tags', `ledgerchat-selfhost_${part}_${tag}`), 'utf8').trim(); } catch { return null; } },
    run: (...a: string[]) => { fs.rmSync(path.join(at, 'log'), { force: true }); const r = spawnSync('bash', ['selfhost/ledgerchat', ...a], { env, encoding: 'utf8' }); return { code: r.status, said: r.stdout + r.stderr, asked: fs.existsSync(path.join(at, 'log')) ? fs.readFileSync(path.join(at, 'log'), 'utf8') : '' }; },
    file };
}

describe('from the version without a server of the group calls to the one that has it, and back', () => {
  it('the code has come and nobody has upgraded: copies and the watch go on, and nothing is changed without a copy', () => {
    const m = machine();
    expect(m.run('backup', '--quiet').said).not.toContain('missing a value');
    const w = m.run('watch'); expect(w.said).not.toContain('missing a value'); expect(w.asked).not.toMatch(/restart/); expect(w.asked).not.toContain('--profile group');
    const s = m.run('start'); expect(s.code, s.said).toBe(0); expect([m.is('app'), m.is('sfu'), m.is('app', 'previous')]).toEqual(['old', null, null]); expect(s.asked).not.toMatch(/^build|^tag/m);
  });
  it('after going back all is said to be well, the new part is not left running, and the watch leaves it in peace', () => {
    const m = machine(); m.put('previous', 'old'); m.put('current', 'new', [...PARTS, 'sfu']); spawnSync(process.execPath, ['selfhost/setup.mjs', 'write', m.file], { env: m.env });
    const r = m.run('rollback', '--yes'); expect(r.code, r.said).toBe(0); expect([m.is('app'), m.is('sfu')]).toEqual(['old', null]); expect(r.asked).toMatch(/rm -sf sfu/);
    for (let i = 0; i < 2; i++) { const w = m.run('watch'); expect(w.asked).not.toMatch(/ restart /); expect(w.said).not.toMatch(/group calls/); }
  });
  it('with it in place it is looked at as the others, and when it fails it is said', () => {
    const m = machine(); m.put('current', 'new', [...PARTS, 'sfu']); spawnSync(process.execPath, ['selfhost/setup.mjs', 'write', m.file], { env: m.env });
    expect(m.run('start').asked).toContain('--profile group'); fs.writeFileSync(path.join(path.dirname(path.dirname(m.file)), 'probes'), 'new sfu: no answer\n');
    const s = m.run('start'); expect(s.code).toBe(1); expect(s.said).toContain('The server of the group calls: no answer');
  });
});

describe('ledgerchat.org, brought to a machine with nothing (docs/runbooks/mudanza.md)', () => {
  const SECRET = 'a-value-that-is-nobodys-business', APP = Object.fromEntries(['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'ENCLAVE_PIN_PEPPER', 'ENCLAVE_PIN_SECRET', 'PERSONHOOD_ID_SECRET'].map((k) => [k, SECRET]));
  /** The lists of the registries, invented: as many countries and blocks as there are. */
  let made = ''; const lists = () => { if (made) return made; const cc = ['US', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY', 'ES', 'RO', 'CN', 'BR', 'NG', ...Array.from({ length: 230 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`)]; let t = ''; for (let i = 0; i < 110_000; i++) t += `x|${cc[i % cc.length]}|ipv4|${1 + (i >> 16)}.${(i >> 8) & 255}.${i & 255}.0|256|2000|allocated|h\n`; for (let i = 0; i < 45_000; i++) t += `x|${cc[i % cc.length]}|ipv6|2a00:${i.toString(16)}::|32|2000|allocated|h\n`; return (made = t); };
  function empty() {
    const m = machine(), at = path.dirname(path.dirname(m.file)); fs.rmSync(path.join(at, 'state'), { recursive: true }); fs.rmSync(path.join(at, 'tags'), { recursive: true }); fs.mkdirSync(path.join(at, 'tags'));
    const open = path.join(at, 'open'), copy = path.join(at, 'app.dump'), list = path.join(at, 'lists'); fs.mkdirSync(open); fs.writeFileSync(copy, 'copy of a database'); fs.writeFileSync(list, lists());
    fs.writeFileSync(path.join(open, 'web.json'), JSON.stringify({ ...APP, DATABASE_URL: 'postgresql://p:w@pg.railway.internal/x' })); const state = () => (fs.existsSync(path.join(at, 'state')) ? fs.readdirSync(path.join(at, 'state')) : []);
    return { ...m, at, open, copy, list, state, outside: (version: string) => { fs.writeFileSync(path.join(open, 'pg.json'), JSON.stringify({ DATABASE_PUBLIC_URL: `postgresql://p:${SECRET}@there.example/x` })); fs.writeFileSync(path.join(at, 'version'), version); } };
  }
  it('builds the one of production, puts its database in place, and leaves no open secret behind nor on the screen', () => {
    const m = empty(), r = m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--mode', 'lan', '--yes'); expect(r.code, r.said).toBe(0);
    expect(r.asked).toMatch(/^build .*--target runner/m); expect(r.asked).toMatch(/--build-arg LEDGER_IMAGE=whole/); expect(r.asked).toMatch(/exec -T postgres sh -ec cat > \/tmp\/dump/); expect(m.state().filter((f) => f.startsWith('bring.'))).toEqual([]);
    expect(r.said).not.toContain(SECRET); expect(r.asked).not.toContain(SECRET); expect(fs.statSync(path.join(m.at, 'state/.env')).mode & 0o77).toBe(0); expect(fs.statSync(path.join(m.at, 'state/countries/countries.bin')).mode & 0o44).toBe(0o44);
  });
  it('reads the database where it is, and says so when it cannot', () => {
    const m = empty(); m.outside('160004\n'); const r = m.run('bring', m.open, '--countries', m.list, '--yes'); expect(r.code, r.said).toBe(0); expect(r.said).toContain('Reading the database where it is'); expect(r.said + r.asked).not.toContain(SECRET);
    for (const [version, why] of [['180001\n', 'is PostgreSQL 18'], ['', 'does not answer from here']]) { const n = empty(); n.outside(version); const q = n.run('bring', n.open, '--countries', n.list, '--yes'); expect(q.code).toBe(1); expect(q.said).toContain(why); expect(n.state().includes('.env')).toBe(false); }
    const n = empty(), q = n.run('bring', n.open, '--countries', n.list, '--yes'); expect(q.code).toBe(1); expect(q.said).toContain('no address of the database that can be reached');
  });
  it('stops before writing anything where there is a server already, with a copy that does not open, or with a secret missing', () => {
    const taken = empty(); fs.writeFileSync(path.join(taken.at, 'data'), ''); expect(taken.run('bring', taken.open, '--database', taken.copy, '--yes').said).toContain('There is a server here already');
    const broken = empty(); fs.writeFileSync(broken.copy, 'half of a'); const b = broken.run('bring', broken.open, '--database', broken.copy, '--yes'); expect(b.code).toBe(1); expect(b.said).toContain('does not open'); expect(broken.state().includes('.env')).toBe(false);
    const short = empty(); fs.writeFileSync(path.join(short.open, 'web.json'), JSON.stringify({ ...APP, PII_ENCRYPTION_KEY: '', DATABASE_URL: 'x' })); const s = short.run('bring', short.open, '--database', short.copy, '--yes'); expect(s.code).toBe(1); expect(s.said).toContain('PII_ENCRYPTION_KEY'); expect(short.state().filter((f) => f === '.env' || f.startsWith('bring.'))).toEqual([]);
    const nothing = empty(); fs.rmSync(path.join(nothing.open, 'web.json')); expect(nothing.run('bring', nothing.open, '--empty', '--yes').said).toContain('has no .json');
  });
});
