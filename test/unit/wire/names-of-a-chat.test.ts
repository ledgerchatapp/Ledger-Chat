/** lib/wire/client.ts keeps what the engine says of each chat, by each of its names. When a chat changes, all of them have to forget. */
import { describe, expect, it } from 'vitest';
import type { WireChat, WireLink, WireNote } from '@/lib/wire/core';
import { wireClient } from '@/lib/wire/client';

const ID = 'ab'.repeat(32), WAS = 'cd'.repeat(16), OTHER = 'ef'.repeat(32);

describe('a private chat that comes from the old network', () => {
  it('is known as it is now also by the name that it had there', async () => {
    let tell = (_: WireNote) => {};
    const chat = { id: ID, kind: 'unknown', state: 'coming in', born: 1, peer: null, was: [WAS] } as unknown as WireChat;
    const link = {
      call: async (name: string) => (name === 'me' ? { account: '12'.repeat(32), address: '', device: '34'.repeat(32), devices: [], in: true, on: true, idle: true } : name === 'chats' ? [{ ...chat }] : name === 'settings' ? {} : null),
      onNote: (l: typeof tell) => { const before = tell; tell = (n) => { before(n); l(n); }; return () => {}; },
      close() {},
    } as unknown as WireLink;
    const client = await wireClient({ link, sign: async () => '' });
    expect(await client.conversations.getConversationById(WAS)).toBeUndefined(); // this device is not in it yet
    Object.assign(chat, { kind: 'private', state: 'in', peer: OTHER });
    tell({ kind: 'group', group: ID });
    expect((await client.conversations.getConversationById(WAS))?.id).toBeDefined();
  });
});
