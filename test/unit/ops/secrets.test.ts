import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, run by the operator with node
import { change, client, inHistory, looksSecret, plan, readServices, report, searchable, BY_HAND, OURS } from '../../../scripts/ops/secrets.mjs';

/** The tool that changes the keys of production (scripts/ops/secrets.mjs), against a Railway that is not real. */
const v = (name: string) => `${name.toLowerCase()}-made-up-value-for-this-test-0123456789`;
const DB = `postgresql://app:${v('dbpass')}@db.example:5432/app`;
type Service = { id: string; name: string; value: Record<string, string>; raw: Record<string, string> };
const service = (id: string, vars: Record<string, string>, refs: Record<string, string> = {}): Service => ({ id, name: id, value: { ...vars }, raw: { ...vars, ...refs } });
const web = (extra: Record<string, string> = {}, refs = {}) => service('web', { DATABASE_URL: DB, JWT_SECRET: v('jwt'), NEXTAUTH_SECRET: v('next'), ENCRYPTION_KEY: v('enc'), PERSONHOOD_ID_SECRET: v('person'), ...extra }, refs);
const known = new Set(['DATABASE_URL', 'RESEND_API_KEY', ...Object.keys(OURS), ...Object.keys(BY_HAND)]);
const row = (rows: any[], name: string) => rows.find((r) => r.name === name);
const mock = (services: Service[], deaf = false) => {
  const sent: Array<{ op: string; input: any }> = [];
  const fetchImpl = async (_url: string, init: any) => {
    const { query, variables } = JSON.parse(init.body);
    const s = services.find((x) => x.id === (variables.serviceId ?? variables.input?.serviceId));
    let data: any = {};
    if (query.includes('projectToken')) data = { projectToken: { projectId: 'p', environmentId: 'e' } };
    else if (query.includes('project(id')) data = { project: { services: { edges: services.map(({ id, name }) => ({ node: { id, name } })) } } };
    else if (query.includes('variables(')) data = { variables: { ...(variables.unrendered ? s!.raw : s!.value) } };
    else {
      const op = /(variableCollectionUpsert|variableDelete|serviceInstanceRedeploy)\(/.exec(query)![1];
      sent.push({ op, input: variables.input ?? variables });
      if (op === 'variableCollectionUpsert' && !deaf) { Object.assign(s!.value, variables.input.variables); Object.assign(s!.raw, variables.input.variables); }
      if (op === 'variableDelete') { delete s!.value[variables.input.name]; delete s!.raw[variables.input.name]; }
    }
    return new Response(JSON.stringify({ data }), { status: 200 });
  };
  return { sent, ask: client({ fetchImpl: fetchImpl as any, env: { RAILWAY_TOKEN: 'x' } }) };
};

describe('what to do with each key', () => {
  it('changes ours when they were in the history, and leaves the rest alone', () => {
    const rows = plan([web()], new Set([v('jwt')]), known);
    expect(row(rows, 'JWT_SECRET')).toMatchObject({ do: 'new', write: ['web'], exposed: true });
    expect(row(rows, 'NEXTAUTH_SECRET').do).toBe('fine');
    expect(row(rows, 'DATABASE_URL').do).toBe('fine');
  });
  it('never makes a new one of those that lose something, even in the open', () => {
    const vars = Object.fromEntries(Object.keys(BY_HAND).map((k) => [k, v(k)]));
    const rows = plan([web(vars)], new Set(Object.values(vars)), known);
    for (const k of Object.keys(BY_HAND)) expect(row(rows, k), k).toMatchObject({ do: 'hand', write: [] });
  });
  it('adds a missing one only when that switches nothing on', () => {
    const w = web(); delete w.value.ENCRYPTION_KEY; delete w.raw.ENCRYPTION_KEY;
    const rows = plan([w], new Set(), known);
    expect(row(rows, 'ENCRYPTION_KEY')).toMatchObject({ do: 'new', write: ['web'] });
    for (const k of ['ADMIN_SECRET', 'CRON_SECRET', 'AGENT_KEY_PEPPER', 'DOCUMENT_SEAL_KEY']) expect(row(rows, k), k).toMatchObject({ do: 'closed', write: [] });
  });
  it('changes every pasted copy of one value, and never writes over a reference', () => {
    const cron = service('cron', { JWT_SECRET: v('jwt') });
    const linked = service('other', { JWT_SECRET: v('jwt') }, { JWT_SECRET: '${{web.JWT_SECRET}}' });
    expect(row(plan([web(), cron, linked], new Set([v('jwt')]), known), 'JWT_SECRET').write).toEqual(['web', 'cron']);
    expect(row(plan([web(), service('cron', { JWT_SECRET: v('another') })], new Set([v('jwt')]), known), 'JWT_SECRET')).toMatchObject({ do: 'hand', write: [] });
  });
  it('finds the password inside an address and says where it is pasted', () => {
    expect(searchable(DB)).toContain(v('dbpass'));
    expect(searchable(JSON.stringify({ kty: 'OKP', d: v('jwk') }))).toContain(v('jwk'));
    const rows = plan([web({}, { DATABASE_URL: '${{Postgres.DATABASE_URL}}' }), service('pooler', { DATABASE_URL: DB })], new Set([v('dbpass')]), known);
    expect(row(rows, 'DATABASE_URL')).toMatchObject({ do: 'database', copies: ['pooler'], write: [] });
  });
  it('deletes only from the app, and only what was in the open and nobody reads', () => {
    const rows = plan([web({ RETIRED_API_KEY: v('retired'), OLD_API_KEY: v('old'), RESEND_API_KEY: v('resend') }), service('calls', { RELAY_TURN_SECRET: v('turn') })], new Set([v('retired'), v('resend'), v('turn')]), known);
    expect(row(rows, 'RETIRED_API_KEY')).toMatchObject({ do: 'delete', write: ['web'] });
    expect(row(rows, 'OLD_API_KEY').do).toBe('fine');
    expect(row(rows, 'RESEND_API_KEY').do).toBe('elsewhere');
    expect(row(rows, 'RELAY_TURN_SECRET').do).toBe('hand');
  });
  it('knows a secret by its name', () => {
    for (const n of ['JWT_SECRET', 'DATABASE_URL', 'ALPHA_INVITE_PEPPER', 'JWT_EDDSA_PRIVATE_JWK']) expect(looksSecret(n)).toBe(true);
    for (const n of ['NEXT_PUBLIC_NAMES_LOG_KEY', 'PORT', 'JWT_EDDSA_PUBLIC_JWK', 'RAILWAY_PRIVATE_DOMAIN', 'RAILWAY_SERVICE_KEYHOLE_URL', 'XMTP_JWKS_URL']) expect(looksSecret(n)).toBe(false);
  });
});

describe('against Railway', () => {
  it('reads without changing, and the report holds no value', async () => {
    const services = [web({ RETIRED_API_KEY: v('retired'), RESEND_API_KEY: v('resend') })], { ask, sent } = mock(services);
    const read = await readServices(ask, {});
    const text = report(plan(read.services, new Set([v('jwt'), v('retired'), v('resend'), v('dbpass')]), known));
    expect(sent).toEqual([]);
    for (const value of Object.values(services[0].value)) for (const s of searchable(value)) expect(text).not.toContain(s);
    expect(text).toContain('JWT_SECRET');
  });
  it('writes without replacing the others nor deploying each time, and deploys once at the end', async () => {
    const services = [web({ RETIRED_API_KEY: v('retired') })], { ask, sent } = mock(services);
    const { where, services: read } = await readServices(ask, {});
    await change(ask, where, plan(read, new Set([v('jwt'), v('retired')]), known));
    expect(sent.map((s) => s.op)).toEqual(['variableCollectionUpsert', 'variableDelete', 'serviceInstanceRedeploy']);
    expect(sent[0].input).toMatchObject({ projectId: 'p', environmentId: 'e', serviceId: 'web', replace: false, skipDeploys: true });
    expect(Object.keys(sent[0].input.variables)).toEqual(['JWT_SECRET']);
    expect(services[0].value.JWT_SECRET).toMatch(/^[\w-]{64}$/);
    expect(services[0].value.PERSONHOOD_ID_SECRET).toBe(v('person'));
  });
  it('gives each key its own value', async () => {
    const w = web(), { ask } = mock([w]);
    w.value.NEXTAUTH_SECRET = w.raw.NEXTAUTH_SECRET = w.value.JWT_SECRET;
    const { where, services } = await readServices(ask, {});
    await change(ask, where, plan(services, new Set([v('jwt')]), known));
    expect(w.value.NEXTAUTH_SECRET).not.toBe(w.value.JWT_SECRET);
  });
  it('does not deploy when what it wrote is not there', async () => {
    const { ask, sent } = mock([web()], true);
    const { where, services } = await readServices(ask, {});
    await expect(change(ask, where, plan(services, new Set([v('jwt')]), known))).rejects.toThrow('No se ha desplegado nada');
    expect(sent.some((s) => s.op === 'serviceInstanceRedeploy')).toBe(false);
  });
  it('an error of Railway does not repeat what was sent', async () => {
    const ask = client({ fetchImpl: (async () => new Response(JSON.stringify({ errors: [{ message: `bad ${v('jwt')}` }] }), { status: 400 })) as any, env: {} });
    await expect(ask('mutation { x }')).rejects.toThrow(/^Railway ha contestado 400: bad …$/);
  });
});

describe('the history', () => {
  let dir = '';
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'secrets-'));
    git('init', '-q'); git('config', 'user.email', 'a@example.com'); git('config', 'user.name', 'a'); git('config', 'commit.gpgsign', 'false');
    writeFileSync(path.join(dir, 'x.bat'), `set JWT_SECRET=${v('jwt')}\n`); git('add', '.'); git('commit', '-qm', 'one');
    writeFileSync(path.join(dir, 'empty'), ''); writeFileSync(path.join(dir, 'pic'), Buffer.concat([Buffer.from([0]), Buffer.from(v('enc'))]));
    writeFileSync(path.join(dir, 'long.txt'), `${'line of text\n'.repeat(40_000)}${v('person')}\n`);
    writeFileSync(path.join(dir, 'x.bat'), 'nothing\n'); git('add', '.'); git('commit', '-qm', 'two');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it('finds what was deleted, and only that', async () => {
    // Also at the end of a file that comes in several pieces. Images are not read, and an empty file is not the end.
    expect([...(await inHistory([v('jwt'), v('next'), v('enc'), v('person')], dir))].sort()).toEqual([v('jwt'), v('person')]);
  });
});
