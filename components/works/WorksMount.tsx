'use client';
/** WorksHost with the chat's own hands: it reads the conversation with an agent from this device and writes only to that agent, whichever chat is open. */
import React from 'react';
import { contentText } from '@/lib/chat/normalizeContent';
import { unwrapMessage } from '@/lib/chat/unwrap-message';
import { isAgentChat } from '@/lib/works/store';
import { nsToDate, recentDmMessagesFull, sendMessage } from '@/lib/xmtp/client';
import { WorksHost } from './WorksHost';

export function WorksMount({ account, client, chats, nameOf, onOpenChat }: {
  account: string;
  client: any;
  chats: ReadonlyArray<{ peerAddress: string; lastAt?: unknown }>;
  nameOf: (peer: string) => string;
  onOpenChat: (peer: string) => void;
}) {
  return (
    <WorksHost
      account={account}
      news={chats.map((c) => (isAgentChat(c.peerAddress) ? `${c.peerAddress}:${String(c.lastAt)}` : '')).join('')}
      read={async (agent) => {
        const me = String(client.inboxId ?? '').toLowerCase();
        return (await recentDmMessagesFull(client, agent, 400)).filter((m: any) => m?.id && m.deliveryStatus !== 2 && m.deliveryStatus !== 'failed')
          .map((m: any) => ({ id: String(m.id), text: unwrapMessage(contentText(m)).text, mine: String(m.senderInboxId ?? '').toLowerCase() === me, at: nsToDate(m.sentAtNs ?? m.sentAt).getTime() }));
      }}
      send={async (agent, text) => { await sendMessage(client, agent, text, account); }}
      nameOf={nameOf}
      onOpenChat={onOpenChat}
    />
  );
}
