// @vitest-environment node
/**
 * ledgerchat.org itself, moved to a machine of ours (selfhost/site, `./ledgerchat bring`). The whole of it, with people inside, is played by
 * test/selfhost/move.sh in GitHub. Here, what has to be so for that not to lose or open anything.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterAll, describe, expect, it } from 'vitest';
import { read, write } from '../../../selfhost/setup.mjs';
import { buildArgs, change, databaseOutside, filesHome, said, services, siteFrom, unpack } from '../../../selfhost/site/bring.mjs';
import { geoClosed } from '@/lib/security/geoPolicy';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')); afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const NEEDED = Object.fromEntries(['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY', 'PII_ENCRYPTION_KEY', 'ENCLAVE_PIN_PEPPER', 'ENCLAVE_PIN_SECRET', 'PERSONHOOD_ID_SECRET'].map((k) => [k, `the ${k} of production`]));
const APP = { ...NEEDED, DATABASE_URL: 'postgresql://postgres:pw@pg.railway.internal:5432/railway', NEXT_PUBLIC_HUMAN_GATE: '1' };
/** What one folder says, after the .env that this kit writes and reads. */
async function moved(all: Record<string, Record<string, string>>, said = {}) {
  const at = fs.mkdtempSync(path.join(dir, 'x-')), file = path.join(at, '.env');
  await write(file, { domain: 'ledgerchat.org', profile: 'site', ...said }, siteFrom(all)); const v = read(file);
  return { file, v, site: unpack(v.SITE) as Record<string, string> };
}

