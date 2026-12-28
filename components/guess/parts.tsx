'use client';
/** The pieces of Guess me that the page, the sheet and the card of the chat draw the same way (docs/product/guess.md). */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import { hitsOf, roundsOf, type Picks } from '@/lib/guess/game';
import { peopleByMe, useGuessData, type Tally } from '@/lib/guess/store';
import s from './guess.module.css';

/** Four pieces, one of them found. */
export function GuessGlyph({ size = 19 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7.5" height="7.5" rx="2.2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2" />
      <path d="M13.6 17.6l2.6 2.7 5-5.6" />
    </svg>
  );
}

export function Steps({ hits, at }: { /** While guessing: how each one went. */ hits?: readonly boolean[]; at: number }) {
  return (
    <div className={s.steps} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <i key={i} className={hits ? (i < hits.length ? (hits[i] ? s.yes : s.no) : undefined) : i < at ? s.past : undefined} />)}
    </div>
  );
}

/** How it went, one band for each question. With `day` and `picks`, also what was picked; without them, only right or wrong. */
export function Bands({ hits, day, picks, guess }: { hits: readonly boolean[]; day?: number; picks?: Picks; guess?: Picks }) {
  const t = useT();
  const rounds = day !== undefined && picks ? roundsOf(day) : null;
  return (
    <ul className={s.bands}>
      {hits.map((hit, i) => (
        <li key={i} className={hit ? s.yes : undefined}>
          {rounds && picks ? <span>{rounds[i].pictures[picks[i]]}</span> : null}
          <small>
            <span className="sr-only">{hit ? t('Correct') : t('Not this one')}</span>
            {hit ? <span aria-hidden="true">✓</span> : rounds && guess ? <><span aria-hidden="true">✕</span><br /><span>{rounds[i].pictures[guess[i]]}</span></> : <span aria-hidden="true">✕</span>}
          </small>
        </li>
      ))}
    </ul>
  );
}
export const bandsFor = (guess: Picks, picks: Picks, day: number) => ({ hits: hitsOf(guess, picks), day, picks, guess });

/** Five that nobody has guessed yet: with their pictures for whoever picked them, covered for the rest. */
export function Covered({ day, picks }: { day: number; picks?: Picks }) {
  const t = useT();
  const rounds = picks ? roundsOf(day) : null;
  return (
    <ul className={`${s.bands} ${s.short}`} aria-label={rounds ? t('Your five picks') : t('Five picks, covered')}>
      {[0, 1, 2, 3, 4].map((i) => <li key={i} aria-hidden={rounds ? undefined : true}>{rounds && picks ? rounds[i].pictures[picks[i]] : <span style={{ fontSize: 20 }}>?</span>}</li>)}
    </ul>
  );
}

function Rate({ label, tally }: { label: string; tally: Tally }) {
  if (!tally[1]) return null;
  const share = Math.round((tally[0] / tally[1]) * 100);
  return <div className={s.rate}><span>{label}</span><div className={s.way} aria-hidden="true"><i style={{ width: `${share}%` }} /></div><span>{share}%</span></div>;
}
/** Who guesses whom, next to what pure chance gets right. Worked out on this device, and only here. */
export function People() {
  const t = useT();
  const people = peopleByMe(useGuessData()).slice(0, 12);
  return (
    <div className={s.people} data-testid="guess-people">
      {people.length ? people.map((p, i) => (
        <div key={i} className={s.person}><b>{p.name}</b><Rate label={t('Guesses you')} tally={p.me} /><Rate label={t('You guess them')} tally={p.them} /></div>
      )) : <div><p style={{ marginBottom: 12 }}>{t('When somebody guesses you, they show up here.')}</p><div className={s.way} aria-hidden="true" /></div>}
      <p>{t('The line is 25%: what chance alone gets right.')}</p>
    </div>
  );
}
