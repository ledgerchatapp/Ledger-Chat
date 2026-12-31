// The worker of a call through the server, with its own streams (lib/calls/sfu/frames.worker.ts): nothing leaves without a key,
// what somebody else sees says nothing, and who comes in or goes out opens only what was said while they were in.
import { beforeAll, describe, expect, it } from 'vitest';
import { GroupKeys, stepOn } from '@/lib/calls/sfu/keys';
import { flagsOf } from '@/lib/calls/sfu/said';

const told: any[] = []; const w: any = { postMessage: (m: any) => told.push(m) };
beforeAll(async () => { (globalThis as any).self = w; await import('@/lib/calls/sfu/frames.worker'); });
const tell = (m: any) => w.onmessage({ data: m });
let lives = 0;
/** Puts frames through one stream of the worker and gives what comes out. */
async function through(options: any, frames: Uint8Array[]): Promise<Uint8Array[]> {
  const out: Uint8Array[] = []; let done!: () => void; const over = new Promise<void>((r) => (done = r));
  const readable = new ReadableStream({ start(c) { for (const f of frames) c.enqueue({ data: f.slice().buffer }); c.close(); } });
  const writable = new WritableStream({ write(f: any) { out.push(new Uint8Array(f.data)); }, close: () => done(), abort: () => done() });
  w.onrtctransform({ transformer: { readable, writable, options, sendKeyFrameRequest: async () => {} } }); await over; return out;
}
const send = (kind: string, frames: Uint8Array[]) => through({ side: 'send', kind, life: (lives += 1) }, frames);
const recv = (id: string, kind: string, frames: Uint8Array[]) => through({ side: 'recv', kind, id }, frames);
const voice = (n: number) => Uint8Array.from({ length: 60 }, (_, i) => (i * 7 + n) % 251);
const picture = (n: number) => { const p = new Uint8Array(400).fill(n); p.set([0x10, 0, 0, 0x9d, 1, 0x2a, 64, 1, 180, 0]); return p; };
const secret = (n: number) => new Uint8Array(32).fill(n);
const has = (all: Uint8Array, part: Uint8Array) => Buffer.from(all).includes(Buffer.from(part));