describe('from the emergency folder to this kit', () => {
  it('every value that production was told arrives as it was, whatever is written in it', async () => {
    const odd = { A: `it's "two" $lines\nand \\n = #1`, B: ' spaces ', C: '€ñ中', D: '{"a":"$b"}', PRIVATE_PEM: '-----BEGIN-----\nab+/=\n-----END-----\n' };
    const { site } = await moved({ app: { ...APP, ...odd } });
    expect(site).toMatchObject({ ...NEEDED, ...odd });
  });
  it('what says where things are does not come, and what leads inside Railway is said by its name', async () => {
    const got = siteFrom({ app: { ...APP, RAILWAY_PROJECT_ID: 'x', PORT: '3000', REDIS_URL: 'redis://r.railway.internal', DATABASE_READ_URL: 'postgres://x', CLOUDFLARE_TURN_KEY_ID: 'k', CLOUDFLARE_SFU_APP_ID: 'k', TURN_URLS: 'turn:x', XMTP_GATEWAY: 'http://xmtp.railway.internal', SEALED: '*****', EMPTY: '', REF: '${{Postgres.URL}}', NODE_OPTIONS: '--x', MAINTENANCE_MODE: 'on' } });
    expect(Object.keys(got.site).sort()).toEqual([...Object.keys(NEEDED), 'NEXT_PUBLIC_HUMAN_GATE', 'NEXT_PUBLIC_STUN_URLS'].sort());
    expect(got.left.inside).toEqual(['XMTP_GATEWAY']); expect(got.left.unsaid).toEqual(['EMPTY']);
    // What the app had and Railway does not give is not the same as what was empty: it is said apart, and first.
    expect(got.left.hidden.sort()).toEqual(['REF', 'SEALED']); expect(got.left.closed).toEqual(['MAINTENANCE_MODE']);
    expect(said(got)).toMatch(/LOOK: Railway keeps them sealed[^\n]*SEALED/); expect(said(got)).toMatch(/LOOK: they lead inside Railway[^\n]*XMTP_GATEWAY/); for (const v of Object.values(NEEDED)) expect(said(got)).not.toContain(v);
  });
  it('without a secret that cannot be made again it stops, and names it; and it knows the app among the services', () => {
    const { PII_ENCRYPTION_KEY: _, ...short } = APP;
    expect(() => siteFrom({ app: short })).toThrow(/does not have PII_ENCRYPTION_KEY/); expect(() => siteFrom({ app: { ...APP, PERSONHOOD_ID_SECRET: '****' } })).toThrow(/PERSONHOOD_ID_SECRET/);
    // One that production may live without, but had: the same.
    expect(() => siteFrom({ app: { ...APP, ALPHA_INVITE_PEPPER: '*****' } })).toThrow(/ALPHA_INVITE_PEPPER/); expect(() => siteFrom({ app: { ...APP, VAPID_PRIVATE_KEY: '${{x.y}}' } })).toThrow(/VAPID_PRIVATE_KEY/);
    // If nobody has it, a new one, and it is said: the app does not start without.
    const made = siteFrom({ app: { ...APP, ENCRYPTION_KEY: '' } }, { short: true }); expect(made.made).toEqual(['ENCRYPTION_KEY']); expect(made.site.ENCRYPTION_KEY).toMatch(/^[0-9a-f]{96}$/); expect(said(made)).toMatch(/LOOK: made new[^\n]*ENCRYPTION_KEY/);
    expect(() => siteFrom({ trial: { ...APP, MORE: 'x', LEDGER_TEST_COPY: 'https://t.example' } })).toThrow(/copy for trials/); expect(siteFrom({ trial: { ...APP, MORE: 'x', LEDGER_TEST_COPY: 'https://t.example' }, web: APP }).app).toBe('web');
    expect(() => siteFrom({ app: { ...APP, WIRE_JWT_PRIVATE_JWK: 'not-a-key-but-secret' } })).toThrow(/^WIRE_JWT_PRIVATE_JWK is not a private key(?!.*secret)/);
    expect(() => siteFrom({ app: { ...APP, NEXT_PUBLIC_AZTEC_TOKENS: 'a\nb' } })).toThrow(/NEXT_PUBLIC_AZTEC_TOKENS.*line break/);
    expect(() => siteFrom({ relay: { RELAY_PUSH: '1' } })).toThrow(/None of its services is the app/);
    expect(siteFrom({ Postgres: { DATABASE_URL: 'x', PGPASSWORD: 'x' }, job: { DATABASE_URL: 'x', JWT_SECRET: 'y' }, web: APP }).app).toBe('web');
  });
  it('the alerts and the messages go on with their own keys: with others, no device would be woken and nobody would be let in', async () => {
    const jwk = { kty: 'EC', crv: 'P-256', x: 'xx', y: 'yy', d: 'dd', kid: 'wire-1' };
    const { v, site } = await moved({ web: { ...APP, NEXT_PUBLIC_WIRE: 'on', NEXT_PUBLIC_WIRE_URL: 'wss://somewhere.fly.dev', NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'open', VAPID_PRIVATE_KEY: 'shut', WIRE_JWT_PRIVATE_JWK: JSON.stringify(jwk) }, relay: { RELAY_PUSH: '1', RELAY_VAPID_PUBLIC_KEY: 'ro', RELAY_VAPID_PRIVATE_KEY: 'rs' } });
    expect([v.VAPID_PUBLIC_KEY, v.VAPID_PRIVATE_KEY, v.RELAY_VAPID_PUBLIC_KEY, v.RELAY_VAPID_PRIVATE_KEY]).toEqual(['open', 'shut', 'ro', 'rs']);
    expect(JSON.parse(v.WIRE_JWT_PRIVATE_JWK)).toEqual(jwk); expect(JSON.parse(v.WIRE_TOKEN_KEYS)).toEqual({ keys: [{ kty: 'EC', crv: 'P-256', x: 'xx', y: 'yy', kid: 'wire-1' }] }); expect(v.WIRE_TOKEN_KEYS).not.toContain('dd');
    expect(site.NEXT_PUBLIC_WIRE_URL).toBe('wss://ledgerchat.org/wire');
  });
  it('what is written stays when something else is changed, and nobody without the folder makes a ledgerchat.org', async () => {
    const { file, v } = await moved({ web: APP }); await write(file, { memory: '16000' }); const now = read(file);
    expect([now.SITE, now.PROFILE, now.HOST, now.JWT_SECRET]).toEqual([v.SITE, 'site', 'ledgerchat.org', v.JWT_SECRET]);
    await expect(write(path.join(dir, 'other'), { domain: 'ledgerchat.org' })).rejects.toThrow('not yours'); await expect(write(path.join(dir, 'other'), { domain: 'chat.ledgerchat.org' })).rejects.toThrow('not yours');
    await expect(write(path.join(dir, 'other'), { domain: 'chat.example.org', profile: 'site' })).rejects.toThrow('not yours');
  });
  it('the app is built with what the Dockerfile asks for, and no secret is among it', () => {
    const args = buildArgs(siteFrom({ web: { ...APP, NEXT_PUBLIC_PQ_DM: 'on', NEXT_PUBLIC_NOT_ASKED: 'x', ANTHROPIC_API_KEY: 'secret' } }).site, fs.readFileSync('Dockerfile', 'utf8'));
    expect(args).toEqual(['NEXT_PUBLIC_HUMAN_GATE=1', 'NEXT_PUBLIC_PQ_DM=on', 'NEXT_PUBLIC_STUN_URLS=stun:ledgerchat.org:3478']);
    for (const m of fs.readFileSync('Dockerfile', 'utf8').matchAll(/^ARG ([A-Z0-9_]+)/gm)) expect(m[1], m[1]).not.toMatch(/SECRET|PRIVATE_KEY|PASSWORD|PEPPER|DATABASE_URL|API_KEY/);
  });
  it('the database is read from outside only with an address that reaches it', () => {
    const at = (host: string, who = 'postgres:pw', name = 'railway') => ({ DATABASE_PUBLIC_URL: `postgresql://${who}@${host}/${name}` });
    expect(() => databaseOutside({ web: APP })).toThrow(/no address of the database of the app/);
    // The one of trials has the same tables, and comes first by its name: it is not the one of the app.
    const all = { '1-trial-web': { ...APP, LEDGER_TEST_COPY: 'https://t.example', DATABASE_URL: 'postgresql://postgres:other@pt.railway.internal/railway' }, '2-Postgres-prueba': at('trial.proxy.rlwy.net:222', 'postgres:other'), '3-xmtp': at('xmtp.proxy.rlwy.net:333', 'postgres:pw', 'xmtp'), '4-Postgres': at('mono.proxy.rlwy.net:111'), web: APP };
    expect(databaseOutside(all)).toEqual({ service: '4-Postgres', env: { PGHOST: 'mono.proxy.rlwy.net', PGPORT: '111', PGUSER: 'postgres', PGPASSWORD: 'pw', PGDATABASE: 'railway', PGSSLMODE: 'prefer' } });
    // Two that could be, or none that is: nobody guesses.
    expect(() => databaseOutside({ ...all, '5-other': at('another.proxy.rlwy.net:1') })).toThrow(/said in 2 places \(4-Postgres, 5-other\)/); expect(() => databaseOutside({ web: APP, x: at('mono.proxy.rlwy.net:111', 'postgres:nope') })).toThrow(/no address/);
    expect(() => databaseOutside({ web: { ...APP, DATABASE_URL: '${{Postgres.DATABASE_URL}}', DATABASE_URL_UNPOOLED: 'postgresql:///x' }, x: at('mono.proxy.rlwy.net:111') })).toThrow(/does not say which its database is/);
  });
  it('a rehearsal can reach nobody: neither the files of people, nor their alerts, nor their mail', async () => {
    const had = { ...APP, R2_BUCKET_NAME: 'b', RESEND_API_KEY: 'x', NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'open', VAPID_PRIVATE_KEY: 'shut', FEE_PAYER_PRIVATE_KEY: 'x', OPS_ALERT_EMAIL: 'x', SOME_WEBHOOK_URL: 'x', NEXT_PUBLIC_NAME: 'n' }, got = siteFrom({ web: had, relay: { RELAY_PUSH: '1', RELAY_VAPID_PUBLIC_KEY: 'a', RELAY_VAPID_PRIVATE_KEY: 'b' } }, { rehearsal: true });
    expect(got.left.reaches.sort()).toEqual(['FEE_PAYER_PRIVATE_KEY', 'OPS_ALERT_EMAIL', 'R2_BUCKET_NAME', 'RESEND_API_KEY', 'SOME_WEBHOOK_URL', 'VAPID_PRIVATE_KEY']); expect([got.alerts, got.relayAlerts]).toEqual([null, null]);
    // And it is built with the same as on the day, so what the rehearsal built is used then.
    const docker = fs.readFileSync('Dockerfile', 'utf8'); expect(buildArgs(got.site, docker)).toEqual(buildArgs(siteFrom({ web: had }).site, docker));
  });
  it('of the relay comes who may use it, and the rest is said', async () => {
    const { v } = await moved({ web: APP, relay: { RELAY_PUSH: 'token', RELAY_ACCESS_TOKENS: 'abc,def', RELAY_ALLOWED_ORIGINS: 'https://ledgerchat.org,https://other.example', RELAY_BLOB_DIR: '/x', RELAY_NAME: 'n' } });
    expect([v.RELAY_PUSH, v.RELAY_ACCESS_TOKENS, v.RELAY_ALLOWED_ORIGINS]).toEqual(['token', 'abc,def', 'https://ledgerchat.org,https://www.ledgerchat.org,https://other.example']);
    expect(siteFrom({ web: APP, relay: { RELAY_PUSH: '1', RELAY_BLOB_DIR: '/x' } }).left.relay).toEqual(['RELAY_BLOB_DIR']);
  });
  it('the operator can still change what the app is told, one by one, and knows when it has to be built again', () => {
    const docker = fs.readFileSync('Dockerfile', 'utf8'), site = siteFrom({ web: APP }).site;
    expect(change(site, 'MAINTENANCE_MODE', 'on', docker)).toEqual({ site: { ...site, MAINTENANCE_MODE: 'on' }, build: false }); expect(change({ ...site, X: '1' }, 'X', null, docker)).toEqual({ site, build: false }); expect(change(site, 'NEXT_PUBLIC_AZTEC_VALUE_MODE', 'exits-only', docker).build).toBe(true);
    for (const [k, v, why] of [['DATABASE_URL', 'x', /said by this kit/], ['JWT_SECRET', null, /does not start/], ['NOPE', null, /not told any/], ['lower', 'x', /not the name/], ['X', ' ', /empty/]] as const) expect(() => change(site, k, v, docker), k).toThrow(why);
  });
  it('a secret that is changed is changed where the app reads it', async () => {
    const { file, v } = await moved({ web: APP }); execFileSync(process.execPath, ['selfhost/setup.mjs', 'rotate', file, 'JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY'], { stdio: 'pipe' }); const now = read(file), site = unpack(now.SITE);
    for (const k of ['JWT_SECRET', 'NEXTAUTH_SECRET', 'ENCRYPTION_KEY']) { expect(site[k]).toBe(now[k]); expect(site[k]).not.toBe(APP[k as keyof typeof APP]); } expect(site.PII_ENCRYPTION_KEY).toBe(unpack(v.SITE).PII_ENCRYPTION_KEY);
  });
  it('a machine with IPv6 does not hide who comes: the door is only on IPv4', () => {
    expect(fs.readFileSync('selfhost/door.site.yml', 'utf8').match(/"[\d.:]+(?:\/udp)?"/g)).toEqual(['"0.0.0.0:80:80"', '"0.0.0.0:443:443"', '"0.0.0.0:443:443/udp"']);
  });
  it('the files come home in two steps, and the keys of the store go at the end', () => {
    const site = { A: '1', R2_ACCOUNT_ID: 'acc', R2_BUCKET_NAME: 'b', R2_OLD_BUCKET_NAME: 'older', NEXT_PUBLIC_R2_PUBLIC_URL: 'u' }, both = filesHome(site, 'both');
    expect(both).toEqual({ A: '1', NEXT_PUBLIC_R2_PUBLIC_URL: 'u', R2_OLD_ACCOUNT_ID: 'acc', R2_OLD_BUCKET_NAME: 'b', FILES_HERE: '1' }); expect(filesHome(both, 'both')).toEqual(both);
    expect(filesHome(both, 'here')).toEqual({ A: '1', NEXT_PUBLIC_R2_PUBLIC_URL: 'u', FILES_HERE: '1' }); expect(() => filesHome(site, 'here')).toThrow('not on their way'); expect(() => filesHome({ A: '1' }, 'both')).toThrow('here already');
  });
  it('a folder with a file that is not whole stops it', () => {
    const at = fs.mkdtempSync(path.join(dir, 'y-')); fs.writeFileSync(path.join(at, 'web.json'), '{"A":'); expect(() => services(at)).toThrow('web.json is not whole'); expect(() => services(path.join(at, 'no'))).toThrow('is not a folder');
  });
});

