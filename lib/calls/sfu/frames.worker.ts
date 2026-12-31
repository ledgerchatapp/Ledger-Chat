/// <reference lib="webworker" />
/**
 * lib/calls/sfu/frames.worker.ts: closes everything that leaves for the server of a group call and opens what comes from
 * each of the others, on the real streams (WebRTC Encoded Transform), in SFrame format (RFC 9605), 28 Dec 2026.
 *
 * It never lets anything through as it is. Without a key nothing leaves, and what does not open is dropped: a server is in
 * the middle, so "it goes on in clear", as between two old apps, does not exist here. If the browser leaves this worker out of
 * the stream, no `flow` is ever said, and the app goes back to calling person to person (lib/calls/group-call-session.ts).
 *
 * The number of a key says the turn of the secret (its epoch, up to 64) and the stream. The counter of each belongs to the
 * worker and not to the connection: after a change of network it goes on, so no key ever meets the same one twice. Who receives looks at it
 * too: a server that hands on again something that was said before would put it in that person's mouth now, and it is dropped. Only while one
 * connection takes the place of another is the same piece taken twice: once by each, and within two seconds.
 */
import { sealOne, openOne, type StreamKind } from '@/lib/calls/seal/stream';
import { streamKey, type StreamKey } from '@/lib/calls/seal/sframe';
import { splitSaid, withSaid } from './said';
import { stepOn } from './keys';

export type SfuToWorker =
  | { op: 'hello' }
  /** Close with this from now on. */
  | { op: 'send'; epoch: number; secret: Uint8Array }
  | { op: 'peer'; id: string; epoch: number; secret: Uint8Array }
  | { op: 'gone'; id: string }
  | { op: 'flags'; flags: Uint8Array }
  | { op: 'wants'; wants: Uint8Array };
export type SfuFromWorker =
  | { op: 'hello' }
  /** The browser does pass this stream of this connection (`life`) through here. */
  | { op: 'flow'; side: 'send' | 'recv'; kind: StreamKind; life: number }
  /** Something of this person has opened. */
  | { op: 'opened'; id: string; kind: StreamKind }
  | { op: 'said'; id: string; flags: Uint8Array; wants: Uint8Array | null }
  /** For some seconds, what comes from this person has not opened. */
  | { op: 'shut'; id: string }
  | { op: 'trouble'; what: string };
export type SfuTransform = { side: 'send'; kind: StreamKind; life: number } | { side: 'recv'; kind: StreamKind; id: string };

type Frame = { data: ArrayBuffer };
const post = (m: SfuFromWorker) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const STREAM: Record<StreamKind, number> = { audio: 0, video: 1, screen: 2 };
const TURNS = 64;
/** So many people can come in between two pieces of somebody's voice, and they are still followed. */
const STEPS = 40;
/** How each person is shown is said again this often, and in the next pieces after it changes. */
const AGAIN_MS = 2_000; const BURST = 4;
/** To the page, no more often than this unless something was turned on or off. */
const TELL_MS = 200;
/** The secret of somebody who comes in, or a new one, takes a second or two to arrive. More than this, it did not. */
const SHUT_MS = 5_000; const SHUT_FRAMES = 8;

let mine: { epoch: number; secret: Uint8Array } | null = null;
const counters = new Map<string, number>(); const sendKeys = new Map<string, Promise<StreamKey>>();
let flags: Uint8Array = Uint8Array.of(0, 0); let wants: Uint8Array = new Uint8Array(0); let burst = 0; let saidAt = 0;

/** A piece may come this much late, counted in pieces: some seconds. A picture counts those of its three sizes. */
const LATE: Record<StreamKind, number> = { audio: 128, video: 384, screen: 384 };
/** After a new secret of somebody, what they closed with the one before still comes for a moment. */
const BEFORE_MS = 5_000;
/** The same piece may come by two connections while one takes the place of the other, and no later than this. */
const TWICE_MS = 2_000;
/** Which connection a piece came by first, when, and whether it has come by another. */
type Came = Map<number, { by: object; at: number; twice: boolean }>;

