'use client';
/** Works in the list of chats, under Ledger Chat Agent; and, in the morning, the report. Only where the person has an agent. */
import React from 'react';
import { Layers, Sunrise } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { isLive } from '@/lib/works/board';
import { openWorks, useWorks } from '@/lib/works/store';

const ROW = 'lg-row-card w-full md:w-[calc(100%-20px)] md:mx-2.5 text-left px-4 py-3 md:px-3 md:py-2.5 rounded-none md:rounded-2xl flex items-center gap-3 transition-colors';

export function WorksRow() {
  const t = useT();
  const s = useWorks();
  if (!s.on || !s.agents.length) return null;
  const works = s.board.works.filter((w) => !w.received);
  const need = works.filter((w) => w.state === 'asks' || w.state === 'parked').length;
  const ready = works.filter((w) => w.state === 'ready').length;
  const live = works.filter(isLive).length;
  const report = s.board.report && s.board.report.id !== s.seen ? s.board.report : null;
  const line = [need && (need === 1 ? t('1 needs you') : t('{n} need you', { n: need })), ready && (ready === 1 ? t('1 is ready') : t('{n} are ready', { n: ready })), live && (live === 1 ? t('1 going on') : t('{n} going on', { n: live }))].filter(Boolean).join(' · ') || t('Ask for one from any chat');
  const Icon = report ? Sunrise : Layers;
  return (
    <button type="button" onClick={() => openWorks({ view: 'list' })} data-testid="works-row" data-report={report ? '1' : '0'} className={ROW}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#141900] text-[#fff9f2]"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-semibold text-[#141900]">{report ? t('While you slept') : t('Works')}</span>
        <span className="block truncate text-[13.5px] text-[#626554]">{line}</span>
      </span>
      {report || need ? <span className="brand-here h-2.5 w-2.5 shrink-0 rounded-full" aria-hidden="true" /> : null}
    </button>
  );
}
