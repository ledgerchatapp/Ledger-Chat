import React from 'react';
import { Arrow, SiteFooter, SiteHeader } from '@/components/landing/site/Chrome';
import site from '@/components/landing/site/site.module.css';
import { CampaignBeacon } from '@/components/docs/v2/CampaignBeacon';
import { Inline } from '@/components/docs/v2/inline';
import { getT } from '@/lib/i18n/server';
import { SERVER_CAN_READ, SERVER_CANNOT_READ, type ServerSeesRow } from '@/lib/privacy/server-sees';
import { BEHIND, appOf, oldest } from '@/lib/seo/compare';
import { linksInLanguage } from '@/lib/seo/languages';
import { readingPage, type Block, type Reading, type ReadingPage as Page, type Said } from '@/lib/seo/pages';
import { getReading } from '@/lib/seo/reading';
import { article, breadcrumbs, graph } from '@/lib/seo/structured';
import { getHref, urlLanguage } from '@/lib/seo/url-language';
import { AgainstTable, day, TopicTable } from './Facts';
import s from './read.module.css';
import { W } from './words';

/** What the two hubs and every page share: the frame, the way back and the last word. All drawn on the server. */
export async function ReadFrame({ crumbs, ld, children }: { crumbs: readonly { name: string; path: string }[]; ld: readonly object[]; children: React.ReactNode }) {
  const [l, to] = [await getReading(), await getHref()];
  const steps = [{ name: W.home[l], path: '/' }, ...crumbs];
  return (
    <div className={site.site} data-site="public">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graph(breadcrumbs(steps.map((c) => ({ ...c, path: to(c.path) }))), ...ld) }} />
      <CampaignBeacon />
      <SiteHeader home={false} />
      <main id="main-content">
        {children}
        <section className={site.wrap} style={{ paddingBottom: 'clamp(56px, 8vw, 104px)' }}>
          <div data-tone="fixed" className={`${site.closing} brand-cipher-ink`}>
            <h2 className={site.h2}>{W.closing[l]}</h2>
            <p className={site.body}>{W.closingBody[l]}</p>
            <a className={site.btn} href="/chat">{W.open[l]} <Arrow /></a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

export async function Crumbs({ steps }: { steps: readonly { name: string; path?: string }[] }) {
  const [l, to] = [await getReading(), await getHref()];
  return (
    <nav className={s.crumbs} aria-label={l === 'es' ? 'Dónde estás' : 'Where you are'}>
      <a href={to('/')}>{W.home[l]}</a>
      {steps.map((c) => <React.Fragment key={c.name}><span aria-hidden="true">/</span>{c.path ? <a href={to(c.path)}>{c.name}</a> : <span aria-current="page">{c.name}</span>}</React.Fragment>)}
    </nav>
  );
}

/** A text of the page: its marks, and its links in the language of the address. */
export async function say(l: Reading): Promise<(text: Said) => React.ReactNode> {
  const locale = await urlLanguage();
  const Said1 = (text: Said) => <Inline reload text={linksInLanguage(text[l], locale)} linkClass={s.link} />;
  return Said1;
}

/** `from`: the day of the oldest fact of its tables. A page is as fresh as its stalest number, so it says both. */
export async function CheckedOn({ iso, from = iso }: { iso: string; from?: string }) {
  const l = await getReading();
  const when = (from < iso ? W.between : W.on)[l].replace('{from}', day(from, l)).replace('{date}', day(iso, l));
  return <p className={s.checked}><Inline reload text={`${when} ${W.checked[l]}`} linkClass={s.link} /></p>;
}

async function Sees({ l }: { l: Reading }) {
  const t = await getT();
  const list = (rows: readonly ServerSeesRow[]) => <dl>{rows.map((r) => <div key={r.label}><dt>{t(r.label)}</dt>{r.note ? <dd>{t(r.note)}</dd> : null}</div>)}</dl>;
  return (
    <div className={`${s.wash} ${s.two}`} style={{ marginBottom: 20 }}>
      <div><h3>{W.cannot[l]}</h3>{list(SERVER_CANNOT_READ)}</div>
      <div><h3>{W.can[l]}</h3>{list(SERVER_CAN_READ)}</div>
    </div>
  );
}

