/**
 * The log of accounts in the app (WIRE_SPEC.md §12, attack W3): the key goes from the build to the engine, and with it the app believes nothing
 * of what the message server says of anybody's devices without its proof. The attacks on the log itself are in engine/crates/wire-sim; here,
 * that the app uses it and that the person is told.
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { WireLink, WireNote } from '@/lib/wire/core';
import { logNews, tellLog, whatLogSays } from '@/lib/wire/log';
import { comeIn, Runner } from '@/lib/wire/runner';
import { wireAccount } from '@/lib/wire/account';
import { built, LOG_KEY, NativeCore, Server } from './native';

if (process.env.WIRE_BIN && !built) throw new Error('the programs of the engine are not in WIRE_BIN');

const ends: (() => void)[] = [];
interface Phone { runner: Runner; account: string; notes: WireNote[]; off(): void }
async function phone(server: Server, log: string | null, key = generatePrivateKey()): Promise<Phone> {
  const wallet = privateKeyToAccount(key);
  const core = await NativeCore.open(wallet.address);
  const runner = new Runner({ core, connect: server.connect, token: async () => 't', sign: (message) => wallet.signMessage({ message }), log });
  const off = () => { runner.close(); core.end(); };
  ends.push(off);
  const notes: WireNote[] = [];
  runner.onNote((n) => notes.push(n));
  runner.start();
  await comeIn(runner);
  return { runner, account: wireAccount(wallet.address)!, notes, off };
}
async function soon<T>(look: () => T | Promise<T>, good: (v: T) => boolean, ms = 8_000): Promise<T> {
  for (const end = Date.now() + ms; ;) {
    const v = await look();
    if (good(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
}
const write = async (from: Phone, to: Phone, text: string) => {
  const group = await from.runner.call('openPrivate', { account: to.account });
  await from.runner.call('send', { group, text });
  return group;
};
const read = (who: Phone, group: string) => who.runner.call('messages', { group }).then((all) => all.map((m) => m.text), () => [] as string[]);
const server = (log: boolean) => { const s = new Server(log); ends.push(() => s.end()); return s; };

describe.skipIf(!built)('the log of accounts, in the app', () => {
  beforeEach(() => logNews.read());
  afterAll(() => ends.reverse().forEach((f) => f()));

  it('two people who have its key write to each other, and nobody is told of anything', async () => {
    const s = server(true);
    const [ana, ben] = [await phone(s, LOG_KEY), await phone(s, LOG_KEY)];
    const group = await write(ana, ben, 'hola');
    expect(await soon(() => read(ben, group), (t) => t.length > 0)).toEqual(['hola']);
    expect((await ana.runner.call('log', {})).seen!.size).toBeGreaterThan(0);
    expect(await whatLogSays(ana.runner, false)).toBeNull();
    expect([...ana.notes, ...ben.notes].filter((n) => n.kind === 'log')).toEqual([]);
  });

  it('with the key of another log nobody is let in, and the person is told', async () => {
    const s = server(true);
    const [ana, ben] = [await phone(s, 'ab'.repeat(32)), await phone(s, LOG_KEY)];
    tellLog(ana.runner);
    const group = await write(ana, ben, 'nobody reads this');
    expect(await soon(() => logNews.get(), Boolean)).toEqual({ what: 'unproven' });
    await new Promise((r) => setTimeout(r, 500));
    expect(await read(ben, group)).toEqual([]);
  });

  it('a server without a log gets nobody in either: it cannot prove anything', async () => {
    const s = server(false);
    const [ana, ben] = [await phone(s, LOG_KEY), await phone(s, null)];
    const group = await write(ana, ben, 'nobody reads this');
    await new Promise((r) => setTimeout(r, 1_000));
    expect(await read(ben, group)).toEqual([]);
  });

  /** Ben signs his second device in, and then the server puts everything back as it was before and says nothing. */
  const hidden = async (log: string | null) => {
    const s = server(true), key = generatePrivateKey();
    const ana = await phone(s, log), ben = await phone(s, log, key);
    await write(ana, ben, 'one');
    await s.copy();
    const second = await phone(s, log, key);
    await ana.runner.call('lookUp', { account: ben.account });
    await soon(() => ana.runner.call('person', { account: ben.account }), (p) => p?.devices.length === 2);
    // His phones would tell the server again what it has lost, and then there is no lie left. It waits until they are off.
    [ben, second].forEach((p) => p.off());
    await s.lie();
    s.cut();
    const since = ana.notes.length;
    await soon(() => ana.notes.slice(since).some((n) => n.kind === 'idle'), Boolean);
    // An answer older than what she had seen may have been on its way. She asks again a few times before she takes it for a lie.
    return soon(async () => {
      await ana.runner.call('lookUp', { account: ben.account });
      return ana.notes.slice(since).some((n) => n.kind === 'log');
    }, Boolean, 3_000);
  };
  it('a server that takes back what it had shown is found out', async () => expect(await hidden(LOG_KEY)).toBe(true));
  it('and without the key it is not: that is what the key is for', async () => expect(await hidden(null)).toBe(false));

  it('a key that is no key opens nothing: the app never goes on without it', async () => {
    const s = server(true);
    await expect(phone(s, 'ab')).rejects.toThrow();
  });

  it('a restored server says that it began again, which is another thing', async () => {
    const s = server(true);
    const ana = await phone(s, LOG_KEY);
    await ana.runner.call('lookUp', { account: ana.account });
    await soon(() => ana.runner.call('log', {}), (l) => Boolean(l.seen));
    await s.copy();
    tellLog(ana.runner);
    await new Promise((r) => setTimeout(r, 20));
    await s.restore();
    await soon(() => ana.notes.filter((n) => n.kind === 'on').length, (n) => n > 1);
    await ana.runner.call('lookUp', { account: ana.account });
    expect(await soon(() => logNews.get(), Boolean)).toEqual({ what: 'again' });
  });
});

