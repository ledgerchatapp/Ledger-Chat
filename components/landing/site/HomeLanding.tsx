/**
 * The landing of ledgerchat.org (28 December 2026). A conversation has two sides, and the page shows both: one switch, always at
 * hand, turns every screen on it from what the people talking see to what everyone else does. Under each chapter, always in
 * sight, what is seen from outside. Then the page turns to ink and says it of everybody, ourselves included.
 *
 * It runs on the server. The switch is two radio buttons and CSS (:has), so it works before any script and without one. In the
 * browser run the fold of the iPhone Duo (DuoFold) and the scroll (ScrollMotion), and nothing else.
 *
 * Copy: lib/landing/home.ts. What the app does: lib/landing/capabilities.ts. Status words: lib/landing/claims.ts.
 */
import React from 'react';
import * as HRaw from '@/lib/landing/home';
import { CAPABILITIES, EVERYTHING as ERaw, GROUPS, labelFor } from '@/lib/landing/capabilities';
import { getHref } from '@/lib/seo/url-language';
import { CLOSING, DEVICES, DUO, FAQ, HERO_THREAD } from '@/lib/landing/chapters';
import { LABELS, labelOf } from '@/lib/landing/claims';
import { BRAND_FILES } from '@/lib/landing/content';
import { SERVER_CANNOT_READ, SERVER_CAN_READ } from '@/lib/privacy/server-sees';
import { translateDeep } from '@/lib/i18n/deep';
import { getT } from '@/lib/i18n/server';
import { wireConfig } from '@/lib/wire/config';
import { AztecWordmark } from '@/components/brand/AztecWordmark';
import { AmbientField } from './AmbientField';
import { Bn254Banner } from './Bn254Banner';
import { Arrow, SiteFooter, SiteHeader } from './Chrome';
import { DuoFold } from './DuoFold';
import { HeroConversation } from './HeroConversation';
import { DirectPhones, GroupPhones, HandPhone, TalkPhone } from './Phones';
import { ScrollMotion } from './ScrollMotion';
import { StatusLabel } from './StatusLabel';
import s from './site.module.css';
import h from './home.module.css';

/** Questions shown here; the rest are on /how-it-works. */
const QUESTIONS = 5;
const words = new Set<string>(LABELS);

const Eye = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8S4 3.7 8 3.7 14.5 8 14.5 8 12 12.3 8 12.3 1.5 8 1.5 8z" fill="none" stroke="currentColor" strokeWidth="1.3" /><circle cx="8" cy="8" r="1.9" fill="currentColor" /></svg>
);

/** What is seen from outside: there on both sides of the page, and it comes forward on the other one. */
function Seen({ mark, children }: { mark: string; children: React.ReactNode }) {
  return <p className={h.seen}><span><Eye />{mark}</span>{children}</p>;
}

