'use client';
/**
 * One work: what was asked, how it stands and what can be done about it. In the chat with the agent it draws one message, and its buttons
 * are there only while that message is the newest about that work: an old card cannot stop, answer or erase anything.
 */
import React, { useState } from 'react';
import { ChevronDown, Square } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { CAPS, answerText, capText, doneText, moreText, stopText, type WorkNews } from '@/lib/works/protocol';
import { isLive, type Work } from '@/lib/works/board';
import { sendToAgent } from '@/lib/works/store';
import { TONE, stateWords, usd } from './words';

const ROUND = 'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#e8e8e6] px-4 text-[13.5px] font-semibold text-[#141900] disabled:opacity-60';
const INK = 'lg-ink min-h-[40px] rounded-full bg-[#141900] px-4 text-[13.5px] font-semibold text-white disabled:opacity-60';

export function WorkCard({ work, actions, chat, onOpenAgent }: {
  work: Work | (WorkNews & { agent: string; goal?: string; cap?: number | null; waiting?: boolean });
  actions: boolean;
  /** The name of the chat it came from, when this device knows it. */
  chat?: string | null;
  /** The long answer arrives in the chat with the agent. */
  onOpenAgent?: () => void;
}) {
  const t = useT();
  const [own, setOwn] = useState('');
  const [writing, setWriting] = useState(false);
  const [sure, setSure] = useState(false);
  const s = stateWords(t, work);
  const send = (text: string) => sendToAgent(work.agent, text);
  const waiting = work.waiting === true && work.state !== 'sent';
  const over = CAPS.filter((c) => c > Math.max(work.cap ?? 0, work.cents ?? 0));
  const readable = work.more && !isLive(work);
  return (
    <div className="lg-card w-full rounded-[18px] border border-[#e8e8e6] bg-white px-4 py-3 text-left" data-testid="work-card" data-code={work.code} data-state={work.state}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${TONE[s.tone]}`}>{s.word}</span>
        {chat ? <span className="min-w-0 truncate text-[12.5px] font-semibold text-[#4b4f3b]">{chat}</span> : null}
        <span className="ml-auto text-[12px] tabular-nums text-[#626554]">{work.cents !== null ? usd(work.cents) : ''}{work.cents !== null && work.cap ? ` / ${usd(work.cap)}` : ''}</span>
      </div>
      {work.goal ? <p className="mt-2 line-clamp-2 break-words text-[13px] leading-snug text-[#626554]">{work.goal}</p> : null}
      {work.body ? <p className="mt-1.5 whitespace-pre-wrap break-words text-[14.5px] leading-snug text-[#141900]">{work.body}</p> : null}
      {work.state === 'sent' ? <p className="mt-1.5 text-[13px] leading-snug text-[#4b4f3b]">{t('Your agent takes it as soon as it is on.')}</p> : null}

      {actions && waiting ? <p className="mt-3 text-[13px] text-[#4b4f3b]" role="status">{t('Sent. Waiting for your agent.')}</p> : null}
      {actions && !waiting && (
        <div className="mt-3 flex flex-col gap-2 empty:hidden">
          {work.state === 'asks' && !writing && work.options.map((o, i) => (
            <button key={i} type="button" className="min-h-[40px] w-full rounded-[12px] border border-[#e8e8e6] px-3 text-left text-[13.5px] font-medium text-[#141900] hover:bg-[#f9f3ea]" onClick={() => send(answerText(work.code, String(i + 1)))}>{o}</button>
          ))}
          {work.state === 'asks' && (writing || !work.options.length ? (
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) send(answerText(work.code, own)); }}>
              <textarea value={own} onChange={(e) => setOwn(e.target.value)} maxLength={1500} rows={2} aria-label={t('Your answer')} placeholder={t('Your answer')} className="lg-card w-full rounded-xl px-3 py-2 text-[15px] text-[#141900] outline-none focus:border-[#141900]" />
              <button type="submit" className={INK} disabled={!own.trim()}>{t('Send')}</button>
            </form>
          ) : <button type="button" className={ROUND} onClick={() => setWriting(true)}>{t('In my own words')}</button>)}
          {work.state === 'parked' && over.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[#4b4f3b]">{t('Go on, up to')}</span>
              {over.map((c) => <button key={c} type="button" className={ROUND} onClick={() => send(capText(work.code, c))}>{usd(c)}</button>)}
            </div>
          )}
          {(readable || work.stop || !isLive(work)) && (
            <div className="flex flex-wrap gap-2">
              {readable && <button type="button" className={ROUND} onClick={() => { send(moreText(work.code)); onOpenAgent?.(); }}><ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />{t('Read all of it')}</button>}
              {work.stop && isLive(work) && <button type="button" className={ROUND} onClick={() => send(stopText(work.code))}><Square size={14} strokeWidth={2.2} aria-hidden="true" />{t('Stop it')}</button>}
              {!isLive(work) && work.state !== 'erased' && (sure
                ? <span className="flex w-full flex-col gap-2"><span className="text-[13px] leading-snug text-[#4b4f3b]">{t('It is erased from Anthropic and from your agent. What is already in this chat stays.')}</span>
                  <span className="flex gap-2"><button type="button" className={`${INK} flex-1`} onClick={() => send(doneText(work.code))}>{t('Yes, erase it')}</button><button type="button" className={`${ROUND} flex-1`} onClick={() => setSure(false)}>{t('Back')}</button></span></span>
                : <button type="button" className={ROUND} onClick={() => setSure(true)}>{t('Received')}</button>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