describe('what the person is told', () => {
  const head = (size: number) => ({ era: 1, size, root: 'aa', at: 1, signature: 'bb' });
  const link = (two: unknown, troubles: { group: string; what: string }[]) => {
    const all = new Set<(n: WireNote) => void>();
    return {
      said: (n: WireNote) => all.forEach((l) => l(n)),
      link: { call: async (name: string) => (name === 'log' ? { seen: null, two } : troubles.map((t) => ({ seq: 0, ...t }))), onNote: (l: any) => { all.add(l); return () => all.delete(l); }, close() {} } as unknown as WireLink,
    };
  };
  const NOWHERE = '0'.repeat(64);
  beforeEach(() => logNews.read());

  it('two lists come back each time that the chat opens; the rest is of the moment', async () => {
    const two = [head(1), head(2)];
    expect(await whatLogSays(link(two, []).link, false)).toEqual({ what: 'two', evidence: two });
    const old = link(null, [{ group: NOWHERE, what: 'something of last week' }]).link;
    expect(await whatLogSays(old, false)).toBeNull();
    expect(await whatLogSays(old, true)).toEqual({ what: 'unproven' });
  });
  it('a trouble of one chat is not one of the log', async () => {
    const l = link(null, [{ group: NOWHERE, what: 'the server began its log of accounts again' }, { group: 'ab'.repeat(32), what: 'a message that could not be opened' }]).link;
    expect(await whatLogSays(l, true)).toEqual({ what: 'again' });
  });
  it('the worst is not covered by something that matters less', async () => {
    const a = link([head(1), head(2)], []), b = link(null, []);
    tellLog(a.link); tellLog(b.link);
    await soon(() => logNews.get(), Boolean);
    b.said({ kind: 'log' });
    await new Promise((r) => setTimeout(r, 10));
    expect(logNews.get()).toMatchObject({ what: 'two' });
  });
});
