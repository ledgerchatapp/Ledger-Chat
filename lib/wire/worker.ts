/// <reference lib="webworker" />
/**
 * lib/wire/worker.ts: the engine, in a worker of its own. It has the private files of the page, the key of the database and
 * the connection. The page asks it questions and is told what changes; no key ever goes to the page.
 */
import { type WireCallName, type WireCalls, type WireCore, type WireNote } from './core';
import { fromHex } from './core';
import { bringOld } from './import/bring';
import { openOldFiles } from './import/files';
import { askWeb, holdToken } from './held-token';
import { databaseKey } from './key';
import { Runner, type Socket } from './runner';

/** `name`: the account, and which of its databases if this device had to start again. */
export interface OpenRequest { do: 'open'; name: string; address: string; url: string; engine: string; log: string | null }
export type ToWorker =
  | OpenRequest
  | { do: 'call'; id: number; name: WireCallName; args: unknown }
  /** The wallet lives in the page. */
  | { do: 'signature'; signature?: string; error?: string }
  | { do: 'nudge' }
  /** Answered when what the old network left in the files is brought, or cannot be now. */
  | { do: 'brought'; id: number }
  | { do: 'close' };
export type FromWorker =
  | { is: 'open' }
  | { is: 'failed'; why: string; busy: boolean }
  | { is: 'answer'; id: number; ok?: unknown; error?: string }
  | { is: 'note'; note: WireNote }
  | { is: 'sign'; text: string }
  | { is: 'report'; code: string; what: string }
  | { is: 'closed' };

/** What engine/crates/wire-wasm gives. */
interface Engine {
  default(at: { module_or_path: string }): Promise<unknown>;
  Disk: { open(folder: string): Promise<EngineDisk> };
  Wire: new (disk: EngineDisk, name: string, key: Uint8Array, address: Uint8Array) => EngineWire;
}
interface EngineDisk { forget(name: string): void; free(): void }
interface EngineWire {
  opened(token: string): void;
  closed(): void;
  received(bytes: Uint8Array, now: number): void;
  outgoing(now: number): Uint8Array[];
  wakeAt(): number | undefined;
  news(): string;
  signed(signature: Uint8Array, at: number): void;
  call(name: string, args: string, now: number): string;
  free(): void;
}

const say = (m: FromWorker) => self.postMessage(m);
const words = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);

class WasmCore implements WireCore {
  constructor(private readonly w: EngineWire) {}
  opened(token: string) { this.w.opened(token); }
  closed() { this.w.closed(); }
  received(bytes: Uint8Array) { this.w.received(bytes, Date.now()); }
  outgoing() { return this.w.outgoing(Date.now()); }
  wakeAt() { return this.w.wakeAt() ?? null; }
  news() { return JSON.parse(this.w.news()) as WireNote[]; }
  signed(signature: Uint8Array, at: number) { this.w.signed(signature, at); }
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]) { return JSON.parse(this.w.call(name, JSON.stringify(args), Date.now())) as WireCalls[N][1]; }
}

let runner: Runner | null = null;
let wire: EngineWire | null = null;
let disk: EngineDisk | null = null;
let answered: ((m: { signature?: string; error?: string }) => void) | null = null;

async function open(o: OpenRequest): Promise<void> {
  // Served by this same site, with its version in the path (scripts/wire/engine.mjs). The bundler leaves it alone.
  const engine = (await import(/* webpackIgnore: true */ `${o.engine}/wire_wasm.js`)) as Engine;
  await engine.default({ module_or_path: `${o.engine}/wire_wasm_bg.wasm` });
  disk = await engine.Disk.open('.wire');
  const { key, made } = await databaseKey(o.name);
  const name = `${o.name}.db`;
  // The browser threw the key away and not the files: nobody can open what is there. The device starts again as a new one.
  if (made) disk.forget(name);
  try {
    wire = new engine.Wire(disk, name, key, fromHex(o.address));
  } finally {
    key.fill(0);
  }
  runner = new Runner({
    core: new WasmCore(wire),
    connect: () => new WebSocket(o.url) as unknown as Socket,
    token: holdToken(askWeb),
    sign: (text) => new Promise((resolve, reject) => {
      answered = ({ signature, error }) => { answered = null; if (signature) resolve(signature); else reject(new Error(error || 'not signed')); };
      say({ is: 'sign', text });
    }),
    report: (code, e) => say({ is: 'report', code, what: words(e) }),
    log: o.log,
  });
  const mine = runner;
  mine.onNote((note) => { say({ is: 'note', note }); if (note.kind === 'in') void history(mine); });
  mine.start();
  if ((await mine.call('me', {})).in) void history(mine);
}

const report = (code: string, e?: unknown) => say({ is: 'report', code, what: words(e ?? '') });
let bringing: Promise<void> | null = null;
/** What the old network left in this browser, a little at a time. The chat does not wait for it. */
function history(r: Runner): Promise<void> {
  return bringing ??= bring(r).finally(() => { bringing = null; });
}
async function bring(r: Runner): Promise<void> {
  const tell = (state: 'coming' | 'here' | 'later', messages = 0) => say({ is: 'note', note: { kind: 'old', state, messages } });
  let last = 0;
  try {
    const { account } = await r.call('me', {});
    const brought = await bringOld({
      me: account,
      call: async (name, args) => {
        const said = await r.call(name, args);
        if (name === 'keepOld' && Date.now() - last > 500) { last = Date.now(); tell('coming', (said as { messages: number }).messages); }
        return said;
      },
      open: () => openOldFiles(report),
      rest: async () => { await new Promise((go) => setTimeout(go, 0)); return runner === r; },
      report,
    });
    if (brought && runner === r) tell('here', brought.messages);
  } catch (e) {
    // No room, or the engine closed. What came is kept, and the next time it goes on from there.
    if (runner === r) { report('old_history', e); tell('later'); }
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.do) {
    case 'open':
      open(m).then(() => say({ is: 'open' }), (why) => {
        // The files have one owner. Another window, or one that has not finished closing, has them.
        const busy = /NoModificationAllowed|Access Handle|createSyncAccessHandle/i.test(`${(why as Error)?.name} ${words(why)}`);
        say({ is: 'failed', why: words(why), busy });
      });
      break;
    case 'call':
      if (!runner) { say({ is: 'answer', id: m.id, error: 'the engine is not open' }); break; }
      runner.call(m.name, m.args as never).then((ok) => say({ is: 'answer', id: m.id, ok }), (why) => say({ is: 'answer', id: m.id, error: words(why) }));
      break;
    case 'signature': answered?.(m); break;
    case 'nudge': runner?.nudge(); break;
    case 'brought': void (runner ? history(runner) : Promise.resolve()).then(() => say({ is: 'answer', id: m.id, ok: null })); break;
    case 'close':
      runner?.close();
      // In order, and before saying so: the next one to open them finds the files free.
      wire?.free();
      disk?.free();
      [runner, wire, disk] = [null, null, null];
      say({ is: 'closed' });
      self.close();
      break;
  }
};
self.addEventListener('online', () => runner?.nudge());
