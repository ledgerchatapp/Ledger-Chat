'use client';
/** Asking for a work from a chat: what, how the person will know it is right, how much at most, and exactly what leaves the phone. */
import React, { useEffect, useMemo, useState } from 'react';
import { LdNote, LdSegmented, LdToggleRow } from '@/components/ledger-ds';
import { PrimaryButton } from '@/components/chat/ui/kit';
import { useLocale, useT } from '@/lib/i18n/client';
import { detectSecret, loadWordlist } from '@/lib/safety/secret-guard';
import type { Quote } from '@/lib/assistant/types';
import { CAPS, MAX_DONE, MAX_DONE_TEXT, MAX_GOAL, fits, type Cap, type Order } from '@/lib/works/protocol';
import { usd } from './words';

const FIELD = 'lg-card w-full rounded-xl px-3 py-2.5 text-[15px] leading-snug text-[#141900] outline-none focus:border-[#141900]';

export function AskWork({ quote, agents, busy, onAsk }: {
  quote: Quote | null;
  agents: Array<{ address: string; name: string }>;
  busy: boolean;
  onAsk: (agent: string, order: Order) => void;
}) {
  const t = useT();
  const lang = useLocale();
  const [goal, setGoal] = useState('');
  const [done, setDone] = useState('');
  const [cap, setCap] = useState<Cap>(100);
  const [web, setWeb] = useState(!quote);
  const [withQuote, setWithQuote] = useState(!!quote);
  const [withBefore, setWithBefore] = useState(false);
  const [agent, setAgent] = useState(agents[0]?.address ?? '');
  const [words, setWords] = useState<ReadonlySet<string> | null>(null);
  const [okSecret, setOkSecret] = useState('');
  useEffect(() => { let live = true; void loadWordlist().then((l) => { if (live) setWords(l); }); return () => { live = false; }; }, []);

  const before = useMemo(() => quote?.before ?? [], [quote]);
  const order = useMemo<Order>(() => {
    const quotes = quote && withQuote ? [...(withBefore ? before : []), { text: quote.text, who: quote.mine ? 0 : Math.max(1, ...before.map((b) => b.who)) }].map(({ text, who }) => ({ text, who })) : [];
    return { goal: goal.trim(), done: done.split('\n').map((l) => l.trim()).filter(Boolean), cap, web: web && !quotes.length, quotes, lang };
  }, [quote, before, withQuote, withBefore, goal, done, cap, web, lang]);

  const all = [order.goal, ...order.done, ...order.quotes.map((q) => q.text)].join('\n');
  const secret = useMemo(() => [order.goal, ...order.done, ...order.quotes.map((q) => q.text)].some((x) => detectSecret(x, words)), [order, words]);
  const held = secret && okSecret !== all;
  const wrong = order.done.length > MAX_DONE || order.done.some((d) => d.length > MAX_DONE_TEXT) ? t('Up to {n} lines, of {m} characters each.', { n: MAX_DONE, m: MAX_DONE_TEXT }) : order.goal && !fits(order) ? t('It is too long. Add fewer messages.') : null;
  const ready = !!order.goal && !wrong && !held && !busy;

  return (
    <div className="px-5 pb-5 flex flex-col gap-4" data-testid="ask-work">
      <div>
        <label htmlFor="work-goal" className="ld-label block !mb-1.5">{t('What do you want?')}</label>
        <textarea id="work-goal" value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={MAX_GOAL} rows={3} className={FIELD} placeholder={t('Compare venues near Bucharest for 80 people in June and give me three')} />
      </div>
      <div>
        <label htmlFor="work-done" className="ld-label block !mb-1.5">{t('How will you know it is right?')}</label>
        <textarea id="work-done" value={done} onChange={(e) => setDone(e.target.value)} rows={2} className={FIELD} placeholder={t('One thing on each line: the price of each one, and where it says so')} aria-describedby="work-done-err" />
        <p id="work-done-err" className="mt-1 text-[13px] text-[#c0362c] empty:hidden" aria-live="polite">{wrong}</p>
      </div>
      <div>
        <p className="ld-label !mb-1.5">{t('How much at most?')}</p>
        <LdSegmented<string> label={t('How much at most?')} value={String(cap)} onChange={(v) => setCap(Number(v) as Cap)} options={CAPS.map((c) => ({ value: String(c), label: usd(c) }))} />
        <p className="ld-meta !mt-1.5">{t('From your own Anthropic account. It can go over by a few cents.')}</p>
      </div>
      {quote && (
        <div className="lg-card rounded-2xl px-1 py-1">
          <LdToggleRow title={t('Add the message you picked')} checked={withQuote} onChange={setWithQuote} />
          {before.length > 0 && withQuote ? <LdToggleRow title={t('Add the messages before it: {n}', { n: before.length })} checked={withBefore} onChange={setWithBefore} /> : null}
        </div>
      )}
      <div className="lg-card rounded-2xl px-1 py-1">
        {order.quotes.length
          ? <p className="px-3 py-2.5 text-[13.5px] leading-snug text-[#4b4f3b]">{t('With messages of a chat in it, it does not use the web: nothing written in them can then take anything out.')}</p>
          : <LdToggleRow title={t('It may look on the web')} checked={web} onChange={setWeb} />}
      </div>
      {agents.length > 1 && (
        <div>
          <label htmlFor="work-agent" className="ld-label block !mb-1.5">{t('Which agent?')}</label>
          <select id="work-agent" value={agent} onChange={(e) => setAgent(e.target.value)} className={FIELD}>{agents.map((a) => <option key={a.address} value={a.address}>{a.name}</option>)}</select>
        </div>
      )}
      <section aria-label={t('What leaves this phone')}>
        <p className="ld-label !mb-1.5">{t('What leaves this phone')}</p>
        <div className="rounded-2xl bg-[#f9f3ea] px-4 py-3 text-[13.5px] leading-snug text-[#4b4f3b] flex flex-col gap-2" data-testid="work-leaves">
          {all.trim() ? (<>
            {order.goal && <p className="whitespace-pre-wrap break-words">{order.goal}</p>}
            {order.done.length > 0 && <ul className="list-disc pl-5">{order.done.map((d, i) => <li key={i} className="break-words">{d}</li>)}</ul>}
            {order.quotes.map((q, i) => <p key={i} className="whitespace-pre-wrap break-words border-l-2 border-[#e8e8e6] pl-3"><span className="font-semibold">{q.who === 0 ? t('You') : t('Person {n}', { n: q.who })}: </span>{q.text}</p>)}
          </>) : <p>{t('Only what you write above.')}</p>}
        </div>
      </section>
      <LdNote>{t('It goes sealed to your agent, and from there to Anthropic, which keeps it until you press Received. Neither of them is told which chat it comes from, or with whom.')}</LdNote>
      {held && (
        <div role="alertdialog" aria-label={t('This looks like a recovery phrase or a private key')} className="rounded-2xl bg-[#fdeeec] px-4 py-3 flex flex-col gap-2">
          <p className="text-[14px] leading-snug text-[#c0362c]">{t('This looks like a recovery phrase or a private key')}</p>
          <button type="button" className="self-start text-[13.5px] font-semibold text-[#141900] underline" onClick={() => setOkSecret(all)}>{t('It is not. Send it')}</button>
        </div>
      )}
      <PrimaryButton className="w-full" disabled={!ready} onClick={() => onAsk(agent, order)}>{busy ? t('Sending…') : t('Ask for it')}</PrimaryButton>
    </div>
  );
}