describe('the first program of the app', () => {
  const run = (env: Record<string, string>) => spawnSync(process.execPath, ['selfhost/site/run.cjs', process.execPath, '-e', 'console.log(JSON.stringify(process.env)); process.exit(7)'], { env, encoding: 'utf8' });
  const SITE = Buffer.from(JSON.stringify({ JWT_SECRET: 'of production', DATABASE_URL: 'of Railway', AZTEC_MAINNET_VERSION: 'of production' })).toString('base64');
  it('gives it what production said, over what the image brings, and under what this machine says', () => {
    const r = run({ SITE, OVER: 'DATABASE_URL NOT_HERE', DATABASE_URL: 'of here', AZTEC_MAINNET_VERSION: 'of the image', HOME: '/home/x' }), got = JSON.parse(r.stdout);
    expect(got).toMatchObject({ JWT_SECRET: 'of production', DATABASE_URL: 'of here', AZTEC_MAINNET_VERSION: 'of production', HOME: '/home/x' }); expect(Object.keys(got).filter((k) => ['SITE', 'OVER', 'NOT_HERE'].includes(k))).toEqual([]); expect(r.status).toBe(7);
  });
  it('and does not start without it', () => { const r = run({}); expect(r.status).toBe(1); expect(r.stdout).toBe(''); });
  it('each thing that this machine says is in both lists', () => {
    const app = /\n {2}app:\n([\s\S]*?)\n {2}relay:/.exec(fs.readFileSync('selfhost/site.yml', 'utf8'))![1], over = /OVER: >-\n([\s\S]*?)\n {6}[A-Z_]+:/.exec(app)![1].trim().split(/\s+/);
    expect(over.sort()).toEqual([...app.matchAll(/^ {6}([A-Z][A-Z0-9_]*):/gm)].map((m) => m[1]).filter((k) => !['SITE', 'OVER'].includes(k)).sort()); expect(app).toContain('environment: !override');
  });
});

