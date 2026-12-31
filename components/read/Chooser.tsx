'use client';
import React, { useState } from 'react';
import s from './read.module.css';

/** «Which one fits me»: what is marked stays in this page. It has no favourite: the order is how much of what was marked each app does, and with a draw, the order of the table. */
export interface ChooserApp { id: string; name: string; href?: string; meets: Record<string, 'yes' | 'partly' | 'no'> }
export interface ChooserWords { legend: string; empty: string; all: string; some: string; none: string; partly: string }

const POINTS = { yes: 2, partly: 1, no: 0 } as const;
export function rank(apps: readonly ChooserApp[], marked: readonly string[]) {
  return apps.map((a, i) => ({ a, i, points: marked.reduce((n, w) => n + POINTS[a.meets[w]], 0), yes: marked.filter((w) => a.meets[w] === 'yes').length, partly: marked.filter((w) => a.meets[w] === 'partly').length }))
    .sort((x, y) => y.points - x.points || y.yes - x.yes || x.i - y.i);
}

export function Chooser({ wishes, apps, words }: { wishes: readonly { id: string; text: string }[]; apps: readonly ChooserApp[]; words: ChooserWords }) {
  const [marked, mark] = useState<readonly string[]>([]);
  const list = rank(apps, marked);
  const says = ({ yes, partly }: { yes: number; partly: number }) => (yes === marked.length ? words.all : (yes ? words.some.replace('{n}', String(yes)).replace('{of}', String(marked.length)) : words.none) + (partly ? `, ${words.partly.replace('{n}', String(partly))}` : ''));
  return (
    <>
      <fieldset className={s.wishes}>
        <legend className={s.sr}>{words.legend}</legend>
        {wishes.map((w) => (
          <label key={w.id} className={s.wish}>
            <input type="checkbox" checked={marked.includes(w.id)} onChange={(e) => { const on = e.target.checked; mark((m) => (on ? [...m, w.id] : m.filter((x) => x !== w.id))); }} />
            {w.text}
          </label>
        ))}
      </fieldset>
      <div aria-live="polite">
        {marked.length ? (
          <ul className={s.fits}>{list.map((x) => <li key={x.a.id}><b>{x.a.href ? <a href={x.a.href}>{x.a.name}</a> : x.a.name}</b><span>{says(x)}</span></li>)}</ul>
        ) : <p className={s.checked}>{words.empty}</p>}
      </div>
    </>
  );
}
