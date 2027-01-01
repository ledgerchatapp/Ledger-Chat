/**
 * lib/wire/runner.ts: keeps an engine connected to our message server.
 *
 * The engine decides what to say; this opens the socket, carries the bytes both ways and tries again when it breaks. It
 * never repeats or drops a message by itself: what was on its way when a connection died is asked again by the engine.
 */
import type { WireCallName, WireCalls, WireCore, WireLink, WireNote } from './core';
import { fromHex } from './core';

export interface Socket {
  binaryType: string;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(bytes: Uint8Array): void;
  close(): void;
}
export interface RunnerOptions {
  core: WireCore;
  /** Opens a socket to the server. */
  connect: () => Socket;
  /** The token of the web app (POST /api/wire/token). */
  token: () => Promise<string>;
  /** The person signs a text with their wallet, or refuses. */
  sign: (text: string) => Promise<string>;
  report?: (code: string, error?: unknown) => void;
  /** The key of the log of accounts (lib/wire/config.ts). Nothing is said to the server before the engine has it. */
  log?: string | null;
}

const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 30_000;
/** An answer that takes longer than this is not coming: the connection is dead although nobody said so. */
const ANSWER_MS = 20_000;

export class Runner implements WireLink {
  private socket: Socket | null = null;
  private listeners = new Set<(n: WireNote) => void>();
  private turn: Promise<unknown> = Promise.resolve();
  private again: ReturnType<typeof setTimeout> | undefined;
  private wake: ReturnType<typeof setTimeout> | undefined;
  private patience: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private stopped = false;
  private signing = false;

  /** The first thing that the engine is told. If it does not take it there is no connection and no answer: never a chat without it. */
  private readonly ready: Promise<unknown>;

  constructor(private readonly o: RunnerOptions) {
    this.ready = o.log ? this.alone(async () => { await o.core.call('trustLog', { key: o.log! }); }) : this.turn;
    this.ready.catch(() => {}); // whoever asks is told
  }

  /** One thing at a time with the engine: a program answers later than WebAssembly does. */
  private alone<T>(f: () => Promise<T>): Promise<T> {
    const mine = this.turn.then(f, f);
    this.turn = mine.catch(() => {});
    return mine;
  }

  start(): void {
    void this.open();
  }
  /** The browser says that there is a network again. */
  nudge(): void {
    if (this.socket || this.stopped) return;
    this.failures = 0;
    clearTimeout(this.again);
    void this.open();
  }

  private async open(): Promise<void> {
    clearTimeout(this.again);
    if (this.stopped || this.socket) return;
    let socket: Socket | null = null;
    try {
      await this.ready;
      const token = await this.o.token();
      if (this.stopped || this.socket) return;
      socket = this.o.connect();
      this.socket = socket;
      const mine = socket;
      const live = () => this.socket === mine;
      socket.binaryType = 'arraybuffer';
      socket.onopen = () => void this.alone(async () => { if (live()) await this.o.core.opened(token); }).catch((e) => this.broke(mine, e));
      socket.onmessage = (e) => {
        clearTimeout(this.patience);
        void this.alone(async () => {
          if (!live()) return;
          await this.o.core.received(new Uint8Array(e.data as ArrayBuffer));
          await this.flush();
        }).catch((why) => this.broke(mine, why));
      };
      socket.onclose = () => this.broke(mine);
      socket.onerror = () => this.broke(mine);
    } catch (e) {
      this.o.report?.('connect', e);
      if (socket) this.broke(socket, e);
      else this.later();
    }
  }
  private broke(socket: Socket, why?: unknown): void {
    if (this.socket !== socket) return;
    this.socket = null;
    clearTimeout(this.patience);
    if (why) this.o.report?.('connection', why);
    try { socket.close(); } catch { /* it was closed */ }
    void this.alone(async () => { await this.o.core.closed(); });
    this.tell({ kind: 'off' });
    this.later();
  }
  private later(): void {
    if (this.stopped) return;
    const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** Math.min(this.failures++, 10));
    // Half of it at random, or after a cut everybody would come back at the same instant.
    this.again = setTimeout(() => void this.open(), wait / 2 + Math.random() * (wait / 2));
  }

  /** Sends what the engine has to say, and passes on its news. Only from inside `alone`. */
  private async flush(): Promise<void> {
    const { core } = this.o;
    const socket = this.socket;
    const out = await core.outgoing();
    if (socket && this.socket === socket && out.length) {
      out.forEach((b) => socket.send(b));
      clearTimeout(this.patience);
      this.patience = setTimeout(() => this.broke(socket, new Error('no answer')), ANSWER_MS);
    }
    for (const n of await core.news()) this.took(n);
    clearTimeout(this.wake);
    const at = await core.wakeAt();
    if (at !== null && !this.stopped) {
      this.wake = setTimeout(() => void this.alone(() => this.flush()).catch((e) => this.o.report?.('wake', e)), Math.max(50, Math.min(at - Date.now(), 2 ** 30)));
    }
  }
  private took(n: WireNote): void {
    if (n.kind === 'on') this.failures = 0;
    if (n.kind === 'refused' && this.socket) this.broke(this.socket, new Error('refused'));
    if (n.kind === 'sign') void this.ask(n.text, n.at);
    this.tell(n);
  }
  private tell(n: WireNote): void {
    for (const l of [...this.listeners]) {
      try { l(n); } catch (e) { this.o.report?.('listener', e); }
    }
  }
  /** One request at a time, however many times the connection comes and goes while the person decides. */
  private async ask(text: string, at: number): Promise<void> {
    if (this.signing) return;
    this.signing = true;
    try {
      const signature = fromHex(await this.o.sign(text));
      // Wallets write the last byte as 27 or 28, and a few as 0 or 1. The engine takes both.
      await this.alone(async () => { await this.o.core.signed(signature, at); await this.flush(); });
    } catch (e) {
      this.o.report?.('signature', e);
      this.tell({ kind: 'declined', why: String((e as Error)?.message ?? e) });
    } finally {
      this.signing = false;
    }
  }
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]): Promise<WireCalls[N][1]> {
    if (this.stopped) return Promise.reject(new Error('closed'));
    return this.alone(async () => {
      await this.ready;
      const said = await this.o.core.call(name, args);
      await this.flush();
      return said;
    });
  }
  onNote(listener: (note: WireNote) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  close(): void {
    this.stopped = true;
    [this.again, this.wake, this.patience].forEach(clearTimeout);
    const s = this.socket;
    this.socket = null;
    if (s) { s.onclose = s.onerror = s.onmessage = s.onopen = null; try { s.close(); } catch { /* it was closed */ } }
    this.listeners.clear();
  }
}

/**
 * Resolves when the device is in its account, wherever its engine runs. The person signs once, the first time. Fails if they
 * do not sign, and if the account has ten devices already (WIRE_LIMIT_REACHED).
 */
export async function comeIn(link: WireLink): Promise<void> {
  let off = () => {};
  const done = new Promise<void>((resolve, reject) => {
    off = link.onNote((n) => {
      if (n.kind === 'in') resolve();
      if (n.kind === 'full') reject(Object.assign(new Error('WIRE_LIMIT_REACHED'), { devices: n.devices }));
      if (n.kind === 'declined') reject(Object.assign(new Error(n.why), { declined: true }));
    });
  });
  done.catch(() => {}); // it can fail before anybody waits for it
  try {
    if ((await link.call('me', {})).in) return;
    await link.call('signIn', {});
    await done;
  } finally {
    off();
  }
}
