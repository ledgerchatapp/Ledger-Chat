import React from 'react';
import site from '@/components/landing/site/site.module.css';
import { Chooser } from '@/components/read/Chooser';
import { WholeTable } from '@/components/read/Facts';
import s from '@/components/read/read.module.css';
import { CheckedOn, Crumbs, PageCards, ReadFrame, say as sayer } from '@/components/read/ReadPage';
import { W } from '@/components/read/words';
import { APPS, BEHIND, oldest, TOPICS } from '@/lib/seo/compare';
import { publicMetadata } from '@/lib/seo/metadata';
import { COMPARE_PAGES, newest, say } from '@/lib/seo/pages';
import { getReading } from '@/lib/seo/reading';
import { dataset } from '@/lib/seo/structured';
import { getHref } from '@/lib/seo/url-language';

/** /compare: seven messengers on the same five questions, each cell with its source (lib/seo/compare.ts). The same table is /compare/data.csv and .json. */
export const dynamic = 'force-dynamic';

const TITLE = say('Private messengers compared, with sources', 'Comparativa de mensajerías privadas, con fuentes');
const DESCRIPTION = say(
  'WhatsApp, Telegram, Signal, Discord, Session, SimpleX and Ledger Chat: what each asks for, what it encrypts and its largest file. Every cell has its source.',
  'WhatsApp, Telegram, Signal, Discord, Session, SimpleX y Ledger Chat: qué pide cada una, qué cifra y su archivo más grande. Cada casilla lleva su fuente.');
export const generateMetadata = () => publicMetadata({ path: '/compare', title: TITLE, description: DESCRIPTION, feed: true });

const COPY = {
  h1: say('Private messengers, side by side', 'Las mensajerías privadas, lado a lado'),
  answer: [
    say('There is no best one for everybody. **For the most proven privacy, Signal. For the people you already know, WhatsApp.** To have no number at all, Session, SimpleX or Ledger Chat. To open it in a browser with nothing installed and the groups encrypted, Ledger Chat.',
      'No hay una mejor para todo el mundo. **Para la privacidad más probada, Signal. Para la gente que ya conoces, WhatsApp.** Para no dar ningún número, Session, SimpleX o Ledger Chat. Para abrirla en un navegador sin instalar nada y con los grupos cifrados, Ledger Chat.'),
    say('We make one of the seven, so each cell says where it was read, and further down is what ours lacks.',
      'Nosotros hacemos una de las siete, así que cada casilla dice dónde se leyó, y más abajo está lo que le falta a la nuestra.'),
  ],
  choose: say('What matters to you?', '¿Qué te importa a ti?'),
  table: say('The whole table', 'La tabla entera'),
  data: say('Do you write about this? Take the table as [CSV](/compare/data.csv) or [JSON](/compare/data.json), under the MIT licence, and correct us if something has changed.',
    '¿Escribes sobre esto? Llévate la tabla en [CSV](/compare/data.csv) o [JSON](/compare/data.json), con licencia MIT, y corrígenos si algo ha cambiado.'),
  one: say('One by one', 'Una por una'),
  about: say('Comparison of private messengers', 'Comparativa de mensajerías privadas'),
};
const CHOOSER = {
  legend: say('Mark what matters to you', 'Marca lo que te importa'),
  empty: say('Mark one or more and the list appears here, in order. Nothing that you mark leaves this page.', 'Marca una o varias y la lista sale aquí, por orden. Nada de lo que marques sale de esta página.'),
  all: say('Does all of it', 'Cumple todo'),
  some: say('Does {n} of {of}', 'Cumple {n} de {of}'),
  none: say('Does none', 'No cumple ninguna'),
  partly: say('{n} in part', '{n} en parte'),
};

export default async function ComparePage() {
  const [l, to] = [await getReading(), await getHref()];
  const x = await sayer(l);
  return (
    <ReadFrame crumbs={[{ name: W.compare[l], path: '/compare' }]} ld={[dataset({ name: COPY.about[l], description: DESCRIPTION[l], path: '/compare', updated: newest(COMPARE_PAGES) })]}>
      <section className={s.head}>
        <div className={site.wrap}>
          <Crumbs steps={[{ name: W.compare[l] }]} />
          <h1 className={s.h1}>{COPY.h1[l]}</h1>
          <div className={s.answer}>{COPY.answer.map((a) => <p key={a.en}>{x(a)}</p>)}</div>
          <CheckedOn iso={newest(COMPARE_PAGES)} from={oldest()} />
        </div>
      </section>
      <div className={site.wrap}>
        <section className={s.section} aria-labelledby="choose">
          <h2 id="choose">{COPY.choose[l]}</h2>
          <Chooser
            wishes={TOPICS.map((o) => ({ id: o.id, text: o.wish[l] }))}
            apps={APPS.map((a) => ({ id: a.id, name: a.name, href: a.id === 'ledger-chat' ? '/chat' : to(`/compare/${a.id}`), meets: Object.fromEntries(TOPICS.map((o) => [o.id, a.facts[o.id].is])) }))}
            words={{ legend: CHOOSER.legend[l], empty: CHOOSER.empty[l], all: CHOOSER.all[l], some: CHOOSER.some[l], none: CHOOSER.none[l], partly: CHOOSER.partly[l] }}
          />
        </section>
        <section className={s.section} aria-labelledby="table">
          <h2 id="table">{COPY.table[l]}</h2>
          <WholeTable l={l} to={to} />
          <p className={s.checked}>{x(COPY.data)}</p>
        </section>
        <section className={s.section} aria-labelledby="behind">
          <div className={`${s.wash} ${s.text}`}>
            <h2 id="behind">{W.behind[l]}</h2>
            <ul className={s.list}>{BEHIND.map((i) => <li key={i.en}>{x(i)}</li>)}</ul>
          </div>
        </section>
        <section className={s.section} aria-labelledby="one">
          <h2 id="one">{COPY.one[l]}</h2>
          <PageCards pages={COMPARE_PAGES} />
        </section>
      </div>
    </ReadFrame>
  );
}
