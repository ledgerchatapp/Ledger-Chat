'use client';
/**
 * lib/wire/open.ts: opens our own network for the person who is signed in, and gives the chat the client that it expects.
 */
import type { ChatClient } from '@/lib/xmtp/contract';
import { wireAccount } from './account';
import { wireClient } from './client';
import type { WireConfig } from './config';
import type { WireCallName, WireCalls, WireDevice, WireLink, WireNote } from './core';
import { ENGINE_PATH } from './engine-version';
import { tellLog } from './log';
import { comeIn } from './runner';
import { Tabs } from './tabs';
import type { FromWorker, ToWorker } from './worker';

export class WireBusyError extends Error {
  constructor() { super('WIRE_BUSY: another window has the messages open'); this.name = 'WireBusyError'; }
}
export interface WireSigner { getAddress: () => Promise<string>; signMessage: (text: string) => Promise<string> }
type Report = (code: string, e?: unknown) => void;

/** The engine in its worker, seen from the page. */
class Remote implements WireLink {
  private readonly waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private readonly listeners = new Set<(n: WireNote) => void>();
  private n = 0;
  private closed = false;
  private ended: () => void = () => {};
  readonly over = new Promise<void>((r) => { this.ended = r; });
  private constructor(private readonly w: Worker) {}

  static open(o: { name: string; address: string; url: string; log: string | null; sign: (t: string) => Promise<string>; report?: Report }): Promise<Remote> {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const r = new Remote(w);
    return new Promise((resolve, reject) => {
      const fail = (e: Error) => { r.dead(e); reject(e); };
      w.onerror = (e) => fail(new Error(`the engine stopped: ${e.message || 'without saying why'}`));
      w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
        switch (m.is) {
          case 'open': resolve(r); break;
          case 'failed': fail(m.busy ? new WireBusyError() : new Error(m.why)); break;
          case 'answer': {
            const p = r.waiting.get(m.id);
            r.waiting.delete(m.id);
            if (m.error === undefined) p?.resolve(m.ok);
            else p?.reject(new Error(m.error));
            break;
          }
          case 'note': r.listeners.forEach((l) => l(m.note)); break;
          case 'sign':
            o.sign(m.text).then((signature) => r.post({ do: 'signature', signature }), (e) => r.post({ do: 'signature', error: String((e as Error)?.message ?? e) }));
            break;
          case 'report': o.report?.(m.code, m.what); break;
          case 'closed': r.dead(new Error('closed')); break;
        }
      };
      r.post({ do: 'open', name: o.name, address: o.address, url: o.url, engine: ENGINE_PATH, log: o.log });
    });
  }
  private post(m: ToWorker) { this.w.postMessage(m); }
  private dead(e: Error) {
    this.closed = true;
    this.waiting.forEach((p) => p.reject(e));
    this.waiting.clear();
    this.w.terminate();
    this.ended();
  }
  private ask(m: (id: number) => ToWorker): Promise<any> {
    if (this.closed) return Promise.reject(new Error('closed'));
    return new Promise((resolve, reject) => {
      const id = ++this.n;
      this.waiting.set(id, { resolve, reject });
      this.post(m(id));
    });
  }
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]): Promise<WireCalls[N][1]> { return this.ask((id) => ({ do: 'call', id, name, args })); }
  /** The history that is in the old files is here, or cannot be brought now. */
  brought(): Promise<void> { return this.ask((id) => ({ do: 'brought', id })); }
  /** Something that this window has to tell to all the others. */
  tell(n: WireNote) { this.listeners.forEach((l) => l(n)); }
  onNote(l: (n: WireNote) => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  close() {
    if (this.closed) return;
    this.post({ do: 'close' });
    // It closes its files and says so. If it does not, it is ended anyway.
    setTimeout(() => this.dead(new Error('closed')), 3_000);
  }
}

/**
 * What the old network still has for this device (./import/collect.ts), from the window that has the engine and once it is in its account.
 * Its code only comes if this browser has a database of before.
 */