interface Peer { /** The highest number of each secret and stream, by any connection. */ tops: Map<string, number>; /** Of each secret and stream, the last pieces that came. */ came: Map<string, Came>; epoch: number; epochAt: number; secrets: Map<number, Uint8Array>; keys: Map<string, Promise<StreamKey>>; opened: Set<StreamKind>; last: string; lastWants: string; toldAt: number }
const peers = new Map<string, Peer>();
const peerOf = (id: string): Peer => { let p = peers.get(id); if (!p) peers.set(id, (p = { tops: new Map(), came: new Map(), epoch: -1, epochAt: 0, secrets: new Map(), keys: new Map(), opened: new Set(), last: '', lastWants: '', toldAt: 0 })); return p; };
/** The newest four are enough: older pieces are long gone. */
function keep(p: Peer, epoch: number, secret: Uint8Array) {
  p.secrets.set(epoch, secret);
  for (const e of [...p.secrets.keys()].sort((a, b) => b - a).slice(4)) if (e !== epoch) { p.secrets.get(e)?.fill(0); p.secrets.delete(e); for (const k of p.keys.keys()) if (k.startsWith(`${e}:`)) p.keys.delete(k); }
}

/** Whether a piece that has opened is new, and from now on it is not. */
function fresh(p: Peer, by: object, epoch: number, kind: StreamKind, ctr: number): boolean {
  const name = `${epoch}:${STREAM[kind]}`, top = p.tops.get(name) ?? -1, now = Date.now();
  if (ctr <= top - LATE[kind] || (epoch < p.epoch && now - p.epochAt > BEFORE_MS)) return false;
  let seen = p.came.get(name); if (!seen) { if (p.came.size > 12) p.came.delete(p.came.keys().next().value!); p.came.set(name, (seen = new Map())); }
  const had = seen.get(ctr); if (had) { if (had.twice || had.by === by || now - had.at > TWICE_MS) return false; had.twice = true; return true; }
  seen.set(ctr, { by, at: now, twice: false }); if (ctr > top) p.tops.set(name, ctr);
  if (seen.size > LATE[kind] * 2) for (const n of seen.keys()) if (n <= Math.max(top, ctr) - LATE[kind]) seen.delete(n);
  if (epoch > p.epoch) { p.epoch = epoch; p.epochAt = now; for (const k of p.tops.keys()) if (Number(k.split(':')[0]) < epoch - TURNS) p.tops.delete(k); }
  return true;
}
const equal = (a: Uint8Array | undefined, b: Uint8Array) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);

self.onmessage = (e: MessageEvent<SfuToWorker>) => {
  const m = e.data;
  if (m.op === 'hello') post({ op: 'hello' });
  else if (m.op === 'send') { mine = { epoch: m.epoch, secret: m.secret }; for (const k of sendKeys.keys()) if (!k.startsWith(`${m.epoch}:`)) sendKeys.delete(k); }
  else if (m.op === 'peer') {
    const p = peerOf(m.id);
    // The same name with another secret for that turn is somebody who came back from nothing, and their numbers begin again.
    if (!equal(p.secrets.get(m.epoch), m.secret)) { for (const seen of [p.tops, p.came]) for (const k of seen.keys()) if (k.startsWith(`${m.epoch}:`)) seen.delete(k); if (m.epoch < p.epoch) p.epoch = m.epoch; }
    keep(p, m.epoch, m.secret); for (const k of p.keys.keys()) if (k.startsWith(`${m.epoch}:`)) p.keys.delete(k);
  }
  else if (m.op === 'gone') { const p = peers.get(m.id); for (const s of p?.secrets.values() ?? []) s.fill(0); peers.delete(m.id); }
  else if (m.op === 'flags') flags = m.flags;
  else if (m.op === 'wants') { wants = m.wants; burst = BURST; }
};

async function close(kind: StreamKind, frame: Frame): Promise<boolean> {
  if (!mine) return false;
  const { epoch, secret } = mine; const name = `${epoch}:${STREAM[kind]}`; const kid = (epoch % TURNS) * 8 + STREAM[kind];
  let key = sendKeys.get(name); if (!key) sendKeys.set(name, (key = streamKey(secret, kid, ['encrypt'])));
  const ctr = counters.get(name) ?? 0; counters.set(name, ctr + 1); // taken before anything is waited for
  let data: Uint8Array = new Uint8Array(frame.data);
  if (kind === 'audio') {
    const now = Date.now(); const say = wants.length > 0 && (burst > 0 || now - saidAt > AGAIN_MS);
    if (say) { burst = Math.max(0, burst - 1); saidAt = now; }
    data = withSaid(data, flags, say ? wants : null);
  }
  const sealed = await sealOne(await key, ctr, kind, data);
  if (!sealed) return false;
  frame.data = sealed.buffer as ArrayBuffer;
  return true;
}

