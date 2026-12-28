// How good each picture is (lib/calls/sfu/layers.ts), and what goes inside each piece of voice (lib/calls/sfu/said.ts).
import { describe, expect, it } from 'vitest';
import { createNarrowMeter, layersOn, pictureLoss, shareOut } from '@/lib/calls/sfu/layers';
import { flagsOf, readFlags, splitSaid, tagOf, wantFor, wantsOf, WANTS_AT_ONCE, withSaid } from '@/lib/calls/sfu/said';

const seen = (n: number, lines: number, speaking = -1) => Array.from({ length: n }, (_, i) => ({ key: `p${i}`, lines, speaking: i === speaking }));
describe('how large each picture is asked for', () => {
  it('as large as it is drawn, and none out of sight', () => {
    expect(shareOut([{ key: 'a', lines: 720 }, { key: 'b', lines: 300 }, { key: 'c', lines: 120 }, { key: 'd', lines: 0 }], 12_000)).toEqual({ a: 'big', b: 'mid', c: 'small', d: 'none' });
  });
  it('inside what the device takes, and who speaks gives way the last', () => {
    expect(shareOut(seen(3, 720, 0), 6_000)).toEqual({ p0: 'big', p1: 'mid', p2: 'big' });
    // All of them in the middle size, and not one large and the rest small: whoever speaks changes at every moment.
    expect(new Set(Object.values(shareOut(seen(6, 720, 3), 5_000)))).toEqual(new Set(['mid']));
    const cost = { big: 2_500, mid: 700, small: 160, none: 0 } as const; for (const n of [2, 5, 9, 25]) for (const budget of [5_000, 12_000]) { const s = Object.values(shareOut(seen(n, 720, 0), budget)).reduce((x, w) => x + cost[w], 0); expect(s).toBeLessThanOrEqual(budget); }
    // With so many that not even the small ones fit, everybody is still seen.
    expect(Object.values(shareOut(seen(60, 720), 5_000)).every((w) => w === 'small')).toBe(true);
  });
  it('a size that nobody shows is not made, and the smallest always is', () => {
    expect([...layersOn(['none', 'small'], 'full', true)].sort()).toEqual(['c']); expect([...layersOn(['small', 'mid'], 'full', true)].sort()).toEqual(['b', 'c']);
    expect([...layersOn(['big'], 'full', true)].sort()).toEqual(['a', 'b', 'c']); expect([...layersOn(['big'], 'light', true)]).toEqual(['c']); expect([...layersOn(['big'], 'full', false)]).toEqual(['c']);
  });
});

describe('what the road does', () => {
  const stats = (rows: any[]) => new Map(rows.map((r, i) => [r.id ?? String(i), r])) as any;
  it('the loss of a picture goes by how much was sent of it: a black one does not decide', () => {
    const before = new Map<string, number>(); const at = (big: number, black: number, lost: number) => stats([{ id: 'x', type: 'outbound-rtp', kind: 'video', packetsSent: big }, { id: 'y', type: 'outbound-rtp', kind: 'video', packetsSent: black }, { id: 'rx', type: 'remote-inbound-rtp', kind: 'video', localId: 'x', fractionLost: lost }, { id: 'ry', type: 'remote-inbound-rtp', kind: 'video', localId: 'y', fractionLost: 1 }]);
    pictureLoss(at(0, 0, 0), before); expect(pictureLoss(at(200, 1, 0.02), before)).toBeLessThan(0.03); expect(pictureLoss(at(400, 2, 0.4), before)).toBeGreaterThan(0.35); expect(pictureLoss(at(403, 3, 1), before)).toBeNull();
  });
  it('asks for lighter voices when they get lost twice in a row, and holds it until they come well for a time', () => {
    const m = createNarrowMeter(); let got = 0; let lost = 0; const read = (g: number, l: number) => { got += g; lost += l; return m(stats([{ type: 'inbound-rtp', kind: 'audio', packetsReceived: got, packetsLost: lost }])); };
    expect(read(100, 0)).toBe(false); expect(read(80, 20)).toBe(false); expect(read(80, 20)).toBe(true); for (let i = 0; i < 7; i++) expect(read(100, 0)).toBe(true); expect(read(100, 0)).toBe(false);
  });
});

describe('what goes inside each piece of voice', () => {
  const said = { mic: true, cam: false, screen: true, held: false, narrow: true, level: 0.04 }; const voice = Uint8Array.of(1, 2, 3, 4);
  it('comes out as it went in, with the voice untouched', () => {
    const w = wantsOf([['a1b2c3', 'big'], ['00ff00', 'none'], ['0a0b0c', 'lost'], ['not one', 'big']]); const s = splitSaid(withSaid(voice, flagsOf(said), w))!;
    expect([...s.voice]).toEqual([1, 2, 3, 4]); const f = readFlags(s.flags); expect(f).toMatchObject({ mic: true, cam: false, screen: true, held: false, narrow: true }); expect(f.level).toBeCloseTo(0.04, 2);
    expect([wantFor(s.wants!, tagOf('a1b2c3d4e5f6')), wantFor(s.wants!, '00ff00'), wantFor(s.wants!, '0a0b0c'), wantFor(s.wants!, '123456')]).toEqual(['big', 'none', 'lost', null]);
    expect(splitSaid(withSaid(new Uint8Array(0), flagsOf(said), null))).toMatchObject({ wants: null });
  });
  it('a piece that is not one of ours is not taken for one', () => {
    expect(splitSaid(Uint8Array.of(1, 200))).toBeNull(); expect(splitSaid(Uint8Array.of(1, 2, 9))).toBeNull(); expect(splitSaid(new Uint8Array(0))).toBeNull();
  });
  it('holds sixty people at a time', () => {
    const w = wantsOf(Array.from({ length: 90 }, (_, i) => [i.toString(16).padStart(6, '0'), 'mid'] as const)); expect(w.length).toBe(WANTS_AT_ONCE * 4); expect(splitSaid(withSaid(voice, flagsOf(said), w))!.wants!.length).toBe(240);
  });
});
