/**
 * The real engine and the real service, as two programs (engine/crates/wire-app and wire-sim, `wire-door`), for the tests of
 * lib/wire. Nothing is invented here but the network: a socket that carries the bytes from one program to the other.
 *
 *   cd engine && cargo build --release -p wire-app --features host && cargo build --release -p wire-sim --features door
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fromHex, toHex, type WireCallName, type WireCalls, type WireCore, type WireNote } from '@/lib/wire/core';
import type { Socket } from '@/lib/wire/runner';

const BIN = process.env.WIRE_BIN ?? path.resolve('wire/engine/target/release');
export const built = ['wire-app-host', 'wire-door'].every((b) => fs.existsSync(path.join(BIN, b)));

class Program {
  private readonly p: ChildProcess;
  private readonly waiting: ((line: any) => void)[] = [];
  private ended = false;
  constructor(name: string, ...args: string[]) {
    this.p = spawn(path.join(BIN, name), args, { stdio: ['pipe', 'pipe', 'inherit'] });
    this.p.stdin!.on('error', () => {}); // ended by a test while somebody was asking
    createInterface({ input: this.p.stdout! }).on('line', (l) => {
      if (this.ended) return; // cut in the middle of a line: nobody waits for it, and it is not JSON
      this.waiting.shift()?.(JSON.parse(l));
    });
  }
  /** It answers each line with a line, in order. */
  ask(q: object): Promise<any> {
    return new Promise((resolve) => { this.waiting.push(resolve); this.p.stdin!.write(`${JSON.stringify(q)}\n`); });
  }
  end() { this.ended = true; this.p.kill(); }
}

/** The public half of `log_key` (engine/crates/wire-sim/src/lib.rs). No server that anybody uses has the other one. */
export const LOG_KEY = '197f6b23e16c8532c6abc838facd5ea789be0c76b2920334039bfa8b3d368d61';

export class NativeCore implements WireCore {
  private readonly p = new Program('wire-app-host');
  static async open(address: string, db = ':memory:'): Promise<NativeCore> {
    const c = new NativeCore();
    await c.do('open', { address, db });
    return c;
  }
  private async do(what: string, more: object = {}): Promise<any> {
    const { ok, error } = await this.p.ask({ do: what, ...more });
    if (error) throw new Error(error);
    return ok;
  }
  opened(token: string) { return this.do('opened', { token }); }
  closed() { return this.do('closed'); }
  received(bytes: Uint8Array) { return this.do('received', { bytes: toHex(bytes) }); }
  async outgoing() { return ((await this.do('outgoing')) as string[]).map(fromHex); }
  wakeAt() { return this.do('wakeAt') as Promise<number | null>; }
  news() { return this.do('news') as Promise<WireNote[]>; }
  signed(signature: Uint8Array, at: number) { return this.do('signed', { signature: toHex(signature), at }); }
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]) { return this.do('call', { name, args }) as Promise<WireCalls[N][1]>; }
  end() { this.p.end(); }
}

/** The server, and the network to reach it. */
export class Server {
  private readonly p: Program;
  private readonly sockets = new Map<number, Socket & { over: boolean }>();
  private n = 0;
  down = false;

  /** With a log of accounts, signed with the key of the simulator (LOG_KEY). */
  constructor(log = false) { this.p = new Program('wire-door', ...(log ? ['log'] : [])); }

  private async ask(q: object): Promise<void> {
    for (const [c, bytes] of (await this.p.ask(q)) as [number, string | null][]) {
      const s = this.sockets.get(c);
      if (!s || s.over) continue;
      if (bytes === null) this.drop(c);
      else s.onmessage?.({ data: fromHex(bytes).buffer });
    }
  }
  private drop(c: number) {
    const s = this.sockets.get(c);
    this.sockets.delete(c);
    if (!s || s.over) return;
    s.over = true;
    setTimeout(() => s.onclose?.());
  }
  readonly connect = (): Socket => {
    const c = ++this.n;
    const s: Socket & { over: boolean } = {
      binaryType: '', onopen: null, onmessage: null, onclose: null, onerror: null, over: false,
      send: (bytes) => { if (!s.over) void this.ask({ do: 'bytes', c, bytes: toHex(bytes) }); },
      close: () => { if (!s.over) { s.over = true; this.sockets.delete(c); void this.p.ask({ do: 'close', c }); } },
    };
    setTimeout(() => {
      if (this.down) { s.over = true; s.onerror?.(); return; }
      this.sockets.set(c, s);
      s.onopen?.();
      void this.ask({ do: 'open', c });
    });
    return s;
  };
  /** Every connection dies at once. */
  cut() { [...this.sockets.keys()].forEach((c) => { void this.p.ask({ do: 'close', c }); this.drop(c); }); }
  copy() { return this.p.ask({ do: 'copy' }); }
  /** The server is lost and put back from the last copy. */
  async restore() { await this.ask({ do: 'restore' }); }
  /** It goes back to the last copy and says nothing: a server that hides what has happened since. */
  async lie() { await this.ask({ do: 'lie' }); }
  end() { this.p.end(); }
}
