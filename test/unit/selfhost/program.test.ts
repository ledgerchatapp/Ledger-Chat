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

describe('a small copy each few minutes, over the whole one', () => {
  const copies = (m: ReturnType<typeof machine>) => fs.readdirSync(path.join(path.dirname(m.file), 'backups')).sort();
  it('the first is whole, the ones after it only carry what is new, and both are put back together', () => {
    const m = machine(), at = path.dirname(path.dirname(m.file)), dir = path.join(at, 'state/backups'); expect(m.run('backup', '--short', '--quiet').code).toBe(0); expect(copies(m)).toHaveLength(1); expect(copies(m)[0]).not.toContain('short');
    const s = m.run('backup', '--short', '--quiet'); expect(s.code, s.said).toBe(0); const [short] = copies(m).filter((f) => f.includes('.short.')); expect(short).toBeTruthy(); expect(s.said.trim().endsWith(short)).toBe(true);
    // Somewhere else, with its key: a machine that is not this one.
    const n = machine(), there = path.dirname(path.dirname(n.file)), took = path.join(there, 'took'); fs.mkdirSync(took); fs.rmSync(n.file); for (const f of copies(m)) fs.copyFileSync(path.join(dir, f), path.join(took, f)); n.env.LEDGERCHAT_BACKUP_KEY = path.join(there, 'key'); fs.copyFileSync(path.join(at, 'state/backup.key'), n.env.LEDGERCHAT_BACKUP_KEY);
    const r = n.run('restore', path.join(took, short), '--yes'); expect(r.said).toContain('Put back'); expect(fs.readFileSync(path.join(there, 'files'), 'utf8')).toMatch(/^all files\nnew files \d+\n$/);
  });
  it('without the whole one that it leans on it says so, before anything is stopped or changed', () => {
    const m = machine(); m.run('backup', '--short', '--quiet'); m.run('backup', '--short', '--quiet'); const dir = path.join(path.dirname(m.file), 'backups'), [short] = copies(m).filter((f) => f.includes('.short.')), [whole] = copies(m).filter((f) => !f.includes('.short.')); fs.rmSync(path.join(dir, whole));
    for (const o of [['restore', path.join(dir, short), '--yes'], ['backup', '--check', path.join(dir, short)]]) { const r = m.run(...o); expect(r.code).toBe(1); expect(r.said).toContain(whole); expect(r.asked).not.toMatch(/ stop |DROP DATABASE IF EXISTS (?!check_)/); }
  });
  it('twelve stay, a new whole one takes away the ones of before, and one that is two days old is not leaned on', () => {
    const m = machine(), dir = path.join(path.dirname(m.file), 'backups'); m.run('backup', '--quiet'); const [whole] = copies(m), stem = whole.replace(/-\d{8}-\d{6}\.ledgerchat$/, '');
    for (let i = 10; i < 30; i++) fs.writeFileSync(path.join(dir, `${stem}-20260101-0000${i}.short.ledgerchat`), 'x'); m.run('backup', '--short', '--quiet'); expect(copies(m).filter((f) => f.includes('.short.'))).toHaveLength(12);
    m.run('backup', '--quiet'); expect(copies(m).filter((f) => f.includes('.short.'))).toHaveLength(0); expect(copies(m).length).toBeGreaterThan(0);
    for (const f of copies(m)) fs.rmSync(path.join(dir, f)); fs.writeFileSync(path.join(dir, `${stem}-20260101-000000.ledgerchat`), 'x'); m.run('backup', '--short', '--quiet'); expect(copies(m).some((f) => f.includes('.short.'))).toBe(false); expect(copies(m)).toHaveLength(2);
  });
});

