// @vitest-environment jsdom
/**
 * 30 December 2026: what was read went back to «Sent» for a minute each time the chat was opened, a message had one time in the
 * chat and another in the list, and a quick exchange changed its order when it was opened again.
 */
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ChatDatabase } from '@/lib/chat/indexeddb';
import { atNetworkTime, confirmOptimistic, optimisticMessage, reconcileIncomingMessage, withMarksOf } from '@/lib/chat/optimistic-send';
import { sentAtOnNetwork } from '@/lib/xmtp/settle';

const T = 1_800_000_000_000, chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
let n = 0;
const row = (over = {}) => ({ id: `m${++n}`, conversationId: `dm-${n}`, senderInboxId: 'me', content: 'hola', sentAtNs: T, status: 'sent', ...over });
/** What a chat paints first when it opens: a new page, the same store. */
const opened = async (m: { conversationId: string }) => (await new ChatDatabase().getMessagesForConversation(m.conversationId, 100))[0];

describe('a mark never goes back', () => {
  it('what was read is read when the chat opens again, whoever writes the message after', async () => {
    const m = row(), db = new ChatDatabase();
    await db.saveMessages([m]);
    await db.noteHeard([{ id: m.id, status: 'read' }]);
    expect((await opened(m)).status).toBe('read');
    await new ChatDatabase().saveMessages([{ ...m, status: 'delivered', edited: true }]);
    await new ChatDatabase().noteHeard([{ id: m.id, status: 'delivered' }]);
    expect(await opened(m)).toMatchObject({ status: 'read', edited: true });
  });
  it('a receipt that beats the message to the store is not lost', async () => {
    const m = row(), db = new ChatDatabase();
    await db.noteHeard([{ id: m.id, status: 'read' }]);
    await db.saveMessages([m]);
    expect((await opened(m)).status).toBe('read');
  });
  it('the chat keeps every receipt: live, from the history and from the poll', () => {
    for (const from of ['[{ id, status }]', 'processedMsgs', '[...[...pollDelivered]']) expect(chat).toContain(`chatDB.noteHeard(${from}`);
  });
});

describe('one time for a message: that of the network', () => {
  const mine = (id: string, at: number) => optimisticMessage({ id, senderInboxId: 'me', content: id, conversationId: 'dm-x', sentAtNs: at }) as any;
  const order = (list: any[]) => list.map((m) => [m.id, m.sentAtNs]);

  it('is asked of the message itself, and there is none while it waits to go out', async () => {
    const client = (deliveryStatus: string) => ({ conversations: { getMessageById: async () => ({ deliveryStatus, sentAtNs: BigInt(T) * 1_000_000n + 7n }) } });
    expect([await sentAtOnNetwork(client('published'), 'a'), await sentAtOnNetwork(client('unpublished'), 'a')]).toEqual([T, 0]);
    expect(await sentAtOnNetwork({ conversations: { getMessageById: async () => { throw new Error('closed'); } } }, 'a')).toBe(0);
  });
  it('an answer that got there before what I wrote is above it at once, as when the chat is opened again', () => {
    const answered = reconcileIncomingMessage([mine('optimistic-1', T)], { ...mine('costa', T + 1000), senderInboxId: 'peer' }, { isOwnMessage: false });
    expect(order(atNetworkTime(confirmOptimistic(answered, 'optimistic-1', 'lisboa'), 'lisboa', T + 3000))).toEqual([['costa', T + 1000], ['lisboa', T + 3000]]);
  });
  it('a message of ours that is told again with the time of the server takes it, and nobody else\'s does', () => {
    const list = confirmOptimistic([optimisticMessage({ id: 'optimistic-1', content: 'hola', sentAtNs: T } as never)] as never[], 'optimistic-1', 'a');
    const again = { id: 'a', content: 'hola', sentAtNs: T + 2_000 };
    expect(reconcileIncomingMessage(list as never[], again as never, { isOwnMessage: true }).map((m: any) => [m.id, m.sentAtNs])).toEqual([['a', T + 2_000]]);
    expect(reconcileIncomingMessage(list as never[], again as never, { isOwnMessage: false })).toBe(list);
    expect(reconcileIncomingMessage(list as never[], { ...again, sentAtNs: T } as never, { isOwnMessage: true })).toBe(list);
  });

  it('several in a row never change places while they are confirmed one by one', () => {
    let list = [mine('optimistic-1', T), mine('optimistic-2', T + 100), mine('optimistic-3', T + 200)];
    list = atNetworkTime(confirmOptimistic(list, 'optimistic-1', 'a'), 'a', T + 900);
    expect(list.map((m) => m.id)).toEqual(['a', 'optimistic-2', 'optimistic-3']);
    list = reconcileIncomingMessage(list, { ...mine('b', T + 1500), content: 'optimistic-2' }, { isOwnMessage: true });
    expect(list.map((m) => m.id)).toEqual(['a', 'b', 'optimistic-3']);
  });
  it('a time stored by an earlier version is corrected once, on the screen and in the store', async () => {
    const m = row({ sentAtNs: T + 60_000 }), db = new ChatDatabase(), history = [{ id: m.id, sentAtNs: T }, { id: 'after', sentAtNs: T + 30_000 }];
    await db.saveMessages([m]);
    const shown = withMarksOf([{ id: 'after', sentAtNs: T + 30_000 }, m] as any[], history);
    expect(order(shown)).toEqual([[m.id, T], ['after', T + 30_000]]);
    expect(withMarksOf(shown, history)).toBe(shown);
    await db.noteHeard(history);
    expect(await opened(m)).toMatchObject({ sentAtNs: T, status: 'sent' });
  });
  it('the bubble, the store and the list are given the same one', () => {
    const send = chat.slice(chat.indexOf('const shownAt = Date.now();'), chat.indexOf('return true; // handed to XMTP'));
    for (const part of ['realId), realId, sentAt)', 'sentAtNs: sentAt,', 'lastAt: new Date(sentAt)']) expect(send).toContain(part);
    expect(send).not.toContain('lastAt: new Date()');
  });
});
