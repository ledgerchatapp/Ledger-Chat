'use client';
/**
 * Guess me in a conversation (docs/product/guess.md). The message is a link and nothing else (lib/guess/game.ts, readMessage);
 * this draws it: five covered pieces with a button for whoever has not tried, or how it went. The name is the one the chat knows,
 * never the one the link carries. It opens in the sheet of the chat, without leaving it.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { count, dateOf, hitsOf, type Code, type Picks } from '@/lib/guess/game';
import { answered, learnMine, triedBefore, useGuessData, type Who } from '@/lib/guess/store';
import { openGuess } from '@/lib/guess/open';
import { Bands, Covered } from './parts';
import s from './guess.module.css';

/** The picks that have gone by on this screen: in a group, how somebody did with the five of somebody else. */
const passed = new Map<string, Picks>();

export function GuessCard({ code, isMe, who }: { code: Code; isMe: boolean; who: Who }) {
  const t = useT();
  const data = useGuessData();
  useState(() => { if (code.picks) { if (passed.size > 400) passed.clear(); passed.set(`${code.day}.${code.id}`, code.picks); } });
  useEffect(() => { if (isMe) learnMine(code); else answered(code, who); }, [code, isMe, who]);

  const locale = typeof document === 'undefined' ? 'en' : document.documentElement.lang || 'en';
  const date = useMemo(() => dateOf(code.day).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }), [code.day, locale]);
  const name = who.name || t('Somebody'), mine = data.days[code.day];
  const tried = isMe ? null : triedBefore(data, code);
  const forMe = !isMe && !!mine && code.to === mine.id;

  let title: string, middle: React.ReactNode = null, line = '';
  if (code.guess) {
    const picks = forMe ? mine.picks : passed.get(`${code.day}.${code.to}`) ?? null, hits = picks ? hitsOf(code.guess, picks) : null, n = hits ? count(hits) : 0;
    title = isMe ? (hits ? t('Your answer: {n} of 5', { n }) : t('You sent your answer')) : hits ? t('{name} guessed {n} of 5', { name, n }) : t('{name} sent an answer', { name });
    // With the pictures only for whoever picked them. My own answer has them right above, and the rest of a group sees right or wrong.
    middle = hits && picks ? (forMe ? <Bands hits={hits} day={code.day} picks={picks} guess={code.guess} /> : <Bands hits={hits} />) : null;
    if (code.picks && isMe) line = t('With your five, for them to guess.');
    else if (code.picks && !tried) line = t('And there are five of theirs for you to guess.');
  } else if (isMe) {
    title = t('Your five are out');
    middle = <Covered day={code.day} picks={code.picks ?? undefined} />;
    line = t('Only you see them. They stay covered until somebody tries.');
  } else if (tried && code.picks) {
    const hits = hitsOf(tried, code.picks);
    title = t('You guessed {n} of 5', { n: count(hits) });
    middle = <Bands hits={hits} day={code.day} picks={code.picks} guess={tried} />;
  } else {
    title = t('Can you guess {name}?', { name });
    middle = <Covered day={code.day} />;
    line = t('Five questions, one minute.');
  }
  const playable = !isMe && !!code.picks && !tried;
  return (
    <div data-tone="fixed" className={`${s.stage} ${s.card}`} style={{ borderRadius: isMe ? '18px 18px 6px 18px' : '18px 18px 18px 6px' }} data-testid="guess-card" data-state={code.guess ? 'answer' : playable ? 'open' : isMe ? 'mine' : 'tried'}>
      <p className={s.label}><span>{t('Guess me')}</span><span>{date}</span></p>
      <h3>{title}</h3>
      {middle}
      {line ? <p className={s.sub}>{line}</p> : null}
      {playable ? <button type="button" className={`${s.btn} ${s.go}`} onClick={() => openGuess({ code: { ...code, guess: null, to: 0 }, who })}>{code.guess ? t('Guess theirs') : t('Guess')}</button> : null}
    </div>
  );
}
