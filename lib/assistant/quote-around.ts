import { clearedAtMs, survivesClear } from '@/lib/chat/cleared-chats';
import { isHidden } from '@/lib/chat/deleted-messages';
import { isControlMessage } from '@/lib/xmtp/message-kind';
import { messagesBefore } from './handoff';
import type { Quote } from './types';

/**
 * A message of a chat with one person, for an agent, and the ones before it. Those are only offered: they go if the person adds them there.
 * The same rules as the thread: nothing deleted, cleared or made to disappear.
 */
export function quoteAround(messages: readonly any[], at: { peer: string; id: string; text: string; mine: boolean }, me: { inboxId?: string | null; accounts: Parameters<typeof clearedAtMs>[1] }, secret: (c: unknown) => boolean): Quote {
  const conv = `dm-${at.peer.toLowerCase()}`, cleared = clearedAtMs(at.peer, me.accounts);
  const near = messages.filter((m) => (m.conversationId || '').toLowerCase() === conv && !m.burnAtNs && !isHidden(at.peer, m.id) && !isControlMessage(m)
    && (cleared <= 0 || survivesClear(m.sentAtNs ?? m.sentAt ?? m.sent, cleared)))
    .map((m) => ({ id: String(m.id), content: m.content, sentAt: Number(m.sentAtNs) || 0, from: m.isMe || (me.inboxId && m.senderInboxId === me.inboxId) ? 'me' : String(m.senderInboxId || m.senderAddress || '?') }));
  return { text: at.text, mine: at.mine, before: messagesBefore(near, at.id, 'me', secret) };
}
