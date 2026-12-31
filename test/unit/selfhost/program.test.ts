// @vitest-environment node
/** What ./ledgerchat decides when versions change, over a docker that is not one (test/selfhost/not-docker.sh). With the real one: .github/workflows/selfhost.yml. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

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
