/** lib/calls/sfu/frames.ts: the page's side of frames.worker.ts. One worker for each call; its keys go with it. 28 Dec 2026. */
import type { StreamKind } from '@/lib/calls/seal/stream';
import type { SenderKey } from './keys';
import type { SfuFromWorker, SfuToWorker, SfuTransform } from './frames.worker';

/**
 * Whether this browser can close each frame itself. All current ones have the function (Chrome since 141, Firefox 117, Safari
 * 15.4). That it works is seen in each call: until `flowing` says that the browser passes a stream through the worker, only
 * silence and black go out (lib/calls/sfu/room.ts).
 */
export function canCloseFrames(w: any = typeof window === 'undefined' ? null : window): boolean {
  return !!w && typeof w.RTCRtpScriptTransform === 'function' && typeof w.Worker === 'function' && !!w.RTCRtpSender && 'transform' in w.RTCRtpSender.prototype && !!w.RTCRtpReceiver && 'transform' in w.RTCRtpReceiver.prototype;
}

const HELLO_MS = 4_000;

export class SfuFrames {
  onSaid: (id: string, flags: Uint8Array, wants: Uint8Array | null) => void = () => {};
  onOpened: (id: string, kind: StreamKind) => void = () => {};
  /** For some seconds, what comes from this person has not opened. */
  onShut: (id: string) => void = () => {};
  private flows = new Set<string>(); private waiting = new Map<string, () => void>();
  private closed = false;

  private constructor(private readonly worker: Worker, private readonly make: (worker: Worker, o: SfuTransform) => unknown) {
    worker.addEventListener('message', (e: MessageEvent<SfuFromWorker>) => {
      const m = e.data;
      if (m.op === 'said') this.onSaid(m.id, m.flags, m.wants);
      else if (m.op === 'opened') this.onOpened(m.id, m.kind);
      else if (m.op === 'shut') this.onShut(m.id);
      else if (m.op === 'flow' && m.side === 'send') { const k = `${m.kind}:${m.life}`; this.flows.add(k); this.waiting.get(k)?.(); this.waiting.delete(k); }
      else if (m.op === 'trouble') console.warn('[Group call]', m.what);
    });
  }

  /** Null when the worker does not start: the call goes person to person. */
  static async start(make: () => Worker = () => new Worker(new URL('./frames.worker.ts', import.meta.url)), transform: (worker: Worker, o: SfuTransform) => unknown = (w, o) => new (window as any).RTCRtpScriptTransform(w, o)): Promise<SfuFrames | null> {
    let worker: Worker;
    try { worker = make(); } catch { return null; }
    const up = await new Promise<boolean>((done) => {
      const timer = setTimeout(() => done(false), HELLO_MS);
      worker.addEventListener('message', (e: MessageEvent<SfuFromWorker>) => { if (e.data.op === 'hello') { clearTimeout(timer); done(true); } });
      worker.addEventListener('error', () => { clearTimeout(timer); done(false); });
      worker.postMessage({ op: 'hello' } satisfies SfuToWorker);
    });
    if (!up) { worker.terminate(); return null; }
    return new SfuFrames(worker, transform);
  }

  private tell(m: SfuToWorker) { if (!this.closed) this.worker.postMessage(m); }
  closeWith(k: SenderKey) { this.tell({ op: 'send', epoch: k.epoch, secret: k.secret }); }
  openWith(id: string, k: SenderKey) { this.tell({ op: 'peer', id, epoch: k.epoch, secret: k.secret }); }
  gone(id: string) { this.tell({ op: 'gone', id }); }
  flags(flags: Uint8Array) { this.tell({ op: 'flags', flags }); }
  wants(wants: Uint8Array) { this.tell({ op: 'wants', wants }); }
  /** Before anything is sent: put on later, some browsers leave it out. `life`: which connection of the call it is. */
  dressSender(s: RTCRtpSender, kind: StreamKind, life: number) { (s as any).transform = this.make(this.worker, { side: 'send', kind, life }); }
  /** True once the browser has really passed this stream through the worker; false if it does not in `ms`. */
  flowing(kind: StreamKind, life: number, ms: number): Promise<boolean> {
    const k = `${kind}:${life}`; if (this.flows.has(k)) return Promise.resolve(true);
    return new Promise((done) => { const t = setTimeout(() => { this.waiting.delete(k); done(false); }, ms); this.waiting.set(k, () => { clearTimeout(t); done(true); }); });
  }
  dressReceiver(r: RTCRtpReceiver, kind: StreamKind, id: string) { (r as any).transform = this.make(this.worker, { side: 'recv', kind, id }); }
  close() { if (this.closed) return; this.closed = true; this.worker.terminate(); }
}
