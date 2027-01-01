/**
 * The version of the message engine that this app uses (scripts/wire/source.txt), and the script that brings it (scripts/wire/source.sh).
 * With a repository made here: nobody is asked. That the real one is in its main, the workflow "Message engine" says.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const COPIES = {
  'infra/wire/after-restore.sql': 'infra/wire/after-restore.sql',
  'engine/licenses.json': 'scripts/wire/engine-licenses.json',
  'scripts/wire/new-key.mjs': 'scripts/wire/new-key.mjs',
  'engine/crates/wire-server/tests/fixtures/app-token.json': 'test/fixtures/wire/app-token.json',
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'source-'));
const engine = path.join(dir, 'engine-repository'), app = path.join(dir, 'app');
const git = (at: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { cwd: at, encoding: 'utf8' }).trim();
const write = (file: string, text: string) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
/** A new version of the engine, in the branch that is open. */
function version(text: string) {
  for (const f of Object.keys(COPIES)) write(path.join(engine, f), `${text} ${f}\n`);
  git(engine, 'add', '-A');
  git(engine, 'commit', '-qm', text);
  return git(engine, 'rev-parse', 'HEAD');
}
const say = (commit: string) => write(path.join(app, 'scripts/wire/source.txt'), `${engine} ${commit}\n`);
function run(...args: string[]) {
  const r = spawnSync('sh', [path.join(app, 'scripts/wire/source.sh'), ...args], { encoding: 'utf8', cwd: dir });
  return { code: r.status, text: r.stdout + r.stderr };
}
const there = (f: string) => fs.readFileSync(path.join(app, f), 'utf8');

describe.skipIf(process.platform === 'win32')('the version of the engine', () => {
  let first: string, second: string, aside: string;
  beforeAll(() => {
    fs.mkdirSync(engine, { recursive: true });
    git(engine, 'init', '-q', '-b', 'main');
    // As GitHub does, any commit can be asked for by its number.
    git(engine, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
    first = version('first');
    second = version('second');
    git(engine, 'checkout', '-qb', 'aside');
    aside = version('aside');
    git(engine, 'checkout', '-q', 'main');
    // The app is a repository too: wire/ inside it must not be taken for it.
    fs.mkdirSync(path.join(app, 'scripts/wire'), { recursive: true });
    fs.copyFileSync('scripts/wire/source.sh', path.join(app, 'scripts/wire/source.sh'));
    git(app, 'init', '-q');
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('the file says one repository and one whole commit, and what is kept here is there', () => {
    expect(fs.readFileSync('scripts/wire/source.txt', 'utf8')).toMatch(/^https:\/\/github\.com\/ledgerchatapp\/Ledger-Chat-Wire\.git [0-9a-f]{40}\n$/);
    for (const f of Object.values(COPIES)) expect(fs.existsSync(f), f).toBe(true);
    expect(fs.existsSync('engine')).toBe(false);
  });
  it('brings the one that is said and no other, also over another one', () => {
    for (const commit of [first, second, first]) {
      say(commit);
      expect(run().text).toContain(commit);
      expect(git(path.join(app, 'wire'), 'rev-parse', 'HEAD')).toBe(commit);
    }
    expect(there('wire/engine/licenses.json')).toContain('first');
    expect(run(path.join(dir, 'elsewhere')).code).toBe(0);
    expect(fs.existsSync(path.join(dir, 'elsewhere/engine/licenses.json'))).toBe(true);
  });
  it('a change of version brings its files, and a file that is not the one of there is seen', () => {
    expect(run('use', second).code).toBe(0);
    for (const [from, as] of Object.entries(COPIES)) expect(there(as)).toBe(`second ${from}\n`);
    expect(run('check')).toMatchObject({ code: 0 });
    fs.appendFileSync(path.join(app, 'infra/wire/after-restore.sql'), 'DROP TABLE entry;\n');
    const r = run('check');
    expect(r.code).toBe(1);
    expect(r.text).toContain('infra/wire/after-restore.sql');
    expect(run('use', second).code).toBe(0);
  });
  it('a version that is not in main is told of', () => {
    expect(run('use', aside).code).toBe(0);
    const r = run('check');
    expect(r.code).toBe(1);
    expect(r.text).toContain('is not in main');
    expect(run('use', second).code).toBe(0);
  });
  it('half a number, one that does not exist and a name are refused, and nothing is written', () => {
    for (const bad of ['', 'main', second.slice(0, 12), 'f'.repeat(40), `${second.slice(0, 39)}G`]) {
      expect(run('use', bad).code, bad).not.toBe(0);
      expect(there('scripts/wire/source.txt'), bad).toBe(`${engine} ${second}\n`);
    }
  });
  it('the changes of somebody are not lost nor used in silence', () => {
    fs.appendFileSync(path.join(app, 'wire/engine/licenses.json'), 'mine');
    expect(run()).toMatchObject({ code: 1, text: expect.stringContaining('there are changes of yours') });
    say(first);
    expect(run().code).toBe(1);
    expect(there('wire/engine/licenses.json')).toContain('mine');
  });
});
