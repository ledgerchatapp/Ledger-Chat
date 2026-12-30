/**
 * /how-it-works: everything behind the conversation, in plain words and then in detail. It was the landing itself until
 * 11 December 2026, and shared a file with it until the 28th (components/landing/site/HomeLanding.tsx), when the story of the
 * sign-up with ZKPassport came here too: it was the densest part of the landing, and the first question of nobody.
 *
 * Copy: lib/landing/chapters.ts. Status words: lib/landing/claims.ts. Library versions are read from the repository
 * (lib/landing/facts.ts). Nothing here is typed by hand.
 */
import React from 'react';
import * as KRaw from '@/lib/landing/chapters';
import { translateDeep } from '@/lib/i18n/deep';

import { versions } from '@/lib/landing/facts';
import { LABELS, labelOf } from '@/lib/landing/claims';
import { Arrow, SiteFooter, SiteHeader } from './Chrome';
import { StatusLabel } from './StatusLabel';
import { ProofSequence } from './ProofSequence';
import { ZkAnalogy } from './ZkAnalogy';
import { Architecture } from './Architecture';
import { GlyphIcon } from './Glyphs';
import { AmbientField } from './AmbientField';
import { ScrollMotion } from './ScrollMotion';
import { IdentityShowcase } from './IdentityShowcase';
import { GoldSeal } from '@/components/personhood/IdentityCard';
import { Bn254Banner } from './Bn254Banner';
import s from './site.module.css';
import g from './pages.module.css';
import d from './deep.module.css';
import m from './immersive.module.css';
import { getT } from '@/lib/i18n/server';

const words = new Set<string>(LABELS);

const Info = () => (
  <svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M8 7v4M8 5h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
);

function Head({ id, title, body, center, eyebrow }: { id: string; title: string; body?: string; center?: boolean; eyebrow?: string }) {
  return (
    <header className={`${g.head} ${center ? g.center : ''}`}>
      {eyebrow ? <p className={s.eyebrow}>{eyebrow}</p> : null}
      <h2 className={s.h2} id={`${id}-title`}>{title}</h2>
      {body ? <p className={s.body}>{body}</p> : null}
    </header>
  );
}

function Section({ id, tone, children }: { id: string; tone?: 'wash'; children: React.ReactNode }) {
  // Sections ease in as they reach the screen (ScrollMotion); the sign-up section moves by itself (IdentityShowcase).
  const reveal = id !== 'sign-up';
  const cls = `${g.section} ${tone === 'wash' ? g.sectionWash : ''}`;
  return (
    <section id={id} className={cls} aria-labelledby={`${id}-title`}>
      <div className={s.wrap} {...(reveal ? { 'data-reveal': '' } : {})}>{children}</div>
    </section>
  );
}

