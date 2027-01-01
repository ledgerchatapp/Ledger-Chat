/**
 * The order that puts our message server on fly.io (scripts/wire/deploy.mjs), against a `fly` that only remembers what it was
 * asked. What matters: nothing is made without a yes, no password or key is shown, and it goes on from where it was cut.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

const FAKE = `
import fs from 'node:fs';
const file = process.env.FAKE_STATE, s = JSON.parse(fs.readFileSync(file, 'utf8')), a = process.argv.slice(2), line = a.join(' ');
const input = a[1] === 'import' ? fs.readFileSync(0, 'utf8') : '';
s.asked.push(input ? line + ' < ' + input.replace(/\\{.*\\}/, '{…}').trim() : line);
const is = (t) => line.startsWith(t), value = (n) => a[a.indexOf(n) + 1];
let code = 0, out = '';
if (is('auth whoami')) code = s.out ? 1 : 0;
else if (line.endsWith('--help')) out = s.old ? 'Usage' : '--json --hide-connection-string';
else if (is('apps list')) out = JSON.stringify(s.apps.map((Name) => ({ Name, Organization: { Slug: 'casa' } })));
else if (is('apps create')) s.apps.push(a[2]);
else if (is('mpg list')) out = JSON.stringify(s.dbs.map((Name) => ({ Id: 'id-' + Name, Name })));
else if (is('mpg create')) { if (s.failOnce) { delete s.failOnce; code = 1; process.stderr.write('no more databases on this plan'); } else { s.dbs.push(value('--name')); out = JSON.stringify({ connection_string: 'postgres://fly-user:CONTRASENA@direct.x/fly-db' }); } }
else if (is('mpg attach')) s.secrets.push(value('--variable-name'));
else if (is('secrets list')) out = JSON.stringify(s.secrets.map((name) => ({ name })));
else if (is('secrets import')) { s.secrets.push(input.split('=')[0]); s.given = input; }
fs.writeFileSync(file, JSON.stringify(s));
process.stdout.write(out);
process.exitCode = code;
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-'));
/** The source of the server, of which only this file is read here. */
const source = path.join(dir, 'wire');
const state = path.join(dir, 'state.json'), fly = path.join(dir, 'fly.mjs');
let keys: string, server: http.Server, host: string, greeting = 'xx org.ledgerchat.wire xx';
const now = () => JSON.parse(fs.readFileSync(state, 'utf8'));
const put = (o: object) => fs.writeFileSync(state, JSON.stringify({ apps: ['ledgerchat-xmtp'], dbs: ['ledgerchat-xmtp-db'], secrets: [], asked: [], ...o }));
function run(answer: string, ...args: string[]) {
  return new Promise<{ code: number | null; text: string }>((ok) => {
    const p = spawn(process.execPath, ['scripts/wire/deploy.mjs', ...args], { env: { ...process.env, NODE_OPTIONS: '', WIRE_SOURCE: source, FLY: fly, FAKE_STATE: state, WIRE_KEYS_FOLDER: keys, WIRE_HOST: host } });
    let text = '';
    p.stdout.on('data', (d) => { text += d; });
    p.stderr.on('data', (d) => { text += d; });
    p.stdin.end(`${answer}\n`);
    p.on('close', (code) => ok({ code, text }));
  });
}
const made = () => now().asked.filter((l: string) => !/list|--help|whoami/.test(l)).map((l: string) => l.replaceAll(source, './wire'));

