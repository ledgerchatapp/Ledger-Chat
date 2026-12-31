// @vitest-environment jsdom
/**
 * 31 December 2026, seen with two people in the real app: a message written with no network and deleted went out when the network came back,
 * and one deleted for everyone could still be read in the list of chats of both. And its own line, «deleted», never showed.
 */
import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushOutbox, isRegretted, leaveParked, localOutbox, madeAs, park, regretted, takeBack, takeBackAll, waitingFor } from '@/lib/chat/outbox';
import { markDeletedForMe, markRevoked, rowHidden } from '@/lib/chat/deleted-messages';
import { tombstoneOf } from '@/lib/chat/revoked-tombstone';
import { serverAnswers } from '@/lib/net/answers';

const ME = `0x${'a'.repeat(40)}`, BEN = `0x${'b'.repeat(40)}`, EVA = `0x${'c'.repeat(40)}`;
const store = () => localOutbox(ME);
const write = (id: string, peer = BEN, content = `text of ${id}`) => park(store(), { id, peer, content, at: 1_000 });
const flush = async (send = vi.fn(async (_p: string, _c: string, _id?: string) => {})) => { const r = await flushOutbox(store(), { send, isBlocked: () => false, isStale: () => false }); return { r, went: send.mock.calls.map((c) => c[1]) }; };
beforeEach(() => localStorage.clear());

describe('a message that is deleted before it goes out', () => {
  it('waiting for the network: it does not go out, and the others do', async () => {
    write('one'); leaveParked(store(), 'one'); write('two'); leaveParked(store(), 'two');
    expect(takeBack(store(), 'one')).toBe('never');
    expect((await flush()).went).toEqual(['text of two']);
  });
  it('on its way: whoever sends it is told, once, and it is known before its turn comes', () => {
    write('one');
    expect(takeBack(store(), 'one')).toBe('going');
    expect(isRegretted('one')).toBe(true); expect(regretted('one')).toBe(true); expect(regretted('one')).toBe(false);
  });
  it('made, and perhaps out: it has to be deleted for everyone by the id that it has there, whichever one it is asked by', () => {
    for (const by of ['one', 'real-1']) {
      write('one'); madeAs(store(), 'one', 'real-1');
      expect(takeBack(store(), by)).toEqual({ made: 'real-1' });
      expect(store().read()).toEqual([]);
    }
  });
  it('out already: there is nothing here to stop', () => expect(takeBack(store(), 'real-9')).toBeNull());
  it('deleted while the waiting ones go out one after the other', async () => {
    write('one'); leaveParked(store(), 'one'); write('two'); leaveParked(store(), 'two');
    const { went } = await flush(vi.fn(async (_p: string, c: string) => { if (c === 'text of one') expect(takeBack(store(), 'two')).toBe('never'); }));
    expect(went).toEqual(['text of one']);
  });
  it('a chat that is cleared or deleted takes with it what waited for that person, and nobody else', async () => {
    write('one'); leaveParked(store(), 'one'); write('two', EVA); leaveParked(store(), 'two');
    takeBackAll(store(), BEN.toUpperCase().replace('0X', '0x'));
    expect((await flush()).went).toEqual(['text of two']);
  });
  it('it is shown again when the chat is opened, with its clock: not the ones of others, nor one that the history has', () => {
    write('one'); write('two', EVA); write('three'); madeAs(store(), 'three', 'real-3');
    expect(waitingFor(store(), BEN)).toEqual([{ id: 'one', content: 'text of one', at: 1_000 }]);
  });
});

describe('what stays of a message deleted for everyone', () => {
  const m = { id: 'x', content: 'the secret 4417', senderInboxId: 'i' };
  it('its words are hidden, and the line that says so is not', () => {
    markRevoked('x');
    expect(rowHidden(BEN, m)).toBe(true); expect(rowHidden(BEN, tombstoneOf(m))).toBe(false);
  });
  it('unless the person deletes that line too', () => {
    markRevoked('x'); markDeletedForMe(null, 'x');
    expect(rowHidden(BEN, tombstoneOf(m))).toBe(true);
  });
});

describe('the chat', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('changes the line of the list in each way that a deletion or an edit comes by, and before the message leaves the store', () => {
    expect(chat.match(/lineChangesRef\.current\(/g)!.length).toBeGreaterThanOrEqual(9);
    const stream = chat.slice(chat.indexOf("if (typeof content === 'string' && content.startsWith('__REVOKE__')) {\n              const revokeId"));
    expect(stream.indexOf('await lineChangesRef.current(')).toBeLessThan(stream.indexOf('chatDB.deleteMessages([revokeId])', stream.indexOf('await lineChangesRef')));
  });
  it('with no network nothing is made outside of this device, if the server does not answer either', async () => {
    expect(chat).toMatch(/const held = parked && isOffline && !\(await serverAnswers\(\)\);\s+const realId = held \? undefined : isSignal/);
    expect(await serverAnswers(50, (async () => new Response('ok')) as never)).toBe(true);
    expect(await serverAnswers(50, (async () => { throw new TypeError('Load failed'); }) as never)).toBe(false);
  });
});
