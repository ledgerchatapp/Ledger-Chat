/** lib/wire/open.ts: who starts the last collection, and when. The engine is an invented worker; the collector is tried apart. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWorker, ToWorker } from '@/lib/wire/worker';

const collector = vi.hoisted(() => ({ began: [] as any[], stopped: 0, loaded: 0 }));
vi.mock('@/lib/wire/import/collect', async (original) => {
  collector.loaded++;
  return { ...(await original<object>()), keepCollecting: (o: any) => { collector.began.push(o); return () => { collector.stopped++; }; } };
});
vi.mock('@/lib/wire/client', () => ({ wireClient: async ({ link }: { link: { close(): void } }) => ({ close: () => link.close() }) }));

const ADDRESS = `0x${'1a'.repeat(20)}`, DB = `xmtp-production-${'ab'.repeat(32)}.db3`;
/** What the worker of the engine would say. */
const engine = { in: true, mark: '', asked: [] as string[], workers: [] as FakeWorker[] };
class FakeWorker {
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  onerror: unknown = null;
  constructor() { engine.workers.push(this); }
  say(m: FromWorker) { this.onmessage?.({ data: m }); }
  postMessage(m: ToWorker) {
    queueMicrotask(() => {
      if (m.do === 'open') this.say({ is: 'open' });
      if (m.do === 'close') this.say({ is: 'closed' });
      if (m.do === 'brought') { engine.asked.push('brought'); this.say({ is: 'answer', id: m.id, ok: null }); }
      if (m.do === 'call') { engine.asked.push(m.name); this.say({ is: 'answer', id: m.id, ok: m.name === 'me' ? { in: engine.in } : m.name === 'oldMark' ? { mark: engine.mark, messages: 3 } : null }); }
    });
  }
  terminate() {}
}
const locks = { request: async (_: string, __: object, have: () => Promise<void>) => have() };
const open = async (before?: string, generation = 0) => {
  const { openWire } = await import('@/lib/wire/open');
  return openWire({ getAddress: async () => ADDRESS, signMessage: async () => '0x' }, { url: 'wss://wire.example/', log: null }, { before, generation });
};
const settle = () => new Promise((r) => { setTimeout(r, 30); });

beforeEach(() => {
  Object.assign(engine, { in: true, mark: JSON.stringify({ [DB]: { row: 1, done: true, changes: 1 } }), asked: [], workers: [] });
  Object.assign(collector, { began: [], stopped: 0 });
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('navigator', { locks, onLine: true });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the last collection, in the app', () => {
  it('begins once what there was in the files has been brought, and ends with the chat', async () => {
    const client = await open('production');
    await settle();
    expect(collector.began).toHaveLength(1);
    expect(engine.asked.indexOf('brought')).toBeLessThan(engine.asked.indexOf('oldMark'));
    expect(await collector.began[0].database()).toBe(DB);
    // The collector says when.
    expect(engine.asked).not.toContain('oldSettled');
    await collector.began[0].settled();
    expect(engine.asked).toContain('oldSettled');
    client.close();
    await settle();
    expect(collector.stopped).toBe(1);
  });
  it('waits for the device to be in its account', async () => {
    engine.in = false;
    const opening = open('production').catch(() => null);
    await settle();
    expect([collector.began.length, engine.asked.includes('brought')]).toEqual([0, false]);
    engine.workers[0]!.say({ is: 'note', note: { kind: 'in' } });
    await opening;
    await settle();
    expect(collector.began).toHaveLength(1);
  });
  it('where there is no history of before, nothing is asked, and its code does not even come', async () => {
    engine.mark = '';
    const loaded = collector.loaded;
    await open('production');
    await settle();
    expect([collector.began.length, collector.loaded - loaded]).toEqual([0, 0]);
    expect(engine.asked).toContain('oldSettled');
  });
  it('nor if nobody has said which network it was, or it is one that does not exist', async () => {
    await open();
    await open('nowhere');
    await settle();
    expect([collector.began.length, engine.asked.filter((a) => a === 'oldSettled').length]).toEqual([0, 2]);
  });
  it('a device that started again looks at its own database, and not at the first one', async () => {
    await open('production', 2);
    await settle();
    expect(await collector.began[0].database()).toBeNull();
    engine.mark = JSON.stringify({ [`xmtp-production-${ADDRESS}-g2.db3`]: {} });
    expect(await collector.began[0].database()).toBe(`xmtp-production-${ADDRESS}-g2.db3`);
  });
});
