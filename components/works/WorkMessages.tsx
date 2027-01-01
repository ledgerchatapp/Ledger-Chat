'use client';
/** The messages about works in the chat with the agent: its own as cards, and the person's as what they asked for instead of JSON. */
import React from 'react';
import { ChevronDown } from 'lucide-react';
import { AgentLabel } from '@/components/agents/AgentMessageCard';
import { useT } from '@/lib/i18n/client';
import { goalOf, moreText, type Asked, type WorkMessage } from '@/lib/works/protocol';
import { currentWork, sendToAgent, useWorks } from '@/lib/works/store';
import { WorkCard } from './WorkCard';

const CARD = 'lg-card rounded-[18px] border border-[#e8e8e6] bg-white px-4 py-3 max-w-[340px] text-left';

export function WorkMessageCard({ message, linkName, agent }: { message: WorkMessage; linkName: string; agent: string }) {
  const t = useT();
  const s = useWorks();
  if (message.kind === 'part') return (
    <div className={CARD} data-testid="work-part">
      <div className="flex items-center gap-2"><AgentLabel name={linkName} /><span className="text-[11.5px] tabular-nums text-[#626554]">{message.part}/{message.of}</span></div>
      <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#141900]">{message.text}</p>
      {message.more && <button type="button" className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#e8e8e6] px-4 text-[13.5px] font-semibold text-[#141900]" onClick={() => sendToAgent(agent, moreText(message.code))}><ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />{t('Show more')}</button>}
    </div>
  );
  const works = message.kind === 'report' ? message.works : [message.work];
  return (
    <div className="flex w-full max-w-[340px] flex-col gap-2" data-testid={message.kind === 'report' ? 'work-report' : 'work-message'}>
      <div className="flex items-center gap-2 px-1"><AgentLabel name={linkName} />{message.kind === 'report' && <span className="text-[12.5px] font-semibold text-[#4b4f3b]">{t('While you slept')}</span>}</div>
      {works.map((n) => {
        // Its buttons only while nothing newer was said about it; then the card with the buttons is the newer one.
        const now = currentWork(s, n.code, agent);
        const same = !!now && now.state === n.state && now.body === n.body && !now.received;
        return <WorkCard key={n.code} work={same ? now : { ...n, agent, goal: now?.goal }} actions={same} />;
      })}
      {message.kind === 'report' && message.left ? <p className="px-1 text-[13px] text-[#4b4f3b]">{message.left}</p> : null}
    </div>
  );
}

/** What the person sent: the words of the order, or what the button said. */
export function AskedCard({ asked }: { asked: Asked }) {
  const t = useT();
  const line = asked.kind === 'work' ? (asked.part === 1 ? goalOf(asked.piece) : t('The rest of what you asked for'))
    : asked.kind === 'answer' ? t('Your answer') : asked.kind === 'cap' ? t('A higher limit') : asked.kind === 'done' ? t('Received: erase it')
    : asked.kind === 'stop' ? t('Stop it') : asked.kind === 'more' ? t('Read all of it') : asked.kind === 'night' ? t('Nothing rings until {hour}', { hour: asked.clock }) : t('I am up');
  return (
    <div className={CARD} data-testid="work-asked" data-kind={asked.kind}>
      {asked.kind === 'work' && asked.part === 1 ? <p className="text-[12px] font-semibold text-[#626554]">{t('You asked for a work')}</p> : null}
      <p className="break-words text-[14.5px] leading-snug text-[#141900]">{line}</p>
    </div>
  );
}
