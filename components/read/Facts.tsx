import React from 'react';
import { APPS, OTHERS, appOf, TOPICS, type App, type Fact } from '@/lib/seo/compare';
import type { AppId, Reading, TopicId } from '@/lib/seo/pages';
import s from './read.module.css';
import { W } from './words';

/** The tables of lib/seo/compare.ts. Every cell carries its source and the day it was read; ours leads to our documentation. */
export const day = (iso: string, l: Reading) => new Intl.DateTimeFormat(l === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function Cell({ app, topic, l }: { app: App; topic: TopicId; l: Reading }) {
  const f: Fact = app.facts[topic], ours = app.id === 'ledger-chat', name = TOPICS.find((x) => x.id === topic)!.name[l];
  return (
    <>
      {topic === 'files' ? null : <><span className={s.mark} data-is={f.is} aria-hidden="true" /><span className={s.sr}>{W[f.is][l]}. </span></>}
      {f.text[l]}
      <br />
      <a className={s.src} href={ours ? f.source.replace('https://ledgerchat.org', '') : f.source} title={`${W.readOn[l]} ${day(f.asOf, l)}`} aria-label={`${W.source[l]}: ${app.name}, ${name}`} {...(ours ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{W.source[l]}</a>
    </>
  );
}

const Key = ({ l }: { l: Reading }) => (
  <p className={s.key} aria-hidden="true">{(['yes', 'partly', 'no'] as const).map((is) => <span key={is}><span className={s.mark} data-is={is} />{W[is][l]}</span>)}</p>
);
const hasPage = (id: AppId): boolean => OTHERS.some((o) => o.id === id);

/** One topic, app by app. */
export function TopicTable({ topic, l, to }: { topic: TopicId; l: Reading; to: (href: string) => string }) {
  const name = TOPICS.find((x) => x.id === topic)!.name[l];
  return (
    <>
      <div className={s.card}>
        <table className={s.table}>
          <thead><tr><th scope="col">{W.app[l]}</th><th scope="col">{name}</th></tr></thead>
          <tbody>{APPS.map((a) => <tr key={a.id} data-ours={a.id === 'ledger-chat' ? '' : undefined}><th scope="row">{hasPage(a.id) ? <a href={to(`/compare/${a.id}`)}>{a.name}</a> : a.name}</th><td data-k={name}><Cell app={a} topic={topic} l={l} /></td></tr>)}</tbody>
        </table>
      </div>
      {topic === 'files' ? null : <Key l={l} />}
    </>
  );
}

/** Two apps, topic by topic. */
export function AgainstTable({ other, l }: { other: AppId; l: Reading }) {
  const both = [appOf('ledger-chat'), appOf(other)];
  return (
    <>
      <div className={s.card}>
        <table className={`${s.table} ${s.even}`}>
          <thead><tr><th scope="col">{W.what[l]}</th>{both.map((a) => <th key={a.id} scope="col">{a.name}</th>)}</tr></thead>
          <tbody>{TOPICS.map((x) => <tr key={x.id}><th scope="row">{x.name[l]}</th>{both.map((a) => <td key={a.id} data-k={a.name}><Cell app={a} topic={x.id} l={l} /></td>)}</tr>)}</tbody>
        </table>
      </div>
      <Key l={l} />
    </>
  );
}

/** All of them, on everything. */
export function WholeTable({ l, to }: { l: Reading; to: (href: string) => string }) {
  return (
    <>
      <div className={s.card}>
        <table className={s.table}>
          <thead><tr><th scope="col">{W.app[l]}</th>{TOPICS.map((x) => <th key={x.id} scope="col">{x.name[l]}</th>)}</tr></thead>
          <tbody>{APPS.map((a) => <tr key={a.id} data-ours={a.id === 'ledger-chat' ? '' : undefined}><th scope="row">{hasPage(a.id) ? <a href={to(`/compare/${a.id}`)}>{a.name}</a> : a.name}</th>{TOPICS.map((x) => <td key={x.id} data-k={x.name[l]}><Cell app={a} topic={x.id} l={l} /></td>)}</tr>)}</tbody>
        </table>
      </div>
      <Key l={l} />
    </>
  );
}
