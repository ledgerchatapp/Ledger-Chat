'use client';
/** Dark mode, at the foot of the public pages: Settings is only seen by who has signed in. What is chosen here goes to the account when it opens. */
import React from 'react';
import { chooseHere } from '@/lib/theme/appearance';
import { useAppearance } from '@/lib/theme/useAppearance';
import s from './appearance.module.css';

export function AppearanceSwitch({ label, className = '' }: { label: string; className?: string }) {
  const dark = useAppearance() === 'dark';
  return (
    <button type="button" role="switch" aria-checked={dark} className={`${s.switch} ${className}`} onClick={() => chooseHere(dark ? 'light' : 'dark')} data-testid="appearance-switch">
      <span className={s.track} aria-hidden="true" />{label}
    </button>
  );
}
