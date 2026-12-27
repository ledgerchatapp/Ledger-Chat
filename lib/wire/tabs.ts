/**
 * lib/wire/tabs.ts: one engine for all the windows of an account.
 *
 * The files of the engine have one owner, and a message sealed twice would use the same keys twice. So one window has the
 * engine and the others ask it. Which one is said by a lock of the browser, that passes to another window as soon as the first
 * one goes. What a window had asked and was not answered is asked again of the new one: every order can be asked twice.
 */
import type { WireCallName, WireCalls, WireLink, WireNote } from './core';

/** The engine itself, in the window that has it. */
export type StartEngine = () => Promise<WireLink>;
export interface TabsOptions {
  /** One for each account and each server. */
  name: string;
  start: StartEngine;
  /** Runs `have` while this window has the lock, which it holds until what `have` gives ends. */
  lock: (name: string, have: () => Promise<void>, signal: AbortSignal) => Promise<void>;
  channel: (name: string) => Pick<BroadcastChannel, 'postMessage' | 'close' | 'onmessage'>;
  report?: (code: string, e: unknown) => void;
}
type Said =
  | { t: 'call'; from: string; id: string; name: WireCallName; args: unknown }
  | { t: 'answer'; to: string; id: string; ok?: unknown; error?: string }
  | { t: 'note'; note: WireNote }
  /** A window has the engine: ask it. */
  | { t: 'here' }
  | { t: 'who' }
  /** It could not start. */
  | { t: 'failed'; error: string };
interface Pending { name: WireCallName; args: unknown; resolve: (v: any) => void; reject: (e: Error) => void }

const newId = () => crypto.randomUUID();

export class Tabs implements WireLink {
  private readonly me = newId();
  private readonly pending = new Map<string, Pending>();
  private readonly running = new Set<string>();
  private readonly listeners = new Set<(n: WireNote) => void>();
  private readonly ends = new AbortController();
  private readonly channel: ReturnType<TabsOptions['channel']>;
  private local: WireLink | null = null;
  private release: () => void = () => {};
  private broken: Error | null = null;
  /** The lock is free again: only then can the engine be opened by somebody else. */
  readonly over: Promise<void>;

  constructor(private readonly o: TabsOptions) {
    this.channel = o.channel(`wire:${o.name}`);
    this.channel.onmessage = (e: MessageEvent) => this.heard(e.data as Said);
    this.over = o.lock(`wire:${o.name}`, () => this.lead(), this.ends.signal).catch((e) => {
      if (this.ends.signal.aborted) return;
      this.broken = e as Error;
      this.fail(this.broken);
    });
    this.say({ t: 'who' });
  }

  private say(m: Said): void {
    if (this.ends.signal.aborted) return; // the engine takes a moment to close, and still has things to tell
    try { this.channel.postMessage(m); } catch (e) { this.o.report?.('channel', e); }
  }
  private async lead(): Promise<void> {
    if (this.ends.signal.aborted) return;
    let link: WireLink;
    try {
      link = await this.o.start();
    } catch (e) {
      // Whoever was waiting has to know, here and in the other windows. The lock is let go: another may be luckier.
      this.say({ t: 'failed', error: String((e as Error)?.message ?? e) });
      throw e;
    }
    const held = new Promise<void>((done) => { this.release = done; });
    if (this.ends.signal.aborted) { await end(link); return; }
    this.local = link;
    link.onNote((note) => { this.say({ t: 'note', note }); this.tell(note); });
    this.say({ t: 'here' });
    for (const id of this.pending.keys()) this.ask(id);
    await held;
    this.local = null;
    await end(link);
  }
  private fail(e: Error): void {
    for (const [id, p] of [...this.pending]) { this.pending.delete(id); p.reject(e); }
  }

  private heard(m: Said): void {
    switch (m.t) {
      case 'who': if (this.local) this.say({ t: 'here' }); break;
      case 'here': for (const id of this.pending.keys()) this.ask(id); break;
      case 'note': this.tell(m.note); break;
      case 'failed': this.fail(new Error(m.error)); break;
      case 'answer': if (m.to === this.me) this.settle(m.id, m.ok, m.error); break;
      case 'call': {
        const link = this.local;
        // Asked again while it was being answered: one answer is enough.
        if (!link || this.running.has(m.id)) break;
        this.running.add(m.id);
        link.call(m.name, m.args as never).then(
          (ok) => this.say({ t: 'answer', to: m.from, id: m.id, ok }),
          (e) => this.say({ t: 'answer', to: m.from, id: m.id, error: String((e as Error)?.message ?? e) }),
        ).finally(() => this.running.delete(m.id));
        break;
      }
    }
  }
  private settle(id: string, ok: unknown, error?: string): void {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    if (error === undefined) p.resolve(ok);
    else p.reject(new Error(error));
  }
  private ask(id: string): void {
    const p = this.pending.get(id);
    if (!p) return;
    if (this.local) {
      if (this.running.has(id)) return;
      this.running.add(id);
      this.local.call(p.name, p.args as never)
        .then((ok) => this.settle(id, ok), (e) => this.settle(id, undefined, String((e as Error)?.message ?? e)))
        .finally(() => this.running.delete(id));
    } else {
      this.say({ t: 'call', from: this.me, id, name: p.name, args: p.args });
    }
  }
  private tell(n: WireNote): void {
    for (const l of [...this.listeners]) {
      try { l(n); } catch (e) { this.o.report?.('listener', e); }
    }
  }

  call<N extends WireCallName>(name: N, args: WireCalls[N][0]): Promise<WireCalls[N][1]> {
    if (this.ends.signal.aborted) return Promise.reject(new Error('closed'));
    if (this.broken) return Promise.reject(this.broken);
    return new Promise((resolve, reject) => {
      const id = newId();
      this.pending.set(id, { name, args, resolve, reject });
      this.ask(id);
    });
  }
  onNote(listener: (note: WireNote) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  close(): void {
    if (this.ends.signal.aborted) return;
    this.ends.abort();
    this.fail(new Error('closed'));
    this.listeners.clear();
    this.release();
    this.channel.close();
  }
}
async function end(link: WireLink): Promise<void> {
  link.close();
  await (link as { over?: Promise<void> }).over;
}
