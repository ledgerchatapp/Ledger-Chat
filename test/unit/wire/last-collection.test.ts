/**
 * The last collection (lib/wire/import/collect.ts), piece by piece. That it brings everything, with the old engine and a real browser, is
 * scripts/wire/last-collection.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { wireAccount } from '@/lib/wire/account';
import { bringOld, type Call, type OldFiles } from '@/lib/wire/import/bring';
import { CLOSES } from '@/lib/wire/import/closes';
import { AGAIN_MS, BUSY_MS, databaseNow, EVERY_MS, HOSTS, keepCollecting, LIMIT_MS, LONG_ENOUGH_MS, type Remembered, type Took } from '@/lib/wire/import/collect';
import { InMemory } from '@/lib/wire/import/in-memory';
import { oldNews } from '@/lib/wire/import/news';
import { KEPT_HERE, onlyReads, READS } from '@/lib/wire/import/only-reads';
import type { SyncHandle } from '@/lib/xmtp/db-rollback';
import { arrives as oneMore, changed } from '../../wire/old-db';

const INBOX = 'ab'.repeat(32), ANA = `0x${'1a'.repeat(20)}`;

describe('when it is done', () => {
  beforeEach(() => { vi.useFakeTimers({ now: Date.UTC(2027, 0, 19, 10) }); });
  afterEach(() => { oldNews.read(); vi.useRealTimers(); });
  /** Someone with the app open: `says` is how each try ends, and the last one goes on for ever. */
  function person(says: Took[], more: { remembered?: Remembered; db?: string | null; online?: () => boolean } = {}) {
    const limits: number[] = [];
    let kept = more.remembered ?? null, brought = 0, settled = 0;
    const stop = keepCollecting({
      brought: async () => { brought++; },
      database: async () => (more.db === undefined ? 'a.db3' : more.db),
      settled: async () => { settled++; },
      take: async (_, limit) => { limits.push(limit); return says[Math.min(limits.length, says.length) - 1]!; },
      memory: { get: () => kept, set: (r) => { kept = r; } },
      online: more.online ?? (() => true),
    });
    return { limits, stop, kept: () => kept, brought: () => brought, settled: () => settled > 0, pass: (ms: number) => vi.advanceTimersByTimeAsync(ms) };
  }

  it('on opening the app, and every six hours, without a word', async () => {
    const p = person(['whole']);
    await p.pass(0);
    expect([p.limits.length, p.brought(), oldNews.get()]).toEqual([1, 1, null]);
    await p.pass(EVERY_MS - 1_000);
    expect(p.limits).toHaveLength(1);
    await p.pass(1_000);
    expect(p.limits).toHaveLength(2);
    p.stop();
    await p.pass(EVERY_MS * 3);
    expect(p.limits).toHaveLength(2);
  });
  it('the groups of before go on once all of it has come, and not with a part', async () => {
    const p = person(['part', 'failed', 'whole']);
    await p.pass(0);
    expect(p.settled()).toBe(false);
    await p.pass(AGAIN_MS);
    expect([p.limits.length, p.settled()]).toEqual([2, false]);
    await p.pass(AGAIN_MS);
    expect([p.limits.length, p.settled()]).toEqual([3, true]);
    p.stop();
  });
  it('and if it never comes, after a day of trying, also if the app was closed meanwhile', async () => {
    const p = person(['failed']);
    await p.pass(LONG_ENOUGH_MS - AGAIN_MS);
    expect(p.settled()).toBe(false);
    p.stop();
    const q = person(['failed'], { remembered: p.kept()! });
    await q.pass(0);
    expect(q.settled()).toBe(false);
    await q.pass(2 * AGAIN_MS);
    expect(q.settled()).toBe(true);
    q.stop();
  });
  it('at once where there is no database, where it was whole a while ago, and once that network has closed', async () => {
    for (const p of [person(['part'], { db: null }), person(['part'], { remembered: { whole: Date.now() - 60_000, missing: false, told: false } })]) { await p.pass(0); expect([p.limits.length, p.settled()]).toEqual([0, true]); p.stop(); }
    vi.setSystemTime(CLOSES);
    const late = person(['part']);
    await late.pass(0);
    expect([late.limits.length, late.settled()]).toEqual([0, true]);
    late.stop();
  });
  it('not again if the app is opened a while later: when the six hours are over', async () => {
    const p = person(['whole'], { remembered: { whole: Date.now() - EVERY_MS / 2, missing: false, told: false } });
    await p.pass(EVERY_MS / 2 - 1_000);
    expect(p.limits).toHaveLength(0);
    await p.pass(1_000);
    expect(p.limits).toHaveLength(1);
  });
  it('a bad one is told, tried again by itself and with the button, and forgotten when one goes well', async () => {
    const p = person(['failed', 'failed', 'whole']);
    await p.pass(0);
    expect(oldNews.get()?.what).toBe('missing');
    expect(p.kept()).toMatchObject({ missing: true });
    await p.pass(AGAIN_MS);
    expect(p.limits).toHaveLength(2);
    const news = oldNews.get();
    if (news?.what === 'missing') news.again();
    await p.pass(0);
    expect([p.limits.length, oldNews.get(), p.kept()?.missing]).toEqual([3, null, false]);
  });
  it('who has read it is not told again every ten minutes', async () => {
    const p = person(['failed']);
    await p.pass(0);
    oldNews.read();
    await p.pass(AGAIN_MS * 3);
    expect([p.limits.length, oldNews.get()]).toEqual([4, null]);
  });
  it('one that did not have time has twice as much the next time', async () => {
    const p = person(['part']);
    await p.pass(AGAIN_MS * 6);
    expect(p.limits.slice(0, 5)).toEqual([1, 2, 4, 8, 8].map((n) => n * LIMIT_MS));
  });
  it('another window with the files is waited for, and told if it stays', async () => {
    const p = person(['busy']);
    await p.pass(BUSY_MS);
    expect([p.limits.length, oldNews.get()]).toEqual([2, null]);
    await p.pass(BUSY_MS);
    expect([p.limits.length, oldNews.get()?.what]).toEqual([3, 'missing']);
  });
  it('without a connection nothing is tried and nobody is alarmed', async () => {
    let on = false;
    const p = person(['whole'], { online: () => on });
    await p.pass(BUSY_MS * 5);
    expect([p.limits.length, oldNews.get()]).toEqual([0, null]);
    on = true;
    await p.pass(BUSY_MS);
    expect(p.limits).toHaveLength(1);
  });
  it('who has no database of before is never asked anything', async () => {
    const p = person(['failed'], { db: null });
    await p.pass(EVERY_MS * 4);
    expect([p.limits.length, oldNews.get()]).toEqual([0, null]);
  });
  it('from 1 February nothing is tried, also with the app open from before', async () => {
    vi.setSystemTime(CLOSES - 1_000);
    const p = person(['failed']);
    await p.pass(0);
    expect(p.limits).toHaveLength(1);
    await p.pass(AGAIN_MS * 10);
    expect([p.limits.length, oldNews.get()?.what]).toEqual([1, 'late']);
  });
  it('then, who may have lost something is told once, and who has not is told nothing', async () => {
    vi.setSystemTime(CLOSES);
    const late = person(['whole']);
    await late.pass(0);
    expect([late.limits.length, oldNews.get()?.what]).toEqual([0, 'late']);
    oldNews.read();
    const again = person(['whole'], { remembered: late.kept()! });
    await again.pass(0);
    const well = person(['whole'], { remembered: { whole: CLOSES - EVERY_MS, missing: false, told: false } });
    await well.pass(0);
    expect(oldNews.get()).toBeNull();
  });
  it('the day is the one that XMTP Labs has said', () => { expect(new Date(CLOSES).toISOString()).toBe('2027-02-01T00:00:00.000Z'); });
});