function BlockOf({ b, l, x, to }: { b: Block; l: Reading; x: (t: Said) => React.ReactNode; to: (href: string) => string }) {
  switch (b.t) {
    case 'p': return <div className={s.text}><p>{x(b.text)}</p></div>;
    case 'ul': return <div className={s.text}><ul className={s.list}>{b.items.map((i) => <li key={i.en}>{x(i)}</li>)}</ul></div>;
    case 'steps': return <div className={s.text}><ol className={s.steps}>{b.items.map((i) => <li key={i.title.en}><b>{i.title[l]}</b>{x(i.text)}</li>)}</ol></div>;
    case 'quote': return <div className={s.text}><blockquote className={s.quote}>{b.text[l]}</blockquote></div>;
    case 'topic': return <div style={{ marginBottom: 20 }}><TopicTable topic={b.topic} l={l} to={to} /></div>;
    case 'sees': return <Sees l={l} />;
    case 'table': return (
      <div className={s.card} style={{ marginBottom: 20 }}>
        <table className={s.table}>
          <thead><tr>{b.head.map((h) => <th key={h.en} scope="col">{h[l]}</th>)}</tr></thead>
          <tbody>{b.rows.map((r) => <tr key={r[0].en}>{r.map((c, i) => (i ? <td key={i} data-k={b.head[i][l]}>{x(c)}</td> : <th key={i} scope="row">{x(c)}</th>))}</tr>)}</tbody>
        </table>
      </div>
    );
  }
}

/** The cards that lead from one page to the next. */
export async function PageCards({ pages }: { pages: readonly Page[] }) {
  const [l, to] = [await getReading(), await getHref()];
  return <ul className={s.cards}>{pages.map((p) => <li key={p.path}><a href={to(p.path)}><b>{p.title[l]}</b><span>{p.description[l]}</span></a></li>)}</ul>;
}

export async function ReadPage({ page }: { page: Page }) {
  const [l, to] = [await getReading(), await getHref()];
  const x = await say(l), compare = page.path.startsWith('/compare');
  const hub = compare ? { name: W.compare[l], path: '/compare' } : { name: W.guides[l], path: '/guides' };
  const name = page.against ? appOf(page.against).name : page.h1[l];
  const from = page.against ? oldest([appOf(page.against)]) : page.sections.some((x1) => x1.blocks.some((b) => b.t === 'topic')) ? oldest() : page.updated;
  return (
    <ReadFrame crumbs={[hub, { name, path: page.path }]} ld={[article({ headline: page.title[l], description: page.description[l], path: to(page.path), updated: page.updated, language: l })]}>
      <section className={s.head}>
        <div className={site.wrap}>
          <Crumbs steps={[hub, { name }]} />
          <h1 className={s.h1}>{page.h1[l]}</h1>
          <div className={s.answer}>{page.answer.map((a) => <p key={a.en}>{x(a)}</p>)}</div>
          <div className={s.act}>
            <a className={`${site.btn} ${site.btnPrimary}`} href="/chat">{W.open[l]} <Arrow /></a>
            <span className={site.small}>{W.free[l]}</span>
          </div>
          <CheckedOn iso={page.updated} from={from} />
        </div>
      </section>
      <div className={site.wrap}>
        {page.against ? (
          <section className={s.section} aria-labelledby="side"><h2 id="side">{W.side[l]}</h2><AgainstTable other={page.against} l={l} /></section>
        ) : null}
        {page.sections.map((sec) => (
          <section key={sec.id} className={s.section} aria-labelledby={sec.id}>
            <h2 id={sec.id}>{sec.title[l]}</h2>
            {sec.blocks.map((b, i) => <BlockOf key={i} b={b} l={l} x={x} to={to} />)}
          </section>
        ))}
        <section className={s.section} aria-labelledby="not-for">
          <div className={page.against ? s.two : undefined}>
            <div className={`${s.wash} ${s.text}`}>
              <h2 id="not-for">{page.notFor.title[l]}</h2>
              <ul className={s.list}>{page.notFor.items.map((i) => <li key={i.en}>{x(i)}</li>)}</ul>
            </div>
            {page.against ? (
              <div className={`${s.wash} ${s.text}`}>
                <h2>{W.behind[l]}</h2>
                <ul className={s.list}>{BEHIND.map((i) => <li key={i.en}>{x(i)}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </section>
        <section className={s.section} aria-labelledby="questions">
          <h2 id="questions">{W.questions[l]}</h2>
          <div className={s.faq}>{page.faq.map((f) => <div key={f.q.en}><h3>{f.q[l]}</h3><p>{x(f.a)}</p></div>)}</div>
        </section>
        <section className={s.section} aria-labelledby="more">
          <h2 id="more">{W.more[l]}</h2>
          <PageCards pages={page.related.flatMap((p) => readingPage(p) ?? [])} />
          {page.related.includes('/compare') ? <p className={s.checked}><a className={s.link} href={to('/compare')}>{W.compare[l]}</a></p> : null}
        </section>
      </div>
    </ReadFrame>
  );
}