describe('from which country somebody comes in, without asking anybody', () => {
  const lists = ['2|arin|1\narin|US|ipv4|3.0.0.0|16777216|2000|allocated|h\narin|US|ipv4|255.255.255.0|256|2|assigned|h\narin|US|ipv6|2600::|12|2000|allocated|h',
    '2|ripencc|1\nripencc|ES|ipv4|3.1.0.0|65536|2000|assigned|h\nripencc|RU|ipv4|5.8.0.0|2048|2000|allocated|h\nripencc||ipv4|5.8.8.0|256||available|\nripencc|ZZ|ipv4|5.8.9.0|256||reserved|\nripencc|RU|ipv6|2a00::|12|2000|allocated|h\nripencc|DE|ipv6|2a00:1450::|32|2000|allocated|h\nripencc|IR|ipv4|300.0.0.0|256|2000|allocated|h'];
  const { make, open, strange } = createRequire(import.meta.url)('../../../selfhost/site/countries.cjs');
  const file = path.join(dir, 'countries.bin'); fs.writeFileSync(file, make(lists)); const table = open(fs.readFileSync(file));

  it('the smallest block that has the address wins, and what is nobody\'s is of no country', () => {
    const said = (ips: string[]) => ips.map((ip) => table.of(ip) || '--').join(' ');
    expect(said(['2.255.255.255', '3.0.0.0', '3.0.255.255', '3.1.0.0', '3.1.255.255', '3.2.0.0', '3.255.255.255', '4.0.0.0', '255.255.255.255'])).toBe('-- US US ES ES US US -- US');
    expect(said(['5.8.0.0', '5.8.7.255', '5.8.8.1', '5.8.9.1', '::ffff:5.8.1.1'])).toBe('RU RU -- -- RU');
    expect(said(['2600:1::1', '2a00:1::1', '2a00:1450:4001::1', '2a00:1451::', '2a10::', '::1', '', 'x', '1.2.3', '1.2.3.4.5'])).toBe('US RU DE RU -- -- -- -- -- --');
  });
  it('a company says where its own are, and never of a large block; what is not a line of a list is nothing', () => {
    const t = open(make([...lists, '# ip,country\n3.0.7.0/28,ES,ES-MD,Madrid,\n3.0.8.0/28,,,,\n3.0.0.0/8,RU,,\n2600:1:2:3::/64,RO,RO-B,Bucharest,\n2600::/12,RU,,\n5.8.0.0/99,ES,,']));
    expect(['3.0.7.0', '3.0.7.15', '3.0.7.16', '3.0.8.1', '3.9.9.9', '2600:1:2:3::9', '2600:1:2:4::9', '5.8.0.1'].map((ip) => t.of(ip))).toEqual(['ES', 'ES', 'US', 'US', 'US', 'RO', 'US', 'RU']);
  });
  it('a registry that does not answer is asked for in the others, which keep a copy of its list, and then once more', async () => {
    const { bring } = createRequire(import.meta.url)('../../../selfhost/site/countries.cjs') as { bring: (who: string, get: (url: string) => Promise<Response>, wait: (ms: number) => Promise<unknown>) => Promise<string> };
    const slow = () => Promise.reject(Object.assign(new Error('fetch failed'), { cause: { code: 'ETIMEDOUT' } })), list = '2|afrinic|20270101|1|1|1|+0000\nafrinic|NG|ipv4|41.0.0.0|256|2000|allocated|h', asked: string[] = [], waits: number[] = [];
    // The first list of 1 January 2027: its own registry and the first copy did not answer.
    const got = await bring('afrinic', (u) => { asked.push(new URL(u).host); return asked.length < 3 ? slow() : Promise.resolve(new Response(list)); }, async (ms) => waits.push(ms));
    expect(got).toBe(list); expect(asked.length).toBe(3); expect(new Set(asked).size).toBe(3); expect(asked[0]).toBe('ftp.afrinic.net'); expect(waits).toEqual([]);
    // Nobody at first, and what comes is not a list, or is the one of another.
    asked.length = 0; await expect(bring('afrinic', (u) => { asked.push(u); return Promise.resolve(new Response(asked.length % 2 ? '<html>' : list.replaceAll('afrinic', 'arin'))); }, async (ms) => waits.push(ms))).rejects.toThrow('afrinic'); expect(waits.length).toBe(2); expect(asked.length).toBe(3 * new Set(asked).size);
    let n = 0; expect(await bring('ripencc', () => (++n <= new Set(asked).size ? slow() : Promise.resolve(new Response('2|ripencc|1'))), async () => {})).toBe('2|ripencc|1');
    expect(asked.some((u) => u.includes('/ripe-ncc/') || u.includes('/ripencc/'))).toBe(false);
  });
  it('the program itself asks for the five, and makes one table of them', () => {
    const net = path.join(dir, 'net.cjs'); fs.writeFileSync(net, `let n = 0; globalThis.fetch = async (u) => { const who = /delegated-([a-z]+)-/.exec(u)?.[1]; if (who === 'afrinic' && n++ === 0) throw Object.assign(new Error('x'), { cause: { code: 'ETIMEDOUT' } }); return new Response(who ? '2|' + who + '|1\\n' + who + '|US|ipv4|3.0.0.0|256|2|allocated|h' : ''); };`);
    const r = spawnSync(process.execPath, ['--require', net, 'selfhost/site/countries.cjs', 'make', path.join(dir, 'new.bin')], { encoding: 'utf8', timeout: 20_000 }); expect(r.stderr).toMatch(/the new table is strange \(only \d countries\)/);
  });
  it('a table that is not whole does not open, and one without the world in it does not take the place of the one of before', () => {
    const b = fs.readFileSync(file); expect(() => open(b.subarray(0, b.length - 1))).toThrow('not whole'); expect(() => open(Buffer.from('hello there, this is something else'))).toThrow('not a table');
    expect(strange(table)).toMatch(/only \d+ countries/);
    const good = { codes: [...Array(240)].map((_, i) => `${i}`).concat('US', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY', 'ES', 'RO', 'CN', 'BR', 'NG'), n4: 200_000, n6: 80_000 };
    expect(strange(good)).toBe(''); expect(strange({ ...good, codes: good.codes.filter((c) => c !== 'IR') })).toBe('nothing of IR'); expect(strange({ ...good, n4: 150_000 }, good)).toMatch('of before');
    const bad = path.join(dir, 'list'); fs.writeFileSync(bad, lists[0]); const r = spawnSync(process.execPath, ['selfhost/site/countries.cjs', 'make', file, bad], { encoding: 'utf8' });
    expect(r.status).toBe(1); expect(r.stderr).toContain('strange'); expect(fs.readFileSync(file).equals(b)).toBe(true);
  });

  /** A server of Node as the one of the app, with the country put before anything reads the request. */
  const server = (env: Record<string, string | undefined>, code = "require('http').createServer((q,r)=>r.end(JSON.stringify(q.headers))).listen(0,'127.0.0.1',function(){console.log(this.address().port)})") => new Promise<{ ask: (h: Record<string, string>) => Promise<Record<string, string>>; end: () => void }>((ok, no) => {
    const { spawn } = require('node:child_process') as typeof import('node:child_process'); const p = spawn(process.execPath, ['-e', code], { env: { PATH: process.env.PATH, NODE_OPTIONS: `--require=${path.resolve('selfhost/site/countries.cjs')}`, ...env } as NodeJS.ProcessEnv });
    let err = ''; p.stderr.on('data', (d) => { err += d; }); p.on('exit', (c) => no(new Error(`${c} ${err}`)));
    p.stdout.once('data', (d) => { const port = Number(String(d)); ok({ end: () => p.kill(), ask: (headers) => new Promise((yes) => { http.get({ port, host: '127.0.0.1', headers }, (r) => { let t = ''; r.on('data', (x) => { t += x; }).on('end', () => yes(JSON.parse(t))); }); }) }); });
  });
  it('every request of the app carries it, over whatever the visitor wrote; and the door that is closed to a country stays closed', async () => {
    const s = await server({ COUNTRIES_FILE: file });
    try {
      const of = async (h: Record<string, string>) => (await s.ask(h))['cf-ipcountry'];
      expect(await of({ 'x-forwarded-for': '5.8.0.9' })).toBe('RU'); expect(await of({ 'x-forwarded-for': '3.1.0.9, 5.8.0.9' })).toBe('RU');
      expect(await of({ 'x-forwarded-for': '5.8.0.9', 'cf-ipcountry': 'ES' })).toBe('RU'); expect((await s.ask({ 'x-forwarded-for': '5.8.0.9', 'x-vercel-ip-country': 'ES' }))['x-vercel-ip-country']).toBeUndefined();
      expect(await of({ 'x-forwarded-for': '9.9.9.9' })).toBe('XX'); expect(await of({})).toBe('XX');
      expect(geoClosed(await of({ 'x-forwarded-for': '5.8.0.9' }), '/chat')).toBe(true); expect(geoClosed(await of({ 'x-forwarded-for': '3.1.0.9' }), '/chat')).toBe(false);
    } finally { s.end(); }
  });
  it('without the table the app does not start: a door that cannot ask where from is not left open', async () => {
    await expect(server({ COUNTRIES_FILE: path.join(dir, 'none') })).rejects.toThrow(/ENOENT/);
    await expect(server({ COUNTRIES_FILE: 'package.json' })).rejects.toThrow(/not a table/);
    expect(fs.readFileSync('selfhost/site.yml', 'utf8')).toMatch(/--require=\/site\/countries\.cjs\n {6}COUNTRIES_FILE: \/countries\/countries\.bin/);
    // And the door writes who the visitor is, and takes out what only Cloudflare could say.
    const door = fs.readFileSync('selfhost/door/site.Caddyfile', 'utf8'); expect(door).toContain('header_up X-Forwarded-For {client_ip}'); for (const h of ['CF-IPCountry', 'X-Real-IP', 'X-Vercel-IP-Country']) expect(door).toContain(`request_header -${h}`); expect(door.match(/import nobody_says/g)).toHaveLength(2);
  });
  it('and without saying where the table is it does not start either', () => {
    const r = spawnSync(process.execPath, ['-e', '1'], { env: { PATH: process.env.PATH, NODE_OPTIONS: `--require=${path.resolve('selfhost/site/countries.cjs')}` } as NodeJS.ProcessEnv, encoding: 'utf8' });
    expect(r.status).not.toBe(0); expect(r.stderr).toContain('COUNTRIES_FILE');
  });
});

it('Docker takes the profile as it is written', () => {
  if (spawnSync('docker', ['compose', 'version']).status !== 0) return;
  const at = fs.mkdtempSync(path.join(dir, 'z-')); fs.writeFileSync(path.join(at, 'web.json'), JSON.stringify(APP)); execFileSync(process.execPath, ['selfhost/setup.mjs', 'site', path.join(at, '.env'), at, 'mode=lan'], { stdio: 'pipe' });
  const out = execFileSync('docker', ['compose', '--project-directory', 'selfhost', '--env-file', path.join(at, '.env'), '-f', 'selfhost/docker-compose.yml', '-f', 'selfhost/door.public.yml', '-f', 'selfhost/site.yml', '--profile', 'calls', 'config', '--format', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const { app, door, wire } = JSON.parse(out).services; expect(app.environment.LEDGER_SELF_HOST).toBeUndefined(); expect(app.environment.JWT_SECRET).toBeUndefined(); expect(unpack(app.environment.SITE).JWT_SECRET).toBe(APP.JWT_SECRET);
  expect(door.environment).toMatchObject({ SITE: 'ledgerchat.org, www.ledgerchat.org', RELAY_SITE: 'relay.ledgerchat.org', TLS: 'tls internal' }); expect(wire.environment.WIRE_ORIGINS).toBe('https://ledgerchat.org,https://www.ledgerchat.org');
});
