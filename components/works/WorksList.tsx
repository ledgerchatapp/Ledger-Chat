'use client';
/** Every work, what needs the person first, and the night: one press, an hour, and nothing rings until then. */
import React, { useState } from 'react';
import { Moon } from 'lucide-react';
import { LdNote } from '@/components/ledger-ds';
import { EmptyState, PrimaryButton } from '@/components/chat/ui/kit';
import { useT } from '@/lib/i18n/client';
import { byNeed, isLive, mostTonight, nextAt, type Board } from '@/lib/works/board';
import { usd } from './words';
import { WorkCard } from './WorkCard';

export function WorksList({ board, nameOf, hour, onHour, onSleep, onUp, onOpenAgent, hasAgent }: {
  board: Board;
  /** The chat a work came from, or null when this device does not know. */
  nameOf: (code: string) => string | null;
  hour: string; onHour: (h: string) => void;
  onSleep: (until: Date) => void; onUp: () => void;
  onOpenAgent: (agent: string) => void;
  hasAgent: boolean;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const works = byNeed(board.works);
  const live = works.filter(isLive).length;
  const night = board.nights[0];
  const until = nextAt(hour);
  const most = mostTonight(works);
  if (!hasAgent) return (
    <div className="px-5 pb-6 flex flex-col gap-4">
      <p className="text-[14.5px] leading-snug text-[#4b4f3b]">{t('The works are done by your own agent, with your own Anthropic account. It is set up once, on a computer.')}</p>
      <a href="/agent/computer" target="_blank" rel="noreferrer" className="lg-ink inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#141900] px-5 text-[15px] font-semibold text-white">{t('Set up my agent')}</a>
    </div>
  );
  return (
    <div className="px-5 pb-6 flex flex-col gap-4" data-testid="works-list">
      {night ? (
        <div className="rounded-2xl bg-[#f9f3ea] px-4 py-3 flex items-center gap-3" data-testid="works-night">
          <Moon size={18} strokeWidth={1.9} className="shrink-0 text-[#4b4f3b]" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[14px] leading-snug text-[#141900]">{t('Nothing rings until {hour}', { hour: night.clock })}</p>
          <button type="button" className="min-h-[40px] shrink-0 rounded-full border border-[#e8e8e6] bg-white px-4 text-[13.5px] font-semibold text-[#141900]" onClick={onUp}>{t('I am up')}</button>
        </div>
      ) : asking ? (
        <div className="lg-card rounded-2xl px-4 py-4 flex flex-col gap-3" data-testid="works-sleep">
          <label htmlFor="works-hour" className="text-[14.5px] font-semibold text-[#141900]">{t('Tell me everything at')}</label>
          <input id="works-hour" type="time" required value={hour} onChange={(e) => onHour(e.target.value)} className="lg-card h-11 rounded-xl px-3 text-[16px] text-[#141900] outline-none focus:border-[#141900]" />
          <p className="text-[13.5px] leading-snug text-[#4b4f3b]">{live === 0 ? t('Nothing is going on now. Your agent stays quiet all the same.') : most === null ? t('What is going on keeps its own limits.') : t('While you sleep it can spend {amount} at most.', { amount: usd(most) })}</p>
          <PrimaryButton className="w-full" disabled={!until} onClick={() => { if (until) { onSleep(until); setAsking(false); } }}>{t('Good night')}</PrimaryButton>
        </div>
      ) : (
        <button type="button" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#e8e8e6] bg-white px-5 text-[15px] font-semibold text-[#141900]" onClick={() => setAsking(true)} data-testid="works-to-sleep">
          <Moon size={18} strokeWidth={1.9} aria-hidden="true" />{t('I am going to sleep')}
        </button>
      )}
      {works.length ? works.map((w) => <WorkCard key={`${w.agent}:${w.code}:${w.at}`} work={w} actions chat={nameOf(w.code)} onOpenAgent={() => onOpenAgent(w.agent)} />) : (
        <EmptyState title={t('No works yet')} text={t('Hold a chat in the list, or a message in it, and ask for one.')} />
      )}
      {works.length > 0 && <LdNote icon="clock">{t('What is going on goes on with this phone off. Your agent tells it when it is on.')}</LdNote>}
    </div>
  );
}
