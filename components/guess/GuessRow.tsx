'use client';
/**
 * Guess me in the list of chats, under Private Notes: where the five of each day are found. Lit while today's are not picked.
 * Whoever does not want it there takes it off from its own sheet; it stays in the + of every chat.
 */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import { today } from '@/lib/guess/game';
import { answersOn, useGuessData } from '@/lib/guess/store';
import { guessOn, openGuess } from '@/lib/guess/open';
import { GuessGlyph } from './parts';

export function GuessRow() {
  const t = useT();
  const data = useGuessData(), day = today(), picked = !!data.days[day], answers = answersOn(data, day);
  if (data.hidden || !guessOn()) return null;
  const line = !picked ? t('Your five of today are waiting') : answers === 1 ? t('1 person tried to guess you today') : answers > 1 ? t('{count} people tried to guess you today', { count: answers }) : t('See who can guess your five');
  return (
    <button type="button" onClick={() => openGuess({ home: true })} data-testid="guess-row" data-picked={picked ? '1' : '0'} className="lg-row-card w-full md:w-[calc(100%-20px)] md:mx-2.5 text-left px-4 py-3 md:px-3 md:py-2.5 rounded-none md:rounded-2xl flex items-center gap-3 transition-colors">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#141900] text-[#fff9f2]"><GuessGlyph size={23} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-semibold text-[#141900]">{t('Guess me')}</span>
        <span className="block truncate text-[13.5px] text-[#626554]">{line}</span>
      </span>
      {picked ? null : <span className="brand-here h-2.5 w-2.5 shrink-0 rounded-full" aria-hidden="true" />}
    </button>
  );
}