describe('which database', () => {
  const mark = JSON.stringify({ [`/xmtp-production-${INBOX}.db3`]: {}, [`xmtp-production-${ANA}-g2.db3`]: {}, [`xmtp-dev-${INBOX}.db3`]: {} });
  it('the one that the version of before would open', () => {
    expect(databaseNow(mark, 'production', ANA, 0)).toBe(`xmtp-production-${INBOX}.db3`);
    expect(databaseNow(mark, 'production', ANA.toUpperCase().replace('0X', '0x'), 2)).toBe(`xmtp-production-${ANA}-g2.db3`);
    // A device that started again and never opened the new one: the one of before was taken out of the account.
    expect(databaseNow(mark, 'production', ANA, 1)).toBeNull();
    for (const none of ['', '{}', 'not json']) expect(databaseNow(none, 'production', ANA, 0)).toBeNull();
  });
  it('at the addresses of the SDK', () => {
    const sdk = readFileSync('node_modules/@xmtp/browser-sdk/dist/index.d.ts', 'utf8').match(/declare const ApiUrls: \{([^}]*)\}/)![1]!;
    expect(HOSTS).toEqual(Object.fromEntries([...sdk.matchAll(/readonly (\w+): "([^"]+)"/g)].map(([, k, v]) => [k, v])));
  });
});

describe('what leaves the browser', () => {
  const HOST = 'https://api.production.xmtp.network:5558', HERE = 'https://ledgerchat.org/_next/static/chunks/w.js';
  const frame = (flag: number, text: string) => { const b = new TextEncoder().encode(text); return [flag, 0, 0, 0, b.length, ...b]; };
  const ok = () => new Response(new Uint8Array([...frame(0, 'abc'), ...frame(0x80, 'grpc-status:0\r\n')]));
  function gate(answer: () => Response | Promise<Response> = ok) {
    const left: string[] = [], stopped: string[] = [];
    let unanswered = 0;
    const real = vi.fn(async (input: RequestInfo | URL) => { left.push(String(input instanceof Request ? input.url : input)); return answer(); });
    const f = onlyReads(real as unknown as typeof fetch, HOST, HERE, { stopped: (w) => stopped.push(w), unanswered: () => { unanswered++; } });
    return { f, left, stopped, unanswered: () => unanswered, ask: (method: string) => f(new Request(`${HOST}/xmtp.mls.api.v1.MlsApi/${method}`, { method: 'POST', body: 'x' })) };
  }

  it('the questions, and the files of this site', async () => {
    const g = gate();
    for (const m of READS) expect(new Uint8Array(await (await g.ask(m)).arrayBuffer()).length, m).toBeGreaterThan(10);
    await g.f('/_next/static/media/engine.wasm');
    expect([g.left.length, g.stopped, g.unanswered()]).toEqual([READS.size + 1, [], 0]);
  });
  it('nothing that changes anything, nor what nobody knew of, nor to anybody else', async () => {
    const g = gate();
    for (const m of KEPT_HERE) expect(new TextDecoder().decode(await (await g.ask(m)).arrayBuffer()), m).toContain('grpc-status:0');
    for (const m of ['RegisterInstallation', 'PublishIdentityUpdate', 'RevokeInstallation', 'SomethingNew', 'SendGroupMessages2']) expect((await g.ask(m)).headers.get('grpc-status'), m).toBe('7');
    await g.f('https://message-history.production.ephemera.network/upload', { method: 'POST', body: 'x' });
    await g.f('https://elsewhere.example/GetInboxIds', { method: 'POST', body: 'x' });
    await g.f(`${HOST}/GetInboxIds`); // not as they are asked
    await g.f('/api/anything', { method: 'POST', body: 'x' });
    expect(g.left).toEqual([]);
    expect(g.stopped).toContain('RegisterInstallation');
  });
  it('everything that the engine can send is on one of the two sides', () => {
    // The methods of its own network, as they are written in the engine: a new version with another one makes this fail.
    const engine = readFileSync('node_modules/@xmtp/wasm-bindings/dist/bindings_wasm_bg.wasm').toString('latin1');
    for (const m of [...READS, ...KEPT_HERE]) expect(engine.includes(m), m).toBe(true);
    for (const m of KEPT_HERE) expect(READS.has(m)).toBe(false);
  });
  it('a question without a good answer is counted, whatever way it fails', async () => {
    const bad: [string, () => Response | Promise<Response>][] = [
      ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['503', () => new Response('', { status: 503 })],
      ['no, in a header', () => new Response(null, { headers: { 'grpc-status': '8' } })],
      ['no, at the end', () => new Response(new Uint8Array([...frame(0, 'abc'), ...frame(0x80, 'grpc-status:14\r\n')]))],
      ['cut in the middle', () => new Response(new Uint8Array([...frame(0, 'abc')]))],
      ['nothing', () => new Response('')],
    ];
    for (const [name, answer] of bad) {
      const g = gate(answer);
      await g.ask('QueryGroupMessages').catch(() => {});
      expect(g.unanswered(), name).toBe(1);
    }
  });
});

describe('what reaches the disk', () => {
  /** A file as the browser gives it, that nobody may write. */
  const real = (bytes: Uint8Array): SyncHandle => ({
    getSize: () => bytes.length,
    read(into, { at }) { const b = bytes.subarray(at, at + into.length); into.set(b); return b.length; },
    write() { throw new Error('written'); }, truncate() { throw new Error('cut'); }, flush() { throw new Error('flushed'); },
  });
  it('nothing, and what is read is what was written: against a file of a few lines, whatever is done to it', () => {
    let seed = 7;
    // mulberry32: always the same worlds, and no pattern in the small numbers.
    const r = (n: number) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
    for (let world = 0; world < 60; world++) {
      const first = Uint8Array.from({ length: r(20_000) }, () => r(256)), before = first.slice();
      const mine = new InMemory(real(first));
      let plain = first.slice();
      let copy: InMemory | null = null, then = plain;
      for (let step = 0; step < 120; step++) {
        const what = r(10), at = r(plain.length + 5_000);
        if (what < 5) {
          const b = Uint8Array.from({ length: r(9_000) }, () => r(256));
          mine.write(b, { at });
          const next = new Uint8Array(b.length ? Math.max(plain.length, at + b.length) : plain.length);
          next.set(plain);
          if (b.length) next.set(b, at);
          plain = next;
        } else if (what === 5) {
          const size = r(plain.length + 3_000), next = new Uint8Array(size);
          next.set(plain.subarray(0, size));
          mine.truncate(size);
          plain = next;
        } else if (what === 6 && !copy) { copy = mine.copy(); then = plain.slice(); } else {
          const into = new Uint8Array(r(9_000)).fill(9), n = mine.read(into, { at });
          expect(n).toBe(Math.max(0, Math.min(into.length, plain.length - at)));
          expect(Buffer.compare(into.subarray(0, n), plain.subarray(at, at + n))).toBe(0);
        }
        expect(mine.getSize()).toBe(plain.length);
      }
      if (copy) { const into = new Uint8Array(then.length); expect(copy.read(into, { at: 0 })).toBe(then.length); expect(Buffer.compare(into, then)).toBe(0); }
      expect(Buffer.compare(first, before)).toBe(0);
    }
  });
});

describe('from where it goes on', () => {
  const FILE = 'test/fixtures/wire/old-xmtp.db.gz';
  const known = JSON.parse(readFileSync(`${FILE}.json`, 'utf8')) as { address: string; chats: { dm: string } };
  const bytes = new Uint8Array(gunzipSync(readFileSync(FILE)));
  const after = (change: (db: DatabaseSync) => void) => changed(bytes, change);
  const arrives = (db: DatabaseSync, text: string) => oneMore(db, known.chats.dm, text);
  const files = (b: Uint8Array): OldFiles => ({ files: [{ name: 'xmtp-production-x.db3', source: { size: b.length, read: (at, n) => b.subarray(at, at + n) } }], close() {} });
  async function bring(b: Uint8Array, mark = '', passing = false) {
    const got = { texts: [] as string[], marks: [] as string[] };
    const call = (async (name: string, a: any) => {
      if (name === 'oldMark') return { mark, messages: 0 };
      if (name === 'chats') return [];
      if (name === 'set') return null;
      got.texts.push(...(a.messages ?? []).map((m: { text: string }) => m.text));
      got.marks.push(a.mark);
      return { leftOut: 0, messages: got.texts.length };
    }) as unknown as Call;
    await bringOld({ me: wireAccount(known.address)!, call, open: async () => files(b), rest: async () => true, passing });
    return { texts: got.texts, mark: got.marks.at(-1) ?? mark, marks: new Set(got.marks) };
  }
  it('a message that takes the number of one that disappeared is not passed over', async () => {
    const first = await bring(bytes);
    const same = after((db) => {
      const last = () => Number((db.prepare('SELECT max(rowid) AS n FROM group_messages').get() as { n: number }).n);
      const was = last();
      db.prepare('DELETE FROM group_messages WHERE rowid = ?').run(was);
      arrives(db, 'new one.');
      expect(last()).toBe(was); // SQLite gives it again: this is the case
    });
    expect((await bring(same, first.mark)).texts).toContain('new one.');
  });
  it('and if nothing was deleted, only the new ones are read', async () => {
    const first = await bring(bytes);
    const more = after((db) => { arrives(db, 'one more'); arrives(db, 'and more'); });
    expect((await bring(more, first.mark)).texts).toEqual(['one more', 'and more']);
    // With a mark of the version before this one, that did not say whose the row was: from the start, and the engine keeps each one once.
    const old = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(first.mark) as Record<string, object>).map(([k, v]) => [k, { ...v, last: undefined }])));
    expect((await bring(more, old)).texts.length).toBe(first.texts.length + 2);
  });
  it('what is read in passing does not move the mark, which is of the files of the disk', async () => {
    const first = await bring(bytes);
    const passing = await bring(after((db) => arrives(db, 'one more')), first.mark, true);
    expect([passing.texts, [...passing.marks]]).toEqual([['one more'], [first.mark]]);
  });
});