/** The secret of one turn: one that was given, or the last one taken on as many steps as they have. */
async function secretFor(p: Peer, turn: number): Promise<{ epoch: number; secret: Uint8Array } | null> {
  const known = [...p.secrets.keys()].sort((a, b) => b - a);
  const same = known.find((e) => e % TURNS === turn); if (same !== undefined) return { epoch: same, secret: p.secrets.get(same)! };
  if (!known.length) return null;
  const steps = (turn - (known[0] % TURNS) + TURNS) % TURNS; if (steps > STEPS) return null;
  let secret = p.secrets.get(known[0])!; for (let i = 0; i < steps; i++) secret = await stepOn(secret);
  return { epoch: known[0] + steps, secret };
}

async function open(id: string, kind: StreamKind, frame: Frame, by: object): Promise<boolean> {
  const p = peers.get(id); if (!p) return false;
  let used: { epoch: number; secret: Uint8Array } | null = null; let number = -1;
  const plain = await openOne(async (kid, ctr) => {
    number = ctr;
    if (kid % 8 !== STREAM[kind]) throw new Error('not of this stream');
    used = await secretFor(p, Math.floor(kid / 8)); if (!used) throw new Error('no key');
    const name = `${used.epoch}:${kid}`; let k = p.keys.get(name);
    if (!k) { if (p.keys.size > 24) p.keys.delete(p.keys.keys().next().value!); p.keys.set(name, (k = streamKey(used.secret, kid, ['decrypt']))); }
    return k;
  }, kind, new Uint8Array(frame.data)).catch(() => null);
  const u = used as { epoch: number; secret: Uint8Array } | null;
  if (!plain) { if (u && !p.secrets.has(u.epoch)) for (const k of p.keys.keys()) if (k.startsWith(`${u.epoch}:`)) p.keys.delete(k); return false; }
  if (u && !p.secrets.has(u.epoch)) keep(p, u.epoch, u.secret); // it opened: they did take it on
  if (!u || !fresh(p, by, u.epoch, kind, number)) return false;
  let out: Uint8Array = plain;
  if (kind === 'audio') {
    const s = splitSaid(plain); if (!s) return false;
    out = s.voice; const now = Date.now(); const f = String(s.flags[0]); const w = s.wants ? s.wants.join() : '';
    const news = f !== p.last || (!!w && w !== p.lastWants);
    if (news || now - p.toldAt >= TELL_MS) { p.toldAt = now; p.last = f; post({ op: 'said', id, flags: s.flags, wants: w && w !== p.lastWants ? s.wants : null }); if (w) p.lastWants = w; }
  }
  if (!p.opened.has(kind)) { p.opened.add(kind); post({ op: 'opened', id, kind }); }
  frame.data = (out.byteLength === out.buffer.byteLength ? out : out.slice()).buffer as ArrayBuffer;
  return true;
}

(self as any).onrtctransform = (e: any) => {
  const t = e.transformer; const o = t.options as SfuTransform; let flows = false; let shut = 0; let shutAt = 0; let asked = 0; const by = {};
  const transform = async (frame: Frame, out: TransformStreamDefaultController) => {
    if (!flows) { flows = true; post({ op: 'flow', side: o.side, kind: o.kind, life: o.side === 'send' ? o.life : 0 }); }
    try {
      if (await (o.side === 'send' ? close(o.kind, frame) : open(o.id, o.kind, frame, by))) {
        // What came before the key was dropped, and a picture needs a whole one to begin.
        if (shut && o.side === 'recv' && o.kind !== 'audio' && Date.now() - asked > 1_000) { asked = Date.now(); void Promise.resolve(t.sendKeyFrameRequest?.()).catch(() => {}); }
        shut = 0; out.enqueue(frame);
      } else {
        if (++shut === 1) shutAt = Date.now();
        if (o.side === 'recv' && o.kind === 'audio' && shut >= SHUT_FRAMES && Date.now() - shutAt > SHUT_MS) { shut = 0; post({ op: 'shut', id: o.id }); }
      }
    } catch (err) { post({ op: 'trouble', what: `${o.side} ${o.kind}: ${String((err as Error)?.message ?? err).slice(0, 80)}` }); }
  };
  t.readable.pipeThrough(new TransformStream({ transform })).pipeTo(t.writable).catch(() => { /* the stream ended with its connection */ });
};