describe('ledgerchat.org, brought to a machine with nothing (docs/runbooks/mudanza.md)', () => {
  const SECRET = 'a-value-that-is-nobodys-business', APP = Object.fromEntries(['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'ENCLAVE_PIN_PEPPER', 'ENCLAVE_PIN_SECRET', 'PERSONHOOD_ID_SECRET'].map((k) => [k, SECRET]));
  /** The lists of the registries, invented: as many countries and blocks as there are. */
  let made = ''; const lists = () => { if (made) return made; const cc = ['US', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY', 'ES', 'RO', 'CN', 'BR', 'NG', ...Array.from({ length: 230 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`)]; let t = ''; for (let i = 0; i < 110_000; i++) t += `x|${cc[i % cc.length]}|ipv4|${1 + (i >> 16)}.${(i >> 8) & 255}.${i & 255}.0|256|2000|allocated|h\n`; for (let i = 0; i < 45_000; i++) t += `x|${cc[i % cc.length]}|ipv6|2a00:${i.toString(16)}::|32|2000|allocated|h\n`; return (made = t); };
  function empty() {
    const m = machine(), at = path.dirname(path.dirname(m.file)); fs.rmSync(path.join(at, 'state'), { recursive: true }); fs.rmSync(path.join(at, 'tags'), { recursive: true }); fs.mkdirSync(path.join(at, 'tags'));
    const open = path.join(at, 'open'), copy = path.join(at, 'app.dump'), list = path.join(at, 'lists'); fs.mkdirSync(open); fs.writeFileSync(copy, 'copy of a database'); fs.writeFileSync(list, lists());
    fs.writeFileSync(path.join(open, 'web.json'), JSON.stringify({ ...APP, DATABASE_URL: `postgresql://p:${SECRET}@pg.railway.internal/x` })); const state = () => (fs.existsSync(path.join(at, 'state')) ? fs.readdirSync(path.join(at, 'state')) : []);
    return { ...m, at, open, copy, list, state, outside: (version: string) => { fs.writeFileSync(path.join(open, 'pg.json'), JSON.stringify({ DATABASE_PUBLIC_URL: `postgresql://p:${SECRET}@there.example/x` })); fs.writeFileSync(path.join(at, 'version'), version); } };
  }
  // With something changed and not committed no version has a name, and then it is always built.
  const named = spawnSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).stdout === '';
  const at = (host: string, pw = SECRET) => ({ DATABASE_PUBLIC_URL: `postgresql://p:${pw}@${host}/x` });
  it('builds the one of production, puts its database in place, says how many are in it, and leaves no open secret behind nor on the screen', () => {
    const m = empty(), r = m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--mode', 'lan', '--yes'); expect(r.code, r.said).toBe(0);
    expect(r.asked).toMatch(/^build .*--target runner/m); expect(r.asked).toMatch(/--build-arg LEDGER_IMAGE=whole/); expect(fs.readFileSync(path.join(m.at, 'restored'), 'utf8')).toBe('copy of a database'); expect(m.state().filter((f) => /^bring/.test(f))).toEqual([]);
    expect(r.said).toContain('Accounts: 7, the last one of 2026-12-31 10:00'); expect(r.said).toContain('No messages of our own engine have come');
    expect(r.said).not.toContain(SECRET); expect(r.asked).not.toContain(SECRET); expect(fs.statSync(path.join(m.at, 'state/.env')).mode & 0o77).toBe(0); expect(fs.statSync(path.join(m.at, 'state/countries/countries.bin')).mode & 0o44).toBe(0o44);
  });
  it('reads the database of the app where it is, and not the one of trials that is beside it', () => {
    const m = empty(); m.outside('160004\n'); fs.writeFileSync(path.join(m.open, 'a-trial.json'), JSON.stringify(at('trial.example', 'other')));
    const r = m.run('bring', m.open, '--countries', m.list, '--yes'); expect(r.code, r.said).toBe(0); expect(r.said).toContain('the one of «pg»'); expect(fs.readFileSync(path.join(m.at, 'restored'), 'utf8')).toBe('copy of there.example\n'); expect(r.said + r.asked).not.toContain(SECRET);
    for (const [version, why] of [['180001\n', 'is PostgreSQL 18'], ['', 'does not answer from here']]) { const n = empty(); n.outside(version); const q = n.run('bring', n.open, '--countries', n.list, '--yes'); expect(q.code).toBe(1); expect(q.said).toContain(why); expect(n.state().filter((f) => f === '.env' || /^bring/.test(f))).toEqual([]); }
    const two = empty(); two.outside('160004\n'); fs.writeFileSync(path.join(two.open, 'pg2.json'), JSON.stringify(at('second.example'))); const q = two.run('bring', two.open, '--yes'); expect(q.code).toBe(1); expect(q.said).toContain('said in 2 places (pg, pg2)');
    const none = empty(), z = none.run('bring', none.open, '--yes'); expect(z.code).toBe(1); expect(z.said).toContain('no address of the database of the app');
  });
  it('when it fails half way nobody can open it empty, and the same order begins again without building again', () => {
    for (const how of ['no-room', 'half']) {
      const m = empty(); fs.writeFileSync(path.join(m.at, how), ''); const bring = () => m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes');
      expect(bring().code, how).toBe(1); for (const o of ['start', 'watch', 'install', 'restart']) { const r = m.run(o, '--yes'); expect(r.code, `${how} ${o}`).toBe(1); expect(r.said).toContain('The move did not end'); expect(r.asked).not.toMatch(/compose .*up /); }
      fs.rmSync(path.join(m.at, how)); fs.writeFileSync(path.join(m.at, 'data'), ''); const cleared = m.run('uninstall', '--delete-data', '--yes'); expect(cleared.code, cleared.said).toBe(0); fs.rmSync(path.join(m.at, 'data'));
      const again = bring(); expect(again.code, again.said).toBe(0); if (named) expect(/^build /m.test(again.asked), how).toBe(how === 'no-room'); expect(m.run('start').code).toBe(0);
    }
  });
  it('fewer people than there were, and it is not opened', () => { const m = empty(); m.outside('160004\n'); fs.writeFileSync(path.join(m.at, 'came'), '6 2026-12-30 10:00\n'); const r = m.run('bring', m.open, '--countries', m.list, '--yes'); expect(r.code).toBe(1); expect(r.said).toContain('There were 7 accounts, and 6 have come'); expect(m.run('start').code).toBe(1); });
  it('on the day, what the rehearsal built is used if it is the same, and built again if something of what it is told has changed', () => {
    const m = empty(), bring = (...a: string[]) => m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes', ...a); expect(bring('--rehearsal').code).toBe(0); expect(m.run('uninstall', '--delete-data', '--yes').code).toBe(0);
    const same = bring(); expect(same.code, same.said).toBe(0); if (named) expect(same.asked).not.toMatch(/^build /m); expect(m.run('uninstall', '--delete-data', '--yes').code).toBe(0);
    fs.writeFileSync(path.join(m.open, 'web.json'), JSON.stringify({ ...APP, NEXT_PUBLIC_AZTEC_VALUE_MODE: 'exits-only', DATABASE_URL: `postgresql://p:${SECRET}@pg.railway.internal/x` })); expect(bring().asked).toMatch(/^build .*NEXT_PUBLIC_AZTEC_VALUE_MODE=exits-only/m);
  });
  it('messages of our own engine are not left behind in silence', () => {
    const m = empty(); fs.writeFileSync(path.join(m.open, 'web.json'), JSON.stringify({ ...APP, NEXT_PUBLIC_WIRE: 'on', DATABASE_URL: 'postgresql://p:w@pg.railway.internal/x' })); const go = (...a: string[]) => m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes', ...a);
    const r = go(); expect(r.code).toBe(1); expect(r.said).toContain('I was given no copy of its messages'); expect(m.state().filter((f) => f === '.env' || /^bring/.test(f))).toEqual([]); expect(go('--no-wire').code).toBe(0);
  });
  it('one value of what the app is told is changed without being seen, and the app is built again only when it is inside', () => {
    const m = empty(); expect(m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes').code).toBe(0); const set = (what: string[], v = '') => { fs.rmSync(path.join(m.at, 'log'), { force: true }); const r = spawnSync('bash', ['selfhost/ledgerchat', ...what], { env: m.env, encoding: 'utf8', input: v }); return { code: r.status, said: r.stdout + r.stderr, asked: fs.readFileSync(path.join(m.at, 'log'), 'utf8') }; };
    const a = set(['set', 'MAINTENANCE_MODE'], 'on\n'); expect(a.code, a.said).toBe(0); expect(a.asked).not.toMatch(/^build /m); expect(set(['set']).said).toContain('MAINTENANCE_MODE'); const b = set(['set', 'NEXT_PUBLIC_AZTEC_VALUE_MODE'], 'exits-only'); expect(b.asked).toMatch(/^build .*VALUE_MODE=exits-only/m); expect(set(['unset', 'MAINTENANCE_MODE']).code).toBe(0); expect(set(['set']).said).not.toContain('MAINTENANCE_MODE'); expect(set(['set', 'DATABASE_URL'], 'x').code).toBe(1);
  });
  it('stops before writing anything where there is a server already, with a copy that is cut, or with a secret missing', () => {
    const taken = empty(); fs.writeFileSync(path.join(taken.at, 'data'), ''); expect(taken.run('bring', taken.open, '--database', taken.copy, '--yes').said).toContain('There is a server here already');
    const broken = empty(); fs.writeFileSync(broken.copy, 'half of a'); const b = broken.run('bring', broken.open, '--database', broken.copy, '--yes'); expect(b.code).toBe(1); expect(b.said).toContain('is not whole'); expect(broken.state().includes('.env')).toBe(false);
    const short = empty(); fs.writeFileSync(path.join(short.open, 'web.json'), JSON.stringify({ ...APP, PII_ENCRYPTION_KEY: '', DATABASE_URL: 'x' })); const s = short.run('bring', short.open, '--database', short.copy, '--yes'); expect(s.code).toBe(1); expect(s.said).toContain('PII_ENCRYPTION_KEY'); expect(short.state().filter((f) => f === '.env' || /^bring/.test(f))).toEqual([]);
    const nothing = empty(); fs.rmSync(path.join(nothing.open, 'web.json')); expect(nothing.run('bring', nothing.open, '--empty', '--yes').said).toContain('has no .json');
  });
  it('the table of countries gets old, and it is said once', () => {
    const m = empty(); expect(m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes').code).toBe(0); expect(m.run('watch').said).not.toContain('table of countries');
    const at = path.join(m.at, 'state/countries/countries.bin'), t = fs.readFileSync(at); t.writeDoubleLE(Date.now() - 40 * 86_400_000, 4); fs.writeFileSync(at, t);
    expect(m.run('watch').said).toContain('the table of countries is 40 days old'); expect(m.run('watch').said).not.toContain('days old');
  });
  it('an order that the power cut leaves its open copy there, and the next one takes it away', () => {
    const m = empty(); fs.mkdirSync(path.join(m.at, 'state/bring.Ab12Cd'), { recursive: true }); fs.writeFileSync(path.join(m.at, 'state/bring.Ab12Cd/x'), SECRET); m.run('bring', m.open, '--database', m.copy, '--countries', m.list, '--yes'); expect(m.state().filter((f) => /^bring/.test(f))).toEqual([]);
  });
});
