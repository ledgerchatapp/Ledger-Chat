'use client';
/** "Ask for a work", in the menu of a chat of the list, in the one of a message and in the + menu: only in a chat with one person, never in the one with the agent. */
import React from 'react';
import { Layers } from 'lucide-react';
import type { Quote } from '@/lib/assistant/types';
import { useT } from '@/lib/i18n/client';
import { isAgentChat, openWorks } from '@/lib/works/store';

export const canAskWork = (peer: string | null | undefined): peer is string => !!peer && /^0x[0-9a-f]{40}$/i.test(peer) && !isAgentChat(peer);

export function AskWorkItem({ on, peer, quote, onClose, className, testId }: {
  on: boolean;
  peer: string | null | undefined;
  /** The message it starts from. */
  quote?: () => Quote;
  onClose: () => void;
  className: string;
  testId: string;
}) {
  const t = useT();
  if (!on || !canAskWork(peer)) return null;
  return (
    <button role="menuitem" type="button" data-testid={testId} onClick={() => { const q = quote?.(); onClose(); openWorks({ view: 'ask', peer, quote: q }); }} className={className}>
      <Layers size={16} strokeWidth={1.8} className="text-[var(--ld-text-2)]" aria-hidden="true" />{" "}{t('Ask for a work')}
    </button>
  );
}

/** The same, for the + menu, which takes a list. */
export const askWorkDrawer = (on: boolean, peer: string | null | undefined, t: (s: string) => string, onClose: () => void) => (on && canAskWork(peer)
  ? [{ id: 'work', group: 'Plan' as const, icon: <Layers size={19} strokeWidth={1.8} />, label: t('Ask for a work'), sublabel: t('Your agent does it while you are away'), onClick: () => { openWorks({ view: 'ask', peer }); onClose(); } }]
  : []);
