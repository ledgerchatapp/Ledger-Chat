'use client';
/** What can be asked about a message, in its menu: to Ledger Chat Agent, and for a work (Living chats). Out of LedgerChatV2.tsx on 1 Jan 2027. */
import React from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import { loadAttachment } from '@/components/chat/RemoteAttachmentBubble';
import { AskWorkItem } from '@/components/works/AskWorkItem';
import { askableFile, quotable } from '@/lib/assistant/handoff';
import type { Quote } from '@/lib/assistant/types';
import { useT } from '@/lib/i18n/client';

export function MessageAsks({ content, burns, peer, agent, works, secret, quote, onAskAgent, onClose, className }: {
  content: string;
  /** It disappears: a copy elsewhere would outlive it. */
  burns: boolean;
  peer: string | null | undefined;
  agent: boolean;
  works: boolean;
  secret: (c: unknown) => boolean;
  quote: (peer: string, text: string) => Quote;
  onAskAgent: (ask: { quote: Quote | null; file?: () => Promise<File> }) => void;
  onClose: () => void;
  className: string;
}) {
  const t = useT();
  if (burns) return null;
  const text = quotable(content, secret), att = askableFile(content);
  return (
    <>
      {agent && (text || att) && (
        <button role="menuitem" type="button" data-testid="ask-agent" onClick={() => {
          onClose();
          if (att) onAskAgent({ quote: null, file: async () => { const d = await loadAttachment(att); return new File([await (await fetch(d.url)).blob()], att.filename, { type: d.type }); } });
          else if (text && peer) onAskAgent({ quote: quote(peer, text) });
        }} className={className}>
          <MessageCircleQuestion size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" aria-hidden="true" />{" "}{t('Ask Ledger Chat Agent')}
        </button>
      )}
      <AskWorkItem on={works && !!text} peer={peer} quote={text && peer ? () => quote(peer, text) : undefined} onClose={onClose} className={className} testId="ask-work-message" />
    </>
  );
}
