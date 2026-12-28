/**
 * /everything (28 December 2026): all that a person can do with Ledger Chat, each thing with its state, where it works, the page
 * that explains it and the file that shows it. The rows are lib/landing/capabilities.ts; nothing is written here.
 */
import React from 'react';
import { EVERYTHING as ERaw, GROUPS, WHERE, inGroup, labelFor, proofUrl } from '@/lib/landing/capabilities';
import { LABELS } from '@/lib/landing/claims';
import { translateDeep } from '@/lib/i18n/deep';
import { getT } from '@/lib/i18n/server';
import { Arrow, SiteFooter, SiteHeader } from './Chrome';
import { StatusLabel } from './StatusLabel';
import s from './site.module.css';
import g from './pages.module.css';
import e from './everything.module.css';

/** What each label means, in the order a reader meets them. */
const MEANS: Record<string, string> = {
  Live: 'Anyone can use it now.',
  'Closed alpha': 'It works, for a group of people we let in.',
  'In testing': 'Built and within reach, and not yet proved where people will use it.',
  'Not enabled yet': 'Written and tested, and switched off.',
  'In design': 'Not built yet.',
};

export async function Everything() {
  const t = await getT();
  const E = translateDeep({ ...ERaw }, (x) => t(x)) as typeof ERaw;
  return (
    <div className={s.site} data-site="public">
      <SiteHeader home={false} />
      <main id="main-content">
        <section className={g.pageHead} aria-labelledby="everything-title">
          <div className={s.wrap}>
            <h1 className={s.h1} id="everything-title">{E.title}</h1>
            <p className={s.lede}>{E.body}</p>
            <nav className={g.toc} aria-label={t('Contents')}>{GROUPS.map((g) => <a key={g.id} href={`#${g.id}`}>{t(g.name)}</a>)}</nav>
            <dl className={e.means}>
              {LABELS.map((l) => <div key={l}><dt><StatusLabel label={l} /></dt><dd>{t(MEANS[l])}</dd></div>)}
            </dl>
          </div>
        </section>
        {GROUPS.map((g) => (
          <section key={g.id} id={g.id} className={e.group} aria-labelledby={`${g.id}-title`}>
            <div className={`${s.wrap} ${e.grid}`}>
              <h2 id={`${g.id}-title`}>{t(g.name)}</h2>
              <ul>
                {inGroup(g.id).map((c) => (
                  <li key={c.id} id={c.id === g.id ? undefined : c.id}>
                    <h3>{t(c.name)}</h3>
                    <p>{t(c.text)}</p>
                    <div className={e.meta}>
                      <StatusLabel label={labelFor(c)} />
                      <span>{t(WHERE[c.where])}</span>
                      {c.href ? <a href={c.href}>{E.open}<Arrow /></a> : null}
                      <a href={proofUrl(c.proof[0])} target="_blank" rel="noopener noreferrer">{E.proof}</a>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