export async function SiteLanding() {
  const __t = await getT();
  // Every text of the page in the reader's language, including what is printed without t() and
  // what the client islands receive as props (lib/i18n/deep.ts).
  // The claim words stay English here: StatusLabel picks its colour from them and translates
  // them itself.
  const tx = (x: string) => (words.has(x) ? x : __t(x));
  const K = translateDeep({ ...KRaw }, tx) as typeof KRaw;
  const v = versions();
  const stack = translateDeep(KRaw.stackRows(v), tx);

  return (
    <div className={s.site} data-site="public">
      <AmbientField />
      <ScrollMotion />
      <SiteHeader />
      {/* Off unless the operator sets NEXT_PUBLIC_BN254_BANNER=on (lib/security/bn254-banner.ts). */}
      <Bn254Banner t={__t} />

      <main id="main-content">
        <section className={d.hero} aria-labelledby="hero-title">
          <div className={s.wrap}>
            <h1 className={s.h1} id="hero-title">{__t("How Ledger Chat works")}</h1>
            <p className={s.lede}>{__t("Everything behind the conversation: what is encrypted, what is proved on your device, what our server can see, and how to check it yourself.")}</p>
          </div>
        </section>

        {/* Why */}
        <Section id="why" tone="wash">
          <Head id="why" title={__t(K.WHY.title)} body={__t(K.WHY.body)} center />
          <ul className={d.why} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {K.WHY.items.map((w) => (
              <li key={w.title} className={d.whyCard}>
                <span className={d.whyIcon}><GlyphIcon name={w.glyph} /></span>
                <h3>{__t(w.title)}</h3>
                <p>{__t(w.text)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* How it protects you, and a private payment step by step */}
        <Section id="how">
          <Head id="how" eyebrow={__t("How it works")} title={__t(K.HOW.title)} body={__t(K.HOW.body)} center />
          <ul className={d.pillars} style={{ listStyle: 'none', padding: 0 }}>
            {K.HOW.pillars.map((p, i) => (
              <li key={p.title} className={d.pillar}>
                <GlyphIcon name={(['device', 'network', 'people'] as const)[i]} size={30} />
                <h3>{__t(p.title)}</h3>
                <p>{__t(p.text)}</p>
              </li>
            ))}
          </ul>
          <div className={d.subHead} id="payment">
            <div>
              <h3 className={d.h3}>{__t(K.PAYMENT.title)}</h3>
              <p>{__t(K.PAYMENT.body)}</p>
            </div>
          </div>
          <ProofSequence steps={K.PAYMENT.steps} label={<StatusLabel label={K.PAYMENT.label} />} />
          <p className={d.honest}><Info />{K.PAYMENT.honest}</p>
        </Section>

        {/* Sign up with ZKPassport: one person, one account (lib/landing/chapters.ts IDENTITY) */}
        <Section id="sign-up">
          <div className={d.idHead}>
            <p className={s.eyebrow}>{K.IDENTITY.eyebrow}</p>
            <StatusLabel label={labelOf(K.IDENTITY.claim)} />
          </div>
          <h2 className={s.h2} id="sign-up-title">{K.IDENTITY.title}</h2>
          <p className={s.lede}>{K.IDENTITY.body}</p>
          <IdentityShowcase
            story={K.IDENTITY.story}
            ctas={<>
              <a className={`${s.btn} ${s.btnPrimary}`} href={K.IDENTITY.cta.href}>{K.IDENTITY.cta.label}<Arrow /></a>
              <a className={`${s.textLink} ${m.zk}`} href={K.IDENTITY.app.href} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/zkpassport-logo.png" srcSet="/brand/zkpassport-logo-192.webp 192w, /brand/zkpassport-logo.png 868w" sizes="18px" alt="" width={18} height={18} />{K.IDENTITY.app.label}<Arrow />
              </a>
            </>}
          />
          <div className={m.levels} data-reveal="">
            {K.IDENTITY.levels.map((l, i) => (
              <div key={l.n} className={m.lv} data-gold={i === 1 ? 'true' : undefined}>
                <small>{l.n}</small>
                <h3>{l.title}{i === 1 ? <GoldSeal size={22} /> : null}</h3>
                <p>{l.text}</p>
              </div>
            ))}
          </div>
          <div className={m.sees} data-reveal="">
            <h3>{K.IDENTITY.sees.title}</h3>
            <div className={m.seesGrid}>
              {K.IDENTITY.sees.cols.map((c, i) => (
                <div key={c.k} className={m.col} data-k={(['receives', 'keeps', 'never'] as const)[i]}>
                  <b>{c.k}</b>
                  <ul>{c.items.map((it) => <li key={it}>{it}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
          <div className={m.built} data-reveal="">
            <b>{K.IDENTITY.stack.label}</b>
            {K.IDENTITY.stack.items.map((it) => <span key={it}>{it}</span>)}
          </div>
          <p className={d.honest}><Info />{K.IDENTITY.limit}</p>
        </Section>

        {/* Zero-knowledge, in plain words */}
        <Section id="zero-knowledge" tone="wash">
          <div className={d.zkGrid}>
            <Head id="zero-knowledge" eyebrow={__t("Zero-knowledge, in plain words")} title={__t(K.ZK.title)} body={__t(K.ZK.body)} />
            <ZkAnalogy steps={K.ZK.analogy} />
          </div>
          <ol className={d.timeline} aria-label={__t("Zero-knowledge proofs, from 1985 to today")}>
            {K.ZK.timeline.map((t) => (
              <li key={t.year} className={d.tlItem}>
                <span className={d.tlYear}>{t.year}</span>
                <span className={d.tlText}>{__t(t.text)}</span>
              </li>
            ))}
          </ol>
          <div className={d.bridge}>
            <p>{K.ZK.bridge}</p>
            <a className={s.textLink} href={K.ZK.more.href}>{__t(K.ZK.more.label)}<Arrow /></a>
          </div>
        </Section>

        {/* What our server can see */}
        <Section id="visibility">
          <Head id="visibility" eyebrow={__t("Transparency")} title={__t(K.VISIBILITY.title)} body={__t(K.VISIBILITY.body)} center />
          <div className={`${g.tableWrap} ${g.tableCard}`}>
            <table className={`${g.table} ${g.vis}`}>
              <caption className={s.srOnly}>{__t("Who can read each part of Ledger Chat today, and what our server sees")}</caption>
              <thead><tr>{K.VISIBILITY.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {K.VISIBILITY.rows.map((r) => (
                  <tr key={r.part}>
                    <th scope="row">
                      {__t(r.part)}
                      <span className={`${d.mark} ${r.e2e ? d.markOn : d.markOff}`} style={{ display: 'flex' }}>
                        <i aria-hidden="true" />{r.e2e ? __t("Encrypted from end to end") : __t("Readable by our server today")}
                      </span>
                    </th>
                    <td data-k={K.VISIBILITY.head[1]}>{__t(r.who)}</td>
                    <td data-k={K.VISIBILITY.head[2]}>{__t(r.server)}</td>
                    <td data-k={K.VISIBILITY.head[3]}>{__t(r.next) || __t("No change needed")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* Under the hood */}
        <Section id="architecture" tone="wash">
          <Head id="architecture" eyebrow={__t("Architecture")} title={__t(K.ARCHITECTURE.title)} body={__t(K.ARCHITECTURE.body)} />
          <Architecture nodes={K.ARCHITECTURE.nodes} states={K.ARCHITECTURE.states} goal={K.ARCHITECTURE.goal} />
          <div style={{ display: 'grid', gap: 20, marginTop: 56 }}>
            <div className={`${g.tableWrap} ${g.tableCard}`}>
              <table className={`${g.table} ${d.stack}`}>
                <caption className={s.srOnly}>{__t("The stack, layer by layer")}</caption>
                <thead><tr>{K.ARCHITECTURE.stackHead.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>
                  {stack.map((r) => (
                    <tr key={r.layer}>
                      <th scope="row">{r.layer}</th>
                      <td data-k={__t("Technology")}>{r.tech}</td>
                      <td data-k={__t("Standard")}>{r.standard}</td>
                      <td data-k={__t("Status")}><StatusLabel label={r.label} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={g.tableCard}>
              <h3 className={d.h3} style={{ fontSize: 22, margin: '18px 0 6px' }}>{__t(K.MESSAGES.title)}</h3>
              <dl className={d.spec}>
                {K.MESSAGES.spec.map((r) => (
                  <div key={r.k} className={d.specRow}><dt>{r.k}</dt><dd>{r.v}</dd></div>
                ))}
              </dl>
              <p className={d.limit} style={{ marginBottom: 18 }}><Info />{K.MESSAGES.limit}</p>
            </div>
          </div>
        </Section>

        {/* For organisations: Ledger Relay */}
        <Section id="relay">
          <div className={d.relayGrid}>
            <div>
              <div className={d.relayHead}>
                <p className={s.eyebrow}>{__t("For organisations")}</p>
                <StatusLabel label={K.RELAY.label} />
              </div>
              <h2 className={s.h2} id="relay-title">{__t(K.RELAY.title)}</h2>
              <p className={s.body}>{__t(K.RELAY.body)}</p>
              <a className={d.inkLink} href={K.RELAY.source.href} target="_blank" rel="noopener noreferrer">{__t(K.RELAY.source.label)}<Arrow /></a>
            </div>
            <div className={d.relayPanel}>
              <dl className={d.spec}>
                {K.RELAY.carries.map((r) => (
                  <div key={r.k} className={d.specRow}><dt>{r.k}</dt><dd>{r.v}</dd></div>
                ))}
              </dl>
              <p className={d.never}>{K.RELAY.never}</p>
              <p className={d.relayGoal}>{K.RELAY.goal}</p>
            </div>
          </div>
        </Section>

        {/* Open and verifiable */}
        <Section id="open">
          <Head id="open" eyebrow={__t("Open and verifiable")} title={__t(K.OPEN.title)} body={__t(K.OPEN.body)} center />
          <div className={g.cards}>
            {K.OPEN.cards.map((c) => (
              <a key={c.title} className={g.card} href={c.href} {...(c.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                <h3>{__t(c.title)}</h3>
                <p>{__t(c.text)}</p>
                <span>{__t(c.cta)}<Arrow /></span>
              </a>
            ))}
          </div>
          <p className={d.reviewNote}>{K.OPEN.review}</p>
        </Section>

        {/* What's next */}
        <Section id="next" tone="wash">
          <Head id="next" eyebrow={__t("Roadmap")} title={__t(K.NEXT.title)} body={__t(K.NEXT.body)} center />
          <ul className={d.next} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {K.NEXT.items.map((n) => (
              <li key={n.title} className={d.nextItem}>
                <StatusLabel label={labelOf(n.claim)} />
                <h3>{__t(n.title)}</h3>
                <p>{__t(n.text)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* Aztec ecosystem: the other apps on the network, each with its own favicon */}
        <Section id="ecosystem">
          <Head id="ecosystem" eyebrow={K.ECOSYSTEM.eyebrow} title={K.ECOSYSTEM.title} body={K.ECOSYSTEM.body} center />
          <ul className={d.ecoGrid}>
            {K.ECOSYSTEM.apps.map((a) => (
              <li key={a.slug}>
                <a className={d.ecoCard} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`${a.brand}, ${a.category}, ${a.availability}`}>
                  <span className={d.ecoIcon} aria-hidden="true">
                    <span>{a.brand.slice(0, 1).toUpperCase()}</span>
                    {/* Favicon through DuckDuckGo's icon service (one host, no referrer); when it
                        fails, the letter tile shows instead (site.module.css .ecoIcon img::after). */}
                    {a.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`https://icons.duckduckgo.com/ip3/${a.icon}.ico`} alt="" data-l={a.brand.slice(0, 1).toUpperCase()} width={28} height={28} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    ) : null}
                  </span>
                  <span className={d.ecoText}>
                    <b>{a.brand}</b>
                    <small>{a.category} · {a.availability}</small>
                    <span>{a.note}</span>
                  </span>
                  <Arrow />
                </a>
              </li>
            ))}
          </ul>
          <p className={d.ecoFoot}>
            <span>{K.ECOSYSTEM.source}</span>
            <a className={s.textLink} href={K.ECOSYSTEM.more.href} target="_blank" rel="noopener noreferrer">{K.ECOSYSTEM.more.label}<Arrow /></a>
          </p>
        </Section>

        {/* Questions */}
        <Section id="questions">
          <Head id="questions" title={__t("Questions")} center />
          <div className={s.faq}>
            {K.FAQ.map((f) => (
              <details key={f.q} className={s.faqItem}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* Every screen */}
        <section id="start" className={g.section} style={{ paddingTop: 0 }} aria-labelledby="start-title">
          <div className={s.wrap}>
            <div className={`${s.closing} brand-cipher-ink`}>
              <h2 className={s.h2} id="start-title">{__t(K.CLOSING.title)}</h2>
              <p className={s.body}>{__t(K.CLOSING.body)}</p>
              <a className={s.btn} href="/chat">{__t("Open Ledger Chat")}<Arrow /></a>
              <div className={s.devices}>
                {K.DEVICES.map((d) => (
                  <div key={d.name} className={s.device}><b>{d.name}</b><span>{d.how}</span></div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