async function collectFor(r: Remote, address: string, env: string | undefined, generation: number, report: Report = () => {}): Promise<void> {
  const isIn = new Promise<void>((resolve) => { r.onNote((n) => { if (n.kind === 'in') resolve(); }); });
  if (!(await r.call('me', {})).in) await isIn;
  await r.brought();
  const settled = () => r.call('oldSettled', {});
  // Nothing of before is here, or there is no network to ask: what is known of its groups is all that there will be.
  if (!env || !(await r.call('oldMark', {})).mark) { await settled(); return; }
  const { databaseNow, HOSTS, keepCollecting, take } = await import('./import/collect');
  if (!HOSTS[env]) { await settled(); return; }
  const host = HOSTS[env], key = `hl.wire.collected.${address}${generation ? `.${generation}` : ''}`;
  const stop = keepCollecting({
    brought: () => r.brought(),
    settled,
    database: async () => databaseNow((await r.call('oldMark', {})).mark, env, address, generation),
    take: (db, limit) => take({ host, address, db, limit, report, call: (name, args) => r.call(name, args), arrived: (messages) => r.tell({ kind: 'old', state: 'here', messages }) }),
    memory: {
      // Without it, it is done again each time that the app opens, and nothing else happens.
      get: () => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
      set: (v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } },
    },
    report,
  });
  void r.over.then(stop);
}

const withLock: ConstructorParameters<typeof Tabs>[0]['lock'] = async (name, have, signal) => {
  // Every browser with private files for a worker has locks too (Safari 15.4, Chrome 102, Firefox 111).
  await navigator.locks.request(name, { signal }, have);
};

export interface OpenOptions {
  /** Goes up when this device starts again as a new one (reconnectThisDevice). Each one has its own database. */
  generation?: number;
  report?: Report;
  /** The network of before (`production`), to ask it until it closes for what it still has for this device. Without it, nobody asks, and the groups of before go on with what is here. */
  before?: string;
}
function start(address: string, signer: WireSigner, { url, log }: WireConfig, o: OpenOptions): { link: Tabs; account: string; sign: (t: string) => Promise<string> } {
  const account = wireAccount(address);
  if (!account) throw new Error('only an Ethereum account can use the messages');
  const sign = (text: string) => signer.signMessage(text);
  const name = o.generation ? `${account}-${o.generation}` : account;
  const link = new Tabs({
    name,
    start: async () => {
      const r = await Remote.open({ name, address, url, log, sign, report: o.report });
      void collectFor(r, address, o.before, o.generation ?? 0, o.report).catch((e) => { if ((e as Error)?.message !== 'closed') o.report?.('old_collect', e); });
      return r;
    },
    lock: withLock,
    channel: (n) => new BroadcastChannel(n),
    report: o.report,
  });
  return { link, account, sign };
}

/** One for each account in this window. The page and the panels ask for it on their own (lib/xmtp/client.ts). */
export async function openWire(signer: WireSigner, at: WireConfig, o: OpenOptions = {}): Promise<ChatClient> {
  const { link, account, sign } = start((await signer.getAddress()).toLowerCase(), signer, at, o);
  try {
    if (at.log) tellLog(link);
    await comeIn(link);
    return await wireClient({ link, sign });
  } catch (e) {
    link.close();
    // The chat knows this one, and offers to take old devices out (LedgerChatV2).
    if ((e as Error).message === 'WIRE_LIMIT_REACHED') throw new Error(`XMTP_LIMIT_REACHED:${account}`);
    throw e;
  }
}

/** Takes the oldest devices of the account out, one signature for each, and leaves the newest `keep`. Gives how many went. */
export async function makeRoom(signer: WireSigner, at: WireConfig, keep: number, o: OpenOptions = {}): Promise<number> {
  const { link, sign } = start((await signer.getAddress()).toLowerCase(), signer, at, o);
  try {
    let told: (devices: WireDevice[]) => void = () => {};
    // What the server says of the account now: the ten devices, or that there is room.
    const said = () => new Promise<WireDevice[]>((resolve, reject) => {
      const late = setTimeout(() => reject(new Error('no answer from the message server')), 20_000);
      told = (devices) => { clearTimeout(late); resolve(devices); };
    });
    let next = said();
    link.onNote((n) => { if (n.kind === 'full') told(n.devices); if (n.kind === 'room') told([]); });
    const out = [...(await next)].sort((a, b) => b.since - a.since).slice(Math.max(0, keep));
    for (const { id: device } of out) {
      const { text, at } = await link.call('goodbyeText', { device });
      next = said();
      await link.call('goodbye', { device, at, signature: (await sign(text)).replace(/^0x/, '') });
      await next;
    }
    return out.length;
  } finally {
    link.close();
    await link.over.catch(() => {});
  }
}
