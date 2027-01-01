'use client';
/** /guess: Guess me for whoever arrives from a link, with no account (docs/product/guess.md). It has no app shell around it (app/layout.tsx), so the way into the app is a full load. */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { readCode, today, type Code } from '@/lib/guess/game';
import { keepGuess } from '@/lib/guess/keep';
import { GuessGame } from './GuessGame';
import { People } from './parts';
import s from './guess.module.css';

interface Start { n: number; day: number; from?: { code: Code | null; who: null; text: string } }
/** What comes after the # of the address. Anything that is not a game is said so, not ignored: somebody sent it. */
function readAddress(n: number): Start {
  const text = window.location.hash.slice(1), code = readCode(text);
  return { n, day: code?.day ?? today(), ...(text ? { from: { code, who: null, text: window.location.href } } : {}) };
}

export function GuessPage() {
  const t = useT();
  const [lit, setLit] = useState(false);
  // The address and what this device remembers are only known in the browser: the first frame is the ground and the words around.
  const [start, setStart] = useState<Start | null>(null);
  useEffect(() => {
    let n = 0;
    const read = () => setStart(readAddress(++n));
    read();
    void keepGuess();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return (
    <main id="main-content" data-tone="fixed" tabIndex={-1} className={`${s.page} ${lit ? s.lit : ''}`}>
      <div className={s.wide}>
        <div className={s.play}>
          <div className={s.head}><h1>{t('Guess me')}</h1><p>{start ? t('No. {n}', { n: start.day }) : ''}</p></div>
          <div style={{ minHeight: 'min(560px, 120vw)' }}>{start ? <GuessGame key={start.n} start={start.from} onLit={setLit} /> : null}</div>
        </div>
        <div className={s.side}>
          <section><h2>{t('Who knows you best')}</h2>{start ? <People /> : null}</section>
          <section>
            <h2>{t('How it works')}</h2>
            <ul className={s.how}>
              <li><b>{t('One minute a day')}</b>{t('The same five questions for everybody, everywhere. Tomorrow, five others.')}</li>
              <li><b>{t('Each person is a new game')}</b>{t('There is no answer that somebody can give away: the answer is you.')}</li>
              <li><b>{t('With no account and no server')}</b>{t('Your picks travel inside the link, covered but not encrypted: somebody who writes code could look. Who guesses whom stays on this device.')}</li>
            </ul>
          </section>
          <section>
            <h2>{t('In your chats')}</h2>
            <p>{t('In Ledger Chat it is played inside the conversation, with no links to copy.')}</p>
            <a className={s.btn} style={{ marginTop: 14 }} href="/chat">{t('Open Ledger Chat')}</a>
          </section>
        </div>
      </div>
    </main>
  );
}
