'use client';
/**
 * Light or dark, in Settings › Chat appearance (1 January 2027; docs/plan/DECISIONES_2027-01-01.md, D-2). Two pictures of the same chat,
 * one in each mode and each with its logo, and the change is seen at once. It is kept in the account, so the other devices follow.
 */
import React from 'react';
import { Check } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { pxeEngine } from '@/lib/wallet/SettingsEnginePXE';
import { chooseHere, toldToAccount, type Appearance } from '@/lib/theme/appearance';
import { useAppearance } from '@/lib/theme/useAppearance';
import s from './appearance.module.css';

export function AppearancePicker({ account }: { account?: string }) {
  const t = useT(), now = useAppearance();
  const choose = (next: Appearance) => {
    if (next === now) return;
    const acct = account || pxeEngine.getActiveAccount();
    chooseHere(next); // at once, whatever the account takes
    if (acct) void pxeEngine.mutate(acct, 'appearance', next).then(toldToAccount, () => { /* it stays marked, and is told when the account opens again */ });
  };
  const options: { value: Appearance; label: string; logo: string }[] = [
    { value: 'light', label: t('Light mode'), logo: '/favicon.svg' },
    { value: 'dark', label: t('Dark mode'), logo: '/favicon-dark.svg' },
  ];
  /** As in any group of options: one stop for the Tab key, and the arrows choose. */
  const keys = (e: React.KeyboardEvent) => {
    if (!/^Arrow/.test(e.key)) return;
    e.preventDefault();
    const next: Appearance = now === 'dark' ? 'light' : 'dark';
    choose(next);
    (e.currentTarget.querySelector(`[data-mode="${next}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div className={s.group} role="radiogroup" aria-label={t('Light or dark')} onKeyDown={keys} data-testid="appearance-picker">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={now === o.value} tabIndex={now === o.value ? 0 : -1} className={s.option} data-mode={o.value} onClick={() => choose(o.value)}>
          <span className={s.picture} data-brand-free="" data-tone="fixed" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={o.logo} alt="" width={28} height={28} decoding="async" />
            <span className={s.theirs} /><span className={s.mine} />
          </span>
          <span className={s.label}>{o.label}{now === o.value ? <Check size={16} strokeWidth={2.2} aria-hidden="true" /> : null}</span>
        </button>
      ))}
    </div>
  );
}