describe('our message server on fly.io, with one order', () => {
  beforeAll(async () => {
    fs.writeFileSync(fly, FAKE);
    fs.mkdirSync(path.join(source, 'infra/wire'), { recursive: true });
    fs.writeFileSync(path.join(source, 'infra/wire/fly.toml'), 'WIRE_ORIGINS = "https://ledgerchat.org,https://www.ledgerchat.org"\nWIRE_NAME = "org.ledgerchat.wire"\n');
    server = http.createServer();
    new WebSocketServer({ server }).on('connection', (ws) => ws.send(Buffer.from(greeting)));
    await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
    host = `ws://127.0.0.1:${(server.address() as { port: number }).port}/`;
  });
  afterAll(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  beforeEach(() => { keys = fs.mkdtempSync(path.join(dir, 'keys-')); greeting = 'xx org.ledgerchat.wire xx'; put({}); });

  it('says what it costs and does nothing without a yes', async () => {
    const { code, text } = await run('no');
    expect(code).toBe(0);
    expect(text).toMatch(/13 \$ al mes[\s\S]*No he hecho nada/);
    expect(made()).toEqual([]);
    expect(fs.readdirSync(keys)).toEqual([]);
  });

  it('makes everything in order, shows no password and no key, and says what is left', async () => {
    const { code, text } = await run('SI');
    expect(code, text).toBe(0);
    expect(made()).toEqual([
      'apps create ledgerchat-wire --org casa',
      'mpg create --name ledgerchat-wire-db --org casa --region fra --plan dev-256 --json',
      'mpg attach id-ledgerchat-wire-db -a ledgerchat-wire --variable-name WIRE_DATABASE_URL --username fly-user --database fly-db --hide-connection-string',
      "secrets import -a ledgerchat-wire --stage < WIRE_TOKEN_KEYS='{…}'",
      'deploy ./wire/engine --config ./wire/infra/wire/fly.toml --dockerfile ./wire/infra/wire/Dockerfile --remote-only --wait-timeout 20m',
      'scale count 2 -a ledgerchat-wire --yes',
    ]);
    const secret = JSON.parse(fs.readFileSync(path.join(keys, 'private.jwk.json'), 'utf8'));
    expect(text).not.toContain('CONTRASENA');
    expect(text).not.toContain(secret.d);
    expect(now().given).toContain(secret.kid);
    expect(now().given).not.toContain(secret.d);
    expect(text).toContain('WIRE_JWT_PRIVATE_JWK');
  });

  it('goes on from where it was cut, with the same key and no second database', async () => {
    put({ failOnce: true });
    const first = await run('SI');
    expect(first.code).toBe(1);
    expect(first.text).toMatch(/no more databases[\s\S]*sigue donde estaba/);
    expect((await run('SI')).code).toBe(0);
    const key = fs.readFileSync(path.join(keys, 'private.jwk.json'), 'utf8');
    const { text } = await run('SI');
    expect(text).toContain('No añade coste');
    expect(fs.readFileSync(path.join(keys, 'private.jwk.json'), 'utf8')).toBe(key);
    expect(now().dbs).toEqual(['ledgerchat-xmtp-db', 'ledgerchat-wire-db']);
    expect(made().slice(-2).map((l: string) => l.split(' ')[0])).toEqual(['deploy', 'scale']);
  });

  it('lets the pages of a test copy in for that deployment, beside ours, and refuses an address that is not one', async () => {
    put({ apps: ['ledgerchat-wire'], dbs: ['ledgerchat-wire-db'], secrets: ['WIRE_DATABASE_URL', 'WIRE_TOKEN_KEYS'] });
    const { code, text } = await run('SI', '--test-copy', 'https://copia.up.railway.app/');
    expect(code).toBe(0);
    expect(text).toContain('https://copia.up.railway.app');
    expect(made()[0]).toMatch(/^deploy .*--env WIRE_ORIGINS=https:\/\/ledgerchat\.org,https:\/\/www\.ledgerchat\.org,https:\/\/copia\.up\.railway\.app$/);
    // The next one, without saying it, is the one of always.
    put({ apps: ['ledgerchat-wire'], dbs: ['ledgerchat-wire-db'], secrets: ['WIRE_DATABASE_URL', 'WIRE_TOKEN_KEYS'] });
    await run('SI');
    expect(made()[0]).not.toContain('--env');
    for (const bad of ['', 'copia', 'http://copia.app', 'https://copia.app/chat', 'https://a.app,https://b.app']) {
      put({});
      expect(await run('SI', '--test-copy', bad)).toMatchObject({ code: 1 });
      expect(now().asked).toEqual([]);
    }
  });

  it('only looks with --check, and takes no other server for ours', async () => {
    put({ apps: ['ledgerchat-wire'], dbs: ['ledgerchat-wire-db'] });
    expect((await run('', '--check')).text).toContain('contesta, y es el nuestro');
    greeting = 'hello';
    expect((await run('', '--check')).text).toContain('no contesta');
    expect(made()).toEqual([]);
  });

  it('stops before anything without a session, with an old fly, or without an organization', async () => {
    for (const [o, says] of [[{ out: true }, 'fly auth login'], [{ old: true }, 'fly version upgrade'], [{ apps: [] }, '--org']] as const) {
      put(o);
      const { code, text } = await run('SI');
      expect([code, text.includes(says)]).toEqual([1, true]);
      expect(made()).toEqual([]);
    }
  });
});
