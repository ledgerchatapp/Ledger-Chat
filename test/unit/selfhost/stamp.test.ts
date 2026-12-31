/** One build for every server (scripts/selfhost/stamp.mjs): the address of each is written in it later, whole or not at all. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { humanGateBuilt } from '@/lib/g8/humanGate';
import { BUILD, NO_KEY, NOWHERE, press, stamp } from '../../../scripts/selfhost/stamp.mjs';

const HOST = 'chat.example.org', KEY = `B${'k'.repeat(86)}`;
let dir: string;
const put = (f: string, b: string | Buffer) => { const p = path.join(dir, f); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, b); return p; };
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'stamp-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); vi.unstubAllEnvs(); });

describe('the address of a server', () => {
  it('goes everywhere, also in what was compressed beforehand, and touches nothing else', () => {
    const text = `a="https://${NOWHERE}";b="wss://${NOWHERE}/wire";c="stun:${NOWHERE}:3478";k="${NO_KEY}";d="ledgerchat.org"`, wasm = Buffer.from([0, 97, 115, 109, 255, 254]);
    const js = put('static/a.js', text), other = put('static/b.js', 'x'), bin = put('static/c.wasm', wasm);
    for (const [end, make] of Object.entries(press)) { writeFileSync(js + end, make(Buffer.from(text))); writeFileSync(other + end, 'as it was'); }
    const server = put('server.js', `{"env":{"NEXT_PUBLIC_APP_URL":"https://${NOWHERE}"}}`);
    expect(stamp(HOST, KEY, path.join(dir, 'static'), server)).toBe(2);
    const now = `a="https://${HOST}";b="wss://${HOST}/wire";c="stun:${HOST}:3478";k="${KEY}";d="ledgerchat.org"`;
    expect(readFileSync(js, 'utf8')).toBe(now);
    expect(zlib.brotliDecompressSync(readFileSync(`${js}.br`)).toString()).toBe(now);
    expect(zlib.gunzipSync(readFileSync(`${js}.gz`)).toString()).toBe(now);
    expect([readFileSync(`${other}.br`, 'utf8'), readFileSync(bin).equals(wasm), readFileSync(server, 'utf8').includes(HOST)]).toEqual(['as it was', true, true]);
  });
  it('is not written twice, nor where it would break a page, nor when it is not one', () => {
    put('a.js', `"${NOWHERE}"`); stamp(HOST, KEY, dir);
    expect(() => stamp('other.example.org', KEY, dir)).toThrow(/already belongs/);
    for (const bad of [NOWHERE, 'x', 'a b.org', '10.0.0.1', "a'.org", 'https://a.org', '']) expect(() => stamp(bad, KEY, dir), bad).toThrow(/not the name/);
    for (const bad of ['', 'short', `${KEY}"`, NO_KEY.slice(1)]) expect(() => stamp(HOST, bad, dir), bad).toThrow(/public key/);
    put('b.js', `"${NOWHERE}"`); put('page.rsc', `1:T4a2,${NOWHERE}`);
    expect(() => stamp(HOST, KEY, dir)).toThrow(/drawn beforehand/);
  });
  it('is one that cannot exist until then, and its key is as long as a real one', () => {
    expect(NOWHERE.endsWith('.invalid')).toBe(true);
    expect(NO_KEY).toHaveLength(87);
    for (const [k, v] of Object.entries(BUILD)) if (/URL|RELAYS|WAKE|SELF_HOST/.test(k)) expect(v, k).toContain(NOWHERE);
  });
});

describe('one build for both ways in', () => {
  it('the person is asked to prove that they are one only where anybody may come in', () => {
    const asks = (host: string, access: string) => { vi.stubEnv('NEXT_PUBLIC_SELF_HOST', host); vi.stubEnv('SELF_HOST_ACCESS', access); return humanGateBuilt('1'); };
    expect([asks(`https://${HOST}`, 'invite'), asks(`https://${HOST}`, ''), asks(`https://${HOST}`, 'open')]).toEqual([false, false, true]);
    expect([asks('', ''), asks('', 'invite')]).toEqual([true, true]); // ledgerchat.org, as it was
  });
});
