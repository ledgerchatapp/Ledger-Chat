/** The keys of nearby messages, asked for and answered inside the encrypted chat. */
import { describe, expect, it } from 'vitest';
import { open, seal } from '@/lib/nearby/note';
import { isNearMessage } from '@/lib/nearby/mark';
import { OFFER_MS, answerOffer, finishOffer, makeOffer, newId, readOffer, readRoot } from '@/lib/nearby/pair';

const now = 1_800_000_000_000, names = { a: 'inboxana', b: 'inboxbruno' };
const pair = async () => {
  const ask = await makeOffer(newId(), now);
  const offer = readOffer(ask.message, now)!;
  const said = await answerOffer(offer, names, newId());
  return { ask, offer, said, root: readRoot(said.message)! };
};

describe('pairing two phones', () => {
  it('both end with the same keys, and each writes with their own', async () => {
    const { ask, said, root } = await pair();
    const ana = await finishOffer(ask.keep, root, names), bruno = said.session;
    expect(await open(bruno, (await seal(ana, '¿estás?'))[0])).toBe('¿estás?');
    expect(await open(ana, (await seal(bruno, 'sí'))[0])).toBe('sí');
  });
  it('one question can be answered by each phone of the other person', async () => {
    const { ask, offer } = await pair();
    for (let i = 0; i < 2; i++) {
      const r = await answerOffer(offer, names, newId());
      const ana = await finishOffer(ask.keep, readRoot(r.message)!, names);
      expect(await open(r.session, (await seal(ana, 'x'))[0])).toBe('x');
    }
  });
  it('an answer with other names, for another question or with anything changed gives nothing', async () => {
    const { ask, root } = await pair(), other = await makeOffer(newId(), now);
    await expect(finishOffer(ask.keep, root, { a: 'inboxana', b: 'inboxeva' })).rejects.toThrow();
    await expect(finishOffer(ask.keep, root, { a: 'inboxbruno', b: 'inboxana' })).rejects.toThrow();
    await expect(finishOffer(other.keep, root, names)).rejects.toThrow();
    await expect(finishOffer({ ...other.keep, device: root.to }, root, names)).rejects.toThrow();
    const turn = (s: string, i: number) => s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1);
    for (const bad of [{ ...root, phone: newId() }, { ...root, box: turn(root.box, 9) }, { ...root, iv: turn(root.iv, 2) }, { ...root, enc: turn(root.enc, 900) }]) await expect(finishOffer(ask.keep, bad, names)).rejects.toThrow();
  });
  it('reads one way of writing it, and never shows any of it in the chat', async () => {
    const { ask, said } = await pair(), o = JSON.parse(ask.message), r = JSON.parse(said.message);
    for (const bad of [{ ...o, extra: 1 }, { ...o, version: 2 }, { ...o, until: now }, { ...o, until: now + OFFER_MS * 2 }, { ...o, pub: o.pub.slice(1) }, { ...o, device: '../x' }, { ...o, sign: 7 }]) {
      expect(readOffer(JSON.stringify(bad), now)).toBeNull();
      expect(isNearMessage(JSON.stringify(bad))).toBe(true);
    }
    for (const bad of [{ ...r, box: 'x' }, { ...r, to: undefined }, { ...r, enc: `${r.enc}A` }]) expect(readRoot(JSON.stringify(bad))).toBeNull();
    for (const no of [null, 1, '', 'hola', '{"type":"hl.pq"}', `${ask.message} `, '['.repeat(9000)]) { expect(readOffer(no, now)).toBeNull(); expect(readRoot(no)).toBeNull(); }
    expect(isNearMessage('hola {"type":"hl.near_key"')).toBe(false);
  });
});
