import React from 'react';
import site from '@/components/landing/site/site.module.css';
import s from '@/components/read/read.module.css';
import { CheckedOn, Crumbs, PageCards, ReadFrame, say as sayer } from '@/components/read/ReadPage';
import { W } from '@/components/read/words';
import { publicMetadata } from '@/lib/seo/metadata';
import { COMPARE_PAGES, GUIDES, newest, say } from '@/lib/seo/pages';
import { getReading } from '@/lib/seo/reading';

/** /guides: the answers of lib/seo/pages/guides.ts. */
export const dynamic = 'force-dynamic';

const TITLE = say('Guides to private messaging', 'Guías de mensajería privada');
const DESCRIPTION = say(
  'Short answers before you choose a messenger: accounts without a phone number, chat in the browser, large files, what a service sees and how to move a group.',
  'Respuestas cortas antes de elegir una app de mensajería: cuentas sin teléfono, chat en el navegador, archivos grandes, qué ve un servicio y cómo mudar un grupo.');
export const generateMetadata = () => publicMetadata({ path: '/guides', title: TITLE, description: DESCRIPTION, feed: true });

const COPY = {
  h1: say('Private messaging, without the jargon', 'La mensajería privada, sin jerga'),
  answer: say('Each guide gives the answer in its first lines, says when another app suits you better, and has the day it was last checked. They are useful also if you never open Ledger Chat.',
    'Cada guía da la respuesta en sus primeras líneas, dice cuándo te conviene más otra app y lleva el día en que se comprobó por última vez. Sirven también si nunca abres Ledger Chat.'),
  one: say('App by app', 'App por app'),
};

export default async function GuidesPage() {
  const l = await getReading(), x = await sayer(l);
  return (
    <ReadFrame crumbs={[{ name: W.guides[l], path: '/guides' }]} ld={[]}>
      <section className={s.head}>
        <div className={site.wrap}>
          <Crumbs steps={[{ name: W.guides[l] }]} />
          <h1 className={s.h1}>{COPY.h1[l]}</h1>
          <div className={s.answer}><p>{x(COPY.answer)}</p></div>
          <CheckedOn iso={newest(GUIDES)} />
        </div>
      </section>
      <div className={site.wrap}>
        <section className={s.section} aria-label={W.guides[l]}><PageCards pages={GUIDES} /></section>
        <section className={s.section} aria-labelledby="one"><h2 id="one">{COPY.one[l]}</h2><PageCards pages={COMPARE_PAGES} /></section>
      </div>
    </ReadFrame>
  );
}