export async function HomeLanding() {
  const t = await getT(); const to = await getHref();
  // The words of the claims register stay in English: StatusLabel takes its colour from them and translates them itself.
  const tx = (x: string) => (words.has(x) ? x : t(x));
  const H = translateDeep({ ...HRaw }, tx) as typeof HRaw;
  const K = translateDeep({ CLOSING, DEVICES, DUO, FAQ, HERO_THREAD }, tx) as { CLOSING: typeof CLOSING; DEVICES: typeof DEVICES; DUO: typeof DUO; FAQ: typeof FAQ; HERO_THREAD: typeof HERO_THREAD };
  const EVERYTHING = translateDeep({ ...ERaw }, tx) as typeof ERaw;
  const { TWO_SIDES, SCREENS: w } = H;
  const mark = TWO_SIDES.mark;
  const rows = [
    ...H.SEES.rows.slice(0, 1),
    { who: H.SEES.server, can: SERVER_CAN_READ.map((r) => t(r.label)), cannot: SERVER_CANNOT_READ.map((r) => t(r.label)), evidence: 'lib/privacy/server-sees.ts' },
    ...H.SEES.rows.slice(1),
  ];

  return (
    <div className={`${s.site} ${h.home}`} data-site="public">
      <AmbientField />
      <ScrollMotion />
      <SiteHeader />
      {/* Off unless the operator sets NEXT_PUBLIC_BN254_BANNER=on (lib/security/bn254-banner.ts). */}
      <Bn254Banner t={t} />

      <main id="main-content">
        <div className={h.sides}>
          {/* Hero */}
          <section className={h.hero} aria-labelledby="hero-title">
            <div className={`${s.wrap} ${h.heroGrid}`}>
              <div data-hero-words="">
                <h1 className={s.h1} id="hero-title">{H.HOME_HERO.title}</h1>
                <p className={s.lede}>{H.HOME_HERO.line}</p>
                <div className={s.actions}>
                  <a className={`${s.btn} ${s.btnPrimary}`} href={H.HOME_HERO.primary.href}>{H.HOME_HERO.primary.label}<Arrow /></a>
                  <a className={s.textLink} href={H.HOME_HERO.secondary.href}>{H.HOME_HERO.secondary.label}<Arrow /></a>
                </div>
                <ul className={h.points}>{H.HOME_HERO.points.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div className={h.heroPhone}><HeroConversation thread={K.HERO_THREAD} /></div>
            </div>
          </section>

          {/* One conversation: the phone stays and the conversation goes on (ScrollMotion sets data-at) */}
          <section id="features" className={h.talk} aria-labelledby="talk-title" data-talk="">
            <div className={s.wrap}>
              <h2 className={`${s.h2} ${h.lead}`} id="talk-title" data-reveal="">{H.TALK.title}</h2>
              <div className={h.talkGrid}>
                <div className={h.talkPhone}><TalkPhone w={w} sides={TWO_SIDES} label={t('A phone with a Ledger Chat conversation: messages, a file, a call and the time after which messages disappear')} /></div>
                <ol className={h.steps}>
                  {H.TALK.steps.map((x) => (
                    <li key={x.id} id={x.id === 'send' ? 'files' : x.id} data-step="">
                      <div className={h.stepCard}>
                        <h3>{x.title}</h3>
                        <p>{x.body}</p>
                        <Seen mark={mark}>{x.outside}</Seen>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          {/* iPhone Duo: the fold follows the scroll (lib/landing/chapters.ts DUO) */}
          <DuoFold copy={K.DUO} />

          {/* Everyone in the call */}
          <section id="group-calls" className={h.group} aria-labelledby="group-title">
            <div className={`${s.wrap} ${h.centred}`} data-reveal="">
              <h2 className={s.h2} id="group-title">{H.GROUP.title}</h2>
              <p className={s.body}>{H.GROUP.body}</p>
            </div>
            <GroupPhones w={w} sides={TWO_SIDES} label={t('Three phones in the same group call: one shows everyone, one the screen that Jonas shares and one the person speaking')} />
            <div className={`${s.wrap} ${h.under}`}>
              <Seen mark={mark}>{H.GROUP.outside}</Seen>
              <p className={h.note}>{H.GROUP.note}</p>
            </div>
          </section>

          {/* No internet: off until its test with two phones (lib/landing/home.ts DIRECT_CHAPTER) */}
          {H.DIRECT_CHAPTER ? (
            <section id="direct" className={h.split} aria-labelledby="direct-title">
              <div className={`${s.wrap} ${h.splitGrid}`} data-reveal="">
                <div className={h.splitText}>
                  <h2 className={s.h2} id="direct-title">{H.DIRECT.title}</h2>
                  <p className={s.body}>{H.DIRECT.body}</p>
                  <Seen mark={mark}>{H.DIRECT.outside}</Seen>
                  <p className={h.note}>{H.DIRECT.note}</p>
                  <a className={s.textLink} href={H.DIRECT.cta.href}>{H.DIRECT.cta.label}<Arrow /></a>
                </div>
                <DirectPhones w={w} sides={TWO_SIDES} label={t('Two phones next to each other with a message that went from one to the other')} />
              </div>
            </section>
          ) : null}

          {/* In a hand: the payment, and the account */}
          {([['payments', H.PAY, 'pay'], ['identity', H.YOU, 'you']] as const).map(([id, c, of]) => (
            <section key={id} id={id} className={h.split} aria-labelledby={`${id}-title`}>
              <div className={`${s.wrap} ${h.splitGrid}`} data-turned={of === 'you' ? '' : undefined}>
                <div className={h.splitText} data-reveal="">
                  {labelOf(c.claim) !== 'Live' ? <div className={h.label}><StatusLabel label={labelOf(c.claim)} /></div> : null}
                  <h2 className={s.h2} id={`${id}-title`}>{c.title}</h2>
                  <p className={s.body}>{c.body}</p>
                  <Seen mark={mark}>{c.outside}</Seen>
                  {'note' in c ? <p className={h.note}>{c.note}</p> : null}
                  <a className={s.textLink} href={c.cta.href}>{c.cta.label}<Arrow /></a>
                </div>
                <div className={h.hand} data-reveal=""><div data-parallax=""><HandPhone of={of} w={w} sides={TWO_SIDES} /></div></div>
              </div>
            </section>
          ))}

          {/* The one switch of the page. It stays at the foot of the screen for as long as there are screens to turn. */}
          <fieldset className={h.switch} data-switch="">
            <legend className={s.srOnly}>{TWO_SIDES.legend}</legend>
            <label><input type="radio" name="side" value="inside" defaultChecked autoComplete="off" /><span>{TWO_SIDES.inside}</span></label>
            <label><input type="radio" name="side" value="outside" autoComplete="off" /><span>{TWO_SIDES.outside}</span></label>
          </fieldset>
        </div>

        {/* For work */}
        <section id="work" className={h.work} aria-labelledby="work-title">
          <div className={s.wrap} data-reveal="">
            <div className={h.workHead}>
              <h2 className={s.h2} id="work-title">{H.WORK.title}</h2>
              <p className={s.body}>{H.WORK.body}</p>
            </div>
            <ul className={h.cases}>{H.WORK.cases.map((c) => <li key={c.who}><h3>{c.who}</h3><p>{c.what}</p></li>)}</ul>
            <div className={h.workFoot}>
              <p className={h.note}>{H.WORK.limit}</p>
              <div>{H.WORK.links.map((l) => <a key={l.href} className={s.textLink} href={l.href}>{l.label}<Arrow /></a>)}</div>
            </div>
          </div>
        </section>

        {/* What everyone else sees: the page turns to ink */}
        <section id="visibility" data-tone="fixed" className={h.ink} aria-labelledby="visibility-title">
          <div className={s.wrap}>
            <div className={h.inkHead}>
              <h2 className={s.h2} id="visibility-title">{H.SEES.title}</h2>
              <p className={s.body}>{H.SEES.body}</p>
            </div>
            <div className={h.table} role="table" aria-labelledby="visibility-title">
              <div role="row" className={h.tableHead}>{[H.SEES.head.who, H.SEES.head.can, H.SEES.head.cannot].map((x) => <span key={x} role="columnheader">{x}</span>)}</div>
              {rows.map((r) => (
                <div key={r.who} role="row">
                  <div role="rowheader"><h3>{r.who}</h3></div>
                  <div role="cell"><ul data-k={H.SEES.head.can}>{r.can.map((x) => <li key={x}>{x}</li>)}</ul></div>
                  <div role="cell"><ul data-k={H.SEES.head.cannot} data-not="">{r.cannot.map((x) => <li key={x}>{x}</li>)}</ul></div>
                </div>
              ))}
            </div>
            <a className={`${s.textLink} ${h.onInk}`} href={H.SEES.more.href}>{H.SEES.more.label}<Arrow /></a>
          </div>
        </section>

        {/* Do not take our word for it */}
        <section id="check" className={h.check} aria-labelledby="check-title">
          <div className={s.wrap}>
            <h2 className={s.h2} id="check-title">{H.CHECK.title}</h2>
            <p className={h.review}>{H.CHECK.review}</p>
            <ul className={h.doors}>
              {H.CHECK.cards.map((c) => (
                <li key={c.href}>
                  <a href={c.href} {...(c.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    <h3>{c.title}</h3><p>{c.text}</p><span>{c.cta}<Arrow /></span>
                  </a>
                </li>
              ))}
            </ul>
            {/* Third-party names stay text; only the marks cleared in public/brand/README.md are shown, at the size of the text.
                Aztec's wordmark has a smallest width of its own, 60 px (lib/brand/aztec.ts). */}
            <div className={h.nets}>
              <p>{H.CHECK.networks}</p>
              <ul>
                {!wireConfig() && <li>XMTP</li>}
                <li><AztecWordmark width={84} /></li>
                <li>Noir</li>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <li>{BRAND_FILES.ethereum ? <img src={BRAND_FILES.ethereum} alt="" width={16} height={16} loading="lazy" /> : null}Ethereum</li>
                <li><a href="https://zkpassport.id" target="_blank" rel="noopener noreferrer">ZKPassport</a></li>
              </ul>
            </div>
          </div>
        </section>

        {/* Everything: the map (lib/landing/capabilities.ts) */}
        <section id="everything" className={h.all} aria-labelledby="everything-title">
          <div className={s.wrap}>
            <h2 className={s.h2} id="everything-title">{EVERYTHING.title}</h2>
            <p className={s.body}>{EVERYTHING.body}</p>
            <dl className={h.index}>
              {GROUPS.map((g) => (
                <div key={g.id}>
                  <dt>{t(g.name)}</dt>
                  <dd>
                    {CAPABILITIES.filter((c) => c.group === g.id).map((c) => {
                      const label = labelFor(c);
                      return <React.Fragment key={c.id}><span>{t(c.name)}{label === 'Live' ? null : <small>{t(label)}</small>}</span>{' '}</React.Fragment>;
                    })}
                  </dd>
                </div>
              ))}
            </dl>
            <a className={`${s.btn} ${s.btnPrimary} ${h.btnWide}`} href={to('/everything')}>{EVERYTHING.cta}<Arrow /></a>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" className={h.plain} aria-labelledby="questions-title">
          <div className={s.wrap}>
            <h2 className={`${s.h2} ${h.lead}`} id="questions-title">{t('Questions')}</h2>
            <div className={s.faq}>
              {K.FAQ.slice(0, QUESTIONS).map((f) => <details key={f.q} className={s.faqItem}><summary>{f.q}</summary><p>{f.a}</p></details>)}
            </div>
            <p className={h.more}><a className={s.textLink} href={to('/how-it-works#questions')}>{t('All questions')}<Arrow /></a></p>
            <p className={h.more}><a className={s.textLink} href={to('/compare')}>{t('Compare it with WhatsApp, Telegram, Signal and Discord')}<Arrow /></a></p>
          </div>
        </section>

        {/* Every screen */}
        <section id="start" className={h.start} aria-labelledby="start-title">
          <div className={s.wrap}>
            <div data-tone="fixed" className={`${s.closing} brand-cipher-ink`}>
              <h2 className={s.h2} id="start-title">{K.CLOSING.title}</h2>
              <p className={s.body}>{K.CLOSING.body}</p>
              <a className={s.btn} href="/chat">{t('Open Ledger Chat')}<Arrow /></a>
              <div className={s.devices}>{K.DEVICES.map((d) => <div key={d.name} className={s.device}><b>{d.name}</b><span>{d.how}</span></div>)}</div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
