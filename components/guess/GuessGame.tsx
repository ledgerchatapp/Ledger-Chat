'use client';
/**
 * The game itself (docs/product/guess.md): pick five, let somebody guess them, see how it went. The page /guess and the sheet of
 * the chat are the same component. In a chat (`chat`) it goes as a message; outside, as a link, a QR code or the phone in hand.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'react-qr-code';
import { useT } from '@/lib/i18n/client';
import { GUESS_URL, NAME_BYTES, cleanName, count, hitsOf, linkOf, oneIn, readPasted, roundsOf, today, writeCode, type Code, type Picks } from '@/lib/guess/game';
import { answered, guessData, guessed, guessedHere, hideFromList, pickFive, saveName, triedBefore, useGuessData, type Who } from '@/lib/guess/store';
import { offerText, resultPicture, resultText, whatsAppUrl, xUrl } from '@/lib/guess/share';
import { Bands, Covered, Steps } from './parts';
import s from './guess.module.css';

export interface InChat {
  /** The open chat; without one, `choose` asks where to. */
  to?: string;
  /** Sends the message to the open chat. False when it did not go. */
  send?: (text: string) => Promise<boolean>;
  choose?: (text: string) => void;
  /** It is about the list of chats, where the game has its line. */
  home?: boolean;
}
/** Somebody else's five, as a link says: picks and all. */
type Offer = Code & { picks: Picks };
type How = 'chat' | 'link' | 'here' | 'example';
type Done = { v: 'done'; of: Offer; who: Who; guess: number[]; how: How; before?: boolean };
type View =
  | { v: 'pick'; day: number; picks: number[]; then?: Done }
  | { v: 'ready'; day: number; own?: boolean }
  | { v: 'hand'; day: number }
  | { v: 'qr'; day: number }
  | { v: 'guess'; of: Offer; who: Who; guess: number[]; how: How; shown?: boolean }
  | Done
  | { v: 'about'; from: Code; who: Who; hits: boolean[]; picks: Picks }
  | { v: 'paste'; text: string; wrong?: 'broken' | 'other' };

const home = (): View => { const day = today(); return guessData().days[day] ? { v: 'ready', day } : { v: 'pick', day, picks: [] }; };
const named = (name: string): Who => ({ key: name ? `n:${name.toLowerCase()}` : '', name });
const isOffer = (c: Code): c is Offer => !!c.picks;

function open(code: Code | null, who: Who | null, text = ''): View {
  if (!code) return { v: 'paste', text, wrong: 'broken' };
  const mine = guessData().days[code.day], from = who ?? named(code.name), how: How = who ? 'chat' : 'link';
  if (mine?.id === code.id) return { v: 'ready', day: code.day, own: true };
  const hits = answered(code, from);
  if (hits && mine) return { v: 'about', from: code, who: from, hits, picks: mine.picks };
  return isOffer(code) ? challenge(code, from, how) : { v: 'paste', text, wrong: 'other' };
}
function challenge(of: Offer, who: Who, how: How): View {
  const before = triedBefore(guessData(), of);
  return before ? { v: 'done', of, who, guess: before, how, before: true } : { v: 'guess', of, who, guess: [], how };
}

