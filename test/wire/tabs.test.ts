/** Several windows of one person with one engine: the real one, over a database in a file. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { ChatClient, ChatDm } from '@/lib/xmtp/contract';
import { wireClient } from '@/lib/wire/client';
import { comeIn, Runner } from '@/lib/wire/runner';
import { Tabs, type TabsOptions } from '@/lib/wire/tabs';
import { built, NativeCore, Server } from './native';

/** The locks and the channels of one browser. */
class Browser {
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly channels = new Map<string, Set<{ onmessage: ((e: MessageEvent) => void) | null }>>();
  readonly lock: TabsOptions['lock'] = (name, have, signal) => {
    const before = this.queues.get(name) ?? Promise.resolve();
    const mine = before.catch(() => {}).then(async () => { signal.throwIfAborted(); await have(); });
    this.queues.set(name, mine.catch(() => {}));
    return mine;
  };
  readonly channel = (name: string) => {
    const all = this.channels.get(name) ?? new Set();
    this.channels.set(name, all);
    const c = {
      onmessage: null as ((e: MessageEvent) => void) | null,
      postMessage: (data: unknown) => { const copy = structuredClone(data); for (const o of all) if (o !== c) setTimeout(() => { if (all.has(o)) o.onmessage?.({ data: copy } as MessageEvent); }); },
      close: () => { all.delete(c); },
    };
    all.add(c);
    return c;
  };
}

describe.skipIf(!built)('one engine for all the windows', () => {
  let server: Server;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wire-tabs-'));
  const ends: (() => void)[] = [];
  let engines = 0;
  beforeAll(() => { server = new Server(); });
  afterAll(() => { ends.forEach((f) => f()); server.end(); fs.rmSync(dir, { recursive: true, force: true }); });

  function person() {
    const wallet = privateKeyToAccount(generatePrivateKey());
    const browser = new Browser();
    let signed = 0;
    const open = async () => {
      const sign = async (t: string) => { signed++; return wallet.signMessage({ message: t }); };
      let core: NativeCore | null = null;
      const tabs = new Tabs({
        name: wallet.address, lock: browser.lock, channel: browser.channel,
        start: async () => {
          engines++;
          core = await NativeCore.open(wallet.address, path.join(dir, wallet.address));
          const runner = new Runner({ core, connect: server.connect, token: async () => 't', sign });
          runner.start();
          return runner;
        },
      });
      await comeIn(tabs);
      const client = await wireClient({ link: tabs, sign });
      ends.push(() => { client.close(); core?.end(); });
      return { client, tabs, kill: () => { client.close(); core?.end(); } };
    };
    return { address: wallet.address, open, signed: () => signed };
  }
  const texts = async (c: ChatClient, peer: string) => (await (await c.conversations.getDmByInboxId(peer))?.messages() ?? []).map((m) => m.content);

  it('a second window signs nothing, sees the same, and goes on when the first one closes', async () => {
    const [ana, ben] = [person(), person()];
    const b = await ben.open();
    engines = 0;
    const one = await ana.open();
    const two = await ana.open();
    expect(engines).toBe(1);
    expect(ana.signed()).toBe(1);
    expect(two.client.installationId).toBe(one.client.installationId);

    const eth = (a: string) => ({ identifier: a, identifierKind: 'Ethereum' as const });
    const dm = await one.client.conversations.newDmWithIdentifier(eth(ben.address));
    const same = (await two.client.conversations.getConversationById(dm.id)) as ChatDm;
    await dm.send('from the first');
    await same.send('from the second');
    const heard: unknown[] = [];
    const stream = await two.client.conversations.streamAllMessages();
    void (async () => { for await (const m of stream) heard.push(m.content); })();

    // The first window closes while the second one is writing: nothing is lost and nothing goes twice.
    const writing = Promise.all(Array.from({ length: 10 }, (_, i) => same.sendOptimistic(`m${i}`)));
    one.kill();
    await writing;
    await same.publishMessages();
    expect(engines).toBe(2);
    const wanted = ['from the first', 'from the second', ...Array.from({ length: 10 }, (_, i) => `m${i}`)];
    expect((await texts(two.client, b.client.inboxId!)).sort()).toEqual([...wanted].sort());
    const end = Date.now() + 5_000;
    while ((await texts(b.client, two.client.inboxId!)).length < 12 && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    expect((await texts(b.client, two.client.inboxId!)).sort()).toEqual([...wanted].sort());
    expect(ana.signed()).toBe(1);

    await (await b.client.conversations.getDmByInboxId(two.client.inboxId!))!.send('to the one that is left');
    while (!heard.includes('to the one that is left') && Date.now() < end + 5_000) await new Promise((r) => setTimeout(r, 20));
    expect(heard).toContain('to the one that is left');
  }, 30_000);

  it('an engine that does not start says so in every window, and nothing waits for ever', async () => {
    const browser = new Browser();
    const make = () => new Tabs({ name: 'x', lock: browser.lock, channel: browser.channel, start: async () => { throw new Error('WIRE_BUSY'); } });
    const [one, two] = [make(), make()];
    await expect(one.call('me', {})).rejects.toThrow('WIRE_BUSY');
    await expect(two.call('me', {})).rejects.toThrow('WIRE_BUSY');
    one.close();
    two.close();
  });
});