describe('the worker of a call through the server', () => {
  it('lets nothing out until it has a key, and says that the browser passes the stream through it', async () => {
    expect(await send('audio', [voice(1), voice(2)])).toEqual([]); expect(await send('video', [picture(1)])).toEqual([]);
    expect(told.filter((m) => m.op === 'flow').map((m) => [m.side, m.kind, m.life])).toEqual([['send', 'audio', 1], ['send', 'video', 2]]);
  });

  it('closes voice, camera and screen; who has the secret opens them, with what was said inside the voice', async () => {
    tell({ op: 'send', epoch: 3, secret: secret(3) }); tell({ op: 'flags', flags: flagsOf({ mic: true, cam: true, screen: false, held: false, narrow: false, level: 0.25 }) }); tell({ op: 'peer', id: 'ana', epoch: 3, secret: secret(3) });
    for (const [kind, frame] of [['audio', voice(5)], ['video', picture(7)], ['screen', picture(9)]] as const) {
      const [closed] = await send(kind, [frame]); expect(has(closed, frame.slice(20, 50))).toBe(false);
      expect(await recv('ana', kind, [closed])).toEqual([frame]);
    }
    expect(told.find((m) => m.op === 'said')).toMatchObject({ id: 'ana', wants: null }); expect(told.filter((m) => m.op === 'opened').map((m) => m.kind)).toEqual(['audio', 'video', 'screen']);
  });

  it('drops what was changed on the way, a camera handed on as a screen, and what is of nobody known', async () => {
    const [closed] = await send('video', [picture(1)]); const changed = closed.slice(); changed[200] ^= 1;
    expect(await recv('ana', 'video', [changed])).toEqual([]); expect(await recv('ana', 'screen', [closed])).toEqual([]); expect(await recv('nobody', 'video', [closed])).toEqual([]);
    tell({ op: 'peer', id: 'eve', epoch: 3, secret: secret(99) }); expect(await recv('eve', 'video', [closed])).toEqual([]);
  });

  it('a server that hands on again what somebody said before is not heard: at once, later, or in another connection', async () => {
    tell({ op: 'send', epoch: 20, secret: secret(20) }); tell({ op: 'peer', id: 'rosa', epoch: 20, secret: secret(20) });
    const said = await send('audio', Array.from({ length: 400 }, (_, i) => voice(i))), all = (n: number, m = n + 1) => said.slice(n, m);
    // As they come, one that comes a little late, and none twice.
    expect(await recv('rosa', 'audio', [...all(0, 3), ...all(4), ...all(3), ...all(4), ...all(0)])).toHaveLength(5);
    const line = [...all(5, 300), ...all(10), ...all(299)]; expect(await recv('rosa', 'audio', line)).toHaveLength(295);
    // The server cuts the connection, the app opens another, and what was said long ago comes by it.
    expect(await recv('rosa', 'audio', all(6, 150))).toEqual([]);
    // While one connection takes the place of another the same pieces come by both, and neither may have holes.
    expect(await recv('rosa', 'audio', all(300, 310))).toHaveLength(10); expect(await recv('rosa', 'audio', all(300, 310))).toHaveLength(10);
    // Two connections, and no more: one that cuts the line again and again does not have the last words said again and again.
    for (let i = 0; i < 3; i++) expect(await recv('rosa', 'audio', all(300, 310))).toEqual([]);
    // Nor later: while the server holds back what is new, the end of what was said does not come by the next connection.
    expect(await recv('rosa', 'audio', all(310, 311))).toHaveLength(1); const real0 = Date.now; Date.now = () => real0() + 2_500; try { expect(await recv('rosa', 'audio', [...all(290, 299), ...all(310, 311)])).toEqual([]); } finally { Date.now = real0; }
    // Of each stream its own, and a picture misses the numbers of the sizes that it does not get.
    const seen = await send('video', Array.from({ length: 60 }, (_, i) => picture(i))); expect(await recv('rosa', 'video', [...seen.filter((_, i) => i % 3 === 0), seen[0], seen[57]])).toHaveLength(20);
    // A new secret, and a while later nothing of the one before is taken; and whoever comes back with the same name begins again.
    tell({ op: 'send', epoch: 21, secret: secret(21) }); tell({ op: 'peer', id: 'rosa', epoch: 21, secret: secret(21) }); const [now] = await send('audio', [voice(1)]);
    expect(await recv('rosa', 'audio', [now, ...all(311)])).toHaveLength(2);
    const real = Date.now; Date.now = () => real() + 10_000; try { expect(await recv('rosa', 'audio', all(312, 330))).toEqual([]); } finally { Date.now = real; }
    tell({ op: 'send', epoch: 0, secret: secret(50) }); tell({ op: 'peer', id: 'rosa', epoch: 0, secret: secret(50) }); expect(await recv('rosa', 'audio', await send('audio', [voice(3)]))).toEqual([voice(3)]);
  });

  it('a secret of before that comes late, or of whoever came back from nothing, is not thrown away for being old', async () => {
    for (const e of [30, 31, 32, 33]) tell({ op: 'peer', id: 'luz', epoch: e, secret: secret(e) }); tell({ op: 'peer', id: 'luz', epoch: 2, secret: secret(77) });
    tell({ op: 'send', epoch: 2, secret: secret(77) }); expect(await recv('luz', 'audio', await send('audio', [voice(1), voice(2)]))).toHaveLength(2);
    tell({ op: 'send', epoch: 33, secret: secret(33) }); expect(await recv('luz', 'audio', await send('audio', [voice(1)]))).toHaveLength(1);
  });

  it('never closes two pieces with the same number, also after a change of network', async () => {
    const same = voice(1); const all = [...(await send('audio', [same, same])), ...(await send('audio', [same]))].map((x) => Buffer.from(x).toString('hex')); expect(new Set(all).size).toBe(3);
  });

  it('follows somebody who took their secret on, as many steps as people came in', async () => {
    let s = secret(3); for (let i = 0; i < 3; i++) s = Uint8Array.from(await stepOn(s)); tell({ op: 'send', epoch: 6, secret: s });
    const [closed] = await send('audio', [voice(8)]); expect(await recv('ana', 'audio', [closed])).toEqual([voice(8)]);
  });

  it('who came in at that step does not open what was said before it', async () => {
    tell({ op: 'send', epoch: 10, secret: secret(10) }); const [before] = await send('audio', [voice(1)]);
    const next = await stepOn(secret(10)); tell({ op: 'send', epoch: 11, secret: next }); const [after] = await send('audio', [voice(2)]);
    tell({ op: 'peer', id: 'late', epoch: 11, secret: next.slice() });
    expect(await recv('late', 'audio', [before])).toEqual([]); expect(await recv('late', 'audio', [after])).toEqual([voice(2)]);
  });

  it('who left does not open what is closed with the new secret, and the others do once they have it', async () => {
    tell({ op: 'send', epoch: 12, secret: secret(77) }); const [closed] = await send('audio', [voice(4)]);
    expect(await recv('late', 'audio', [closed])).toEqual([]); tell({ op: 'peer', id: 'ana', epoch: 12, secret: secret(77) }); expect(await recv('ana', 'audio', [closed])).toEqual([voice(4)]);
    tell({ op: 'gone', id: 'ana' }); expect(await recv('ana', 'audio', [closed])).toEqual([]);
  });
});

describe('who gets the secret of whom', () => {
  it('who joins gets it from each, and gives theirs; nobody else opens either', async () => {
    const [ana, bea, eve] = await Promise.all(['ana', 'bea', 'eve'].map((n) => GroupKeys.make('call-1', n)));
    await ana.step(); const { enc, box } = await ana.meet('bea', bea.pub); expect(await bea.met('ana', enc, box)).toEqual(ana.current);
    const back = await bea.boxFor('ana'); expect(await ana.openBox('bea', back!)).toEqual(bea.current);
    await expect(eve.met('ana', enc, box)).rejects.toThrow(); expect(await eve.openBox('bea', back!)).toBeNull(); expect(await eve.boxFor('ana')).toBeNull();
    // In another call the same post says nothing.
    const other = await GroupKeys.make('call-2', 'bea'); await expect(other.met('ana', enc, box)).rejects.toThrow();
    // Two who came in at once made two keys: either opens.
    const two = await bea.meet('ana', ana.pub); await ana.met('bea', two.enc, two.box); expect(await bea.openBox('ana', (await ana.boxFor('bea'))!)).toEqual(ana.current);
  });
  it('one step goes forwards and not backwards, and a new one is not a step', async () => {
    const k = await GroupKeys.make('c', 'me'); const a = k.current; const b = await k.step(); expect(b).toEqual({ epoch: 1, secret: await stepOn(a.secret) }); const c = k.renew(); expect(c.epoch).toBe(2); expect(c.secret).not.toEqual(await stepOn(b.secret));
  });
});