export function GuessGame({ start, chat, onLit, onClose }: {
  /** What was opened: the card of a message, or the code of the address. */
  start?: { code: Code | null; who: Who | null; text?: string };
  chat?: InChat;
  /** Five out of five: whoever draws the ground turns it on too. */
  onLit?: (lit: boolean) => void;
  onClose?: () => void;
}) {
  const t = useT();
  const data = useGuessData();
  const [view, setView] = useState<View>(() => (start ? open(start.code, start.who, start.text) : home()));
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState('');
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const step = view.v === 'guess' || view.v === 'pick' ? `${view.v}${view.v === 'guess' ? view.guess.length + (view.shown ? 0.5 : 0) : view.picks.length}` : view.v;

  // Whoever reads with a screen reader hears each new question; the first one is left where the page starts.
  useEffect(() => { if (first.current) { first.current = false; return; } if (!step.endsWith('.5')) heading.current?.focus({ preventScroll: true }); setCopied(''); }, [step]);
  useEffect(() => { setPicture(null); }, [view.v]);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  const lit = view.v === 'done' ? count(hitsOf(view.guess, view.of.picks)) === 5 : view.v === 'about' ? count(view.hits) === 5 : false;
  useEffect(() => { onLit?.(lit); }, [lit, onLit]);

  // The piece that was right stays on the screen for a moment, and the next question comes by itself.
  const settle = useCallback(() => setView((x) => {
    if (x.v !== 'guess' || !x.shown) return x;
    if (x.guess.length < 5) return { ...x, shown: false };
    return { v: 'done', of: x.of, who: x.who, guess: x.guess, how: x.how };
  }), []);
  const shown = view.v === 'guess' && !!view.shown;
  useEffect(() => { if (!shown) return; const id = setTimeout(settle, 1050); return () => clearTimeout(id); }, [shown, settle, step]);

  const day = today();
  const back = () => setView(home());
  const who = (w: Who) => w.name || t('somebody');
  const mineOn = (d: number) => data.days[d];
  /** For outside: with the name that its owner chose to write. */
  const myLink = (d: number) => { const m = mineOn(d); return m ? linkOf(writeCode({ day: d, id: m.id, name: data.name, picks: m.picks })) : GUESS_URL; };
  /** For a chat: without a name, because the chat already says who sends it. */
  const myMessage = (d: number) => { const m = mineOn(d); return m ? linkOf(writeCode({ day: d, id: m.id, picks: m.picks })) : ''; };
  const answer = (d: Done, name: string) => {
    const m = mineOn(d.of.day);
    return linkOf(writeCode({ day: d.of.day, id: m?.id ?? 1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 65_535), to: d.of.id, name, picks: m?.picks, guess: d.guess }));
  };

  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setView({ v: 'paste', text }); } };
  const send = async (text: string) => {
    if (busy || !text) return;
    if (!chat?.send) { chat?.choose?.(text); return; }
    setBusy(true);
    try { if (await chat.send(text)) onClose?.(); } finally { setBusy(false); }
  };

  const pick = (n: number) => {
    if (view.v !== 'pick') return;
    const picks = [...view.picks, n];
    if (picks.length < 5) { setView({ ...view, picks }); return; }
    pickFive(view.day, picks);
    setView(view.then ?? { v: 'ready', day: view.day });
  };
  const say = (n: number) => {
    if (view.v !== 'guess' || view.shown) return;
    const guess = [...view.guess, n];
    if (guess.length === 5) {
      if (view.how === 'here') guessedHere(view.of.day, guess, view.who);
      else if (view.how !== 'example') guessed(view.of, guess, view.who);
    }
    setView({ ...view, guess, shown: true });
  };
  // The four pieces answer to 1, 2, 3 and 4 too.
  const press = useRef<(n: number) => void>(() => {});
  press.current = view.v === 'pick' ? pick : say;
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (/^[1-4]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) press.current(Number(e.key) - 1); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const nameField = (
    <label className={s.field}>{t('Your name')}
      <input id="guess-name" maxLength={NAME_BYTES} autoComplete="nickname" placeholder={t('What your friends call you')} defaultValue={data.name} onChange={(e) => saveName(e.target.value)} />
    </label>
  );
  const outside = (text: string, lead: boolean, more?: React.ReactNode) => (
    <>
      <a className={`${s.btn} ${lead ? s.go : ''}`} href={xUrl(text)} target="_blank" rel="noopener noreferrer">{t('Post on X')}</a>
      <div className={s.two}><a className={s.btn} href={whatsAppUrl(text)} target="_blank" rel="noopener noreferrer">WhatsApp</a>{more}</div>
    </>
  );
  const chance = (hits: readonly boolean[]) => {
    const n = count(hits), x = oneIn(n);
    return <p className={s.sub}>{x === null ? t('Chance can do that too. There is another go tomorrow.') : n === 5 ? t('Getting all 5 by chance happens 1 time in {x}.', { x: x.toLocaleString() }) : t('Getting {n} or more by chance happens 1 time in {x}.', { n, x })}</p>;
  };
  const showPicture = async (hits: readonly boolean[], line: string) => {
    const blob = await resultPicture({ hits, score: t('{n} of 5', { n: count(hits) }), line, foot: `${t('Guess me')} · ledgerchat.org/guess` });
    if (blob) setPicture({ url: URL.createObjectURL(blob), file: new File([blob], 'guess-me.png', { type: 'image/png' }) });
  };
  const pictureOut = async (text: string) => {
    if (!picture) return;
    const files = [picture.file];
    try { if (navigator.canShare?.({ files })) { await navigator.share({ files, text }); return; } } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = picture.url; a.download = picture.file.name; a.click();
  };

  let body: React.ReactNode;
  if (view.v === 'pick') {
    const round = roundsOf(view.day)[view.picks.length];
    body = (
      <>
        <Steps at={view.picks.length} />
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t(round.question.text)}</h2>
        <p className={s.sub}>{t('Pick without thinking. Then somebody tries to guess it.')}</p>
        <div className={s.pieces} data-testid="guess-pick">{round.pictures.map((p, i) => <button key={`${view.picks.length}${i}`} type="button" onClick={() => pick(i)}>{p}</button>)}</div>
        <div className={s.ends}>
          {view.picks.length ? <button type="button" className={s.quiet} onClick={() => setView({ ...view, picks: view.picks.slice(0, -1) })}>{t('Back')}</button> : (
            <>
              {chat ? <span /> : <button type="button" className={s.quiet} onClick={() => setView({ v: 'paste', text: '' })}>{t('I have a link')}</button>}
              <button type="button" className={s.quiet} onClick={() => setView(challenge(EXAMPLE(view.day), named(t('Ana (example)')), 'example'))}>{t('Try an example')}</button>
            </>
          )}
        </div>
      </>
    );
  } else if (view.v === 'ready') {
    const m = mineOn(view.day), now = new Date(), left = 1440 - now.getHours() * 60 - now.getMinutes();
    const toChat = chat ? <button type="button" className={`${s.btn} ${s.go}`} disabled={busy} onClick={() => void send(myMessage(view.day))} data-testid="guess-send">{chat.to ? t('Send to {name}', { name: chat.to }) : t('Send it in a chat')}</button> : null;
    body = (
      <>
        {view.own ? <p className={s.note} role="status">{t('These are your own five. Send them to somebody else.')}</p> : null}
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t('Who can guess you?')}</h2>
        {m ? <Covered day={view.day} picks={m.picks} /> : null}
        <p className={s.sub}>{t('Your five picks. Nobody sees them until they have tried.')}</p>
        <div className={s.col}>
          {toChat}
          {nameField}
          {outside(offerText(t, myLink(view.day)), !chat, <button type="button" className={s.btn} onClick={() => void copy('link', myLink(view.day))}>{copied === 'link' ? t('Copied') : t('Copy link')}</button>)}
          <div className={s.two}>
            <button type="button" className={s.btn} onClick={() => setView({ v: 'qr', day: view.day })}>{t('QR code')}</button>
            <button type="button" className={s.btn} onClick={() => setView({ v: 'hand', day: view.day })}>{t('Pass this phone')}</button>
          </div>
          {chat ? null : <button type="button" className={s.quiet} onClick={() => setView({ v: 'paste', text: '' })}>{t('I have a link')}</button>}
          {view.day === day ? <p className={s.sub} style={{ textAlign: 'center' }}>{t('Five new ones in {h} h {m} min.', { h: Math.floor(left / 60), m: left % 60 })}</p> : null}
          {chat?.home ? <button type="button" className={s.quiet} onClick={() => hideFromList(!data.hidden)}>{data.hidden ? t('Show it above my chats') : t('Take it off the list of chats')}</button> : null}
        </div>
      </>
    );
  } else if (view.v === 'qr') {
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t('Let them scan it with their camera')}</h2>
        <div className={s.qr}><QRCode value={myLink(view.day)} size={300} level="L" bgColor="#fff9f2" fgColor="#141900" title={t('QR code')} /></div>
        <div className={s.col}><p className={s.sub}>{t('Between two phones that have already opened the page, it works with no internet.')}</p>
          <button type="button" className={s.btn} onClick={() => setView({ v: 'ready', day: view.day })}>{t('Back')}</button></div>
      </>
    );
  } else if (view.v === 'hand') {
    const m = mineOn(view.day);
    const go = () => { if (m) setView({ v: 'guess', of: { day: view.day, id: m.id, to: 0, name: data.name, picks: m.picks, guess: null }, who: named(cleanName(other)), guess: [], how: 'here' }); };
    body = (
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t('Hand the phone to somebody else')}</h2>
        <p className={s.sub}>{t('Your picks are covered. They choose what they think you chose.')}</p>
        <div className={s.col}>
          <label className={s.field}>{t('Their name')}<input id="guess-other" maxLength={NAME_BYTES} autoComplete="off" value={other} onChange={(e) => setOther(e.target.value)} /></label>
          <button type="submit" className={`${s.btn} ${s.go}`}>{t('Start')}</button>
          <button type="button" className={s.quiet} onClick={() => setView({ v: 'ready', day: view.day })}>{t('Back')}</button>
        </div>
      </form>
    );
  } else if (view.v === 'paste') {
    body = (
      <form onSubmit={(e) => { e.preventDefault(); setView(open(readPasted(view.text), null, view.text)); }}>
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t('I have a link')}</h2>
        {view.wrong ? <p className={s.note} role="alert" style={{ marginTop: 12 }}>{view.wrong === 'broken' ? t('That link is not from Guess me, or a piece of it is missing.') : t('That result was for somebody else.')}</p> : null}
        <div className={s.col}>
          <label className={s.field}>{t('Paste the link they sent you')}<input id="guess-link" autoComplete="off" autoCapitalize="off" spellCheck={false} value={view.text} onChange={(e) => setView({ v: 'paste', text: e.target.value })} /></label>
          <button type="submit" className={`${s.btn} ${s.go}`}>{t('Open')}</button>
          <button type="button" className={s.quiet} onClick={back}>{t('Back')}</button>
        </div>
      </form>
    );
  } else if (view.v === 'guess') {
    const i = view.guess.length - (view.shown ? 1 : 0), round = roundsOf(view.of.day)[i], said = view.guess[i], right = view.of.picks[i];
    body = (
      <>
        <Steps hits={hitsOf(view.guess, view.of.picks.slice(0, view.guess.length))} at={i} />
        <h2 ref={heading} tabIndex={-1} className={s.title}>{t(round.question.text)}</h2>
        <p className={s.sub}>{t('What did {name} pick?', { name: view.how === 'here' ? data.name || t('the owner of this phone') : who(view.who) })}</p>
        <div className={s.pieces} data-testid="guess-board">
          {round.pictures.map((p, n) => (view.shown
            ? <button key={n} type="button" disabled className={n === right ? s.right : n === said ? s.mine : undefined}>{p}{n === right ? <small>{n === said ? t('Correct') : t('Their pick')}</small> : n === said ? <small>{t('You')}</small> : null}</button>
            : <button key={n} type="button" onClick={() => say(n)}>{p}</button>))}
        </div>
        <p className="sr-only" role="status">{view.shown ? (said === right ? t('Correct') : t('Not this one')) : ''}</p>
        <div className={s.ends} />
      </>
    );
  } else if (view.v === 'done') {
    const { of, how } = view, hits = hitsOf(view.guess, of.picks), n = count(hits), here = how === 'here', m = mineOn(of.day);
    const line = here ? (n > 2 ? t('{name} knows how you think', { name: who(view.who) }) : t('{name} could not guess you', { name: who(view.who) }))
      : n > 2 ? t('You know how {name} thinks', { name: who(view.who) }) : t('{name} is hard to guess', { name: who(view.who) });
    const mayPick = !here && of.day === day && !m;
    const replies = !here && how !== 'example' && !view.before;
    // From a chat, neither the name of the other person nor their five go out: only how it went, and my own link.
    const text = resultText(t, { hits, name: how === 'chat' ? t('a friend') : who(view.who), mine: here, link: how === 'link' ? linkOf(writeCode({ day: of.day, id: of.id, name: of.name, picks: of.picks })) : myLink(of.day) });
    body = (
      <>
        {view.before ? <p className={s.note} style={{ marginBottom: 12 }}>{t('You had already tried this one. The first time counts.')}</p> : null}
        <h2 ref={heading} tabIndex={-1} className={s.score}>{t('{n} of 5', { n })}</h2>
        <p className={s.said}>{line}</p>
        <Bands hits={hits} day={of.day} picks={of.picks} guess={view.guess} />
        {chance(hits)}
        <div className={s.col}>
          {mayPick ? <button type="button" className={`${s.btn} ${s.go}`} onClick={() => setView({ v: 'pick', day, picks: [], then: how === 'example' ? undefined : view })}>{t('Now pick yours')}</button> : null}
          {replies && chat && how === 'chat' ? <button type="button" disabled={busy} className={`${s.btn} ${mayPick ? '' : s.go}`} onClick={() => void send(answer(view, ''))} data-testid="guess-answer">{m ? t('Send your result and your five') : t('Send your result')}</button> : null}
          {replies && how === 'link' && m ? <>{nameField}<button type="button" className={`${s.btn} ${s.go}`} onClick={() => void copy('answer', `${t('I guessed {n} of your 5.', { n })}\n${answer(view, data.name)}`)}>{copied === 'answer' ? t('Copied') : t('Copy your answer for {name}', { name: who(view.who) })}</button><p className={s.sub} style={{ textAlign: 'center' }}>{t('It carries your result, and your five for them to guess.')}</p></> : null}
          {outside(text, !mayPick && !(replies && (m || (chat && how === 'chat'))), <button type="button" className={s.btn} onClick={() => void showPicture(hits, line)}>{t('See the picture')}</button>)}
          {picture ? <><img className={s.picture} src={picture.url} alt={`${line} ${t('{n} of 5', { n })}`} /><button type="button" className={s.btn} onClick={() => void pictureOut(text)}>{t('Share or save the picture')}</button></> : null}
          <button type="button" className={s.quiet} onClick={back}>{t('Back')}</button>
        </div>
      </>
    );
  } else {
    const n = count(view.hits), name = who(view.who), untried = isOffer(view.from) && !triedBefore(data, view.from);
    body = (
      <>
        <h2 ref={heading} tabIndex={-1} className={s.score}>{t('{n} of 5', { n })}</h2>
        <p className={s.said}>{n > 2 ? t('{name} knows how you think', { name }) : t('{name} could not guess you', { name })}</p>
        <Bands hits={view.hits} day={view.from.day} picks={view.picks} guess={view.from.guess ?? undefined} />
        {chance(view.hits)}
        <div className={s.col}>
          {untried ? <button type="button" className={`${s.btn} ${s.go}`} onClick={() => { if (isOffer(view.from)) setView(challenge(view.from, view.who, chat ? 'chat' : 'link')); }}>{t('Now guess the five of {name}', { name })}</button> : null}
          {outside(resultText(t, { hits: view.hits, name: chat ? t('A friend') : name, mine: true, link: myLink(view.from.day) }), !untried, <button type="button" className={s.btn} onClick={back}>{t('Back')}</button>)}
        </div>
      </>
    );
  }
  return <div data-tone="fixed" className={`${s.stage} ${lit ? s.lit : ''}`} data-testid="guess" data-view={view.v}>{body}</div>;
}

/** Somebody who does not exist, to see the whole game without waiting for anybody. Their picks change each day. */
const EXAMPLE = (day: number): Offer => ({ day, id: 1, to: 0, name: '', picks: [0, 1, 2, 3, 4].map((i) => (Math.imul(day + 3, 2_654_435_761) >>> (i * 5 + 3)) & 3), guess: null });
