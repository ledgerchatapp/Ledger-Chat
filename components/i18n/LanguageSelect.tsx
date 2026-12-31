'use client';
/**
 * The compact language picker: the device's own <select>, each language named in itself.
 *
 * On its own (the public site) it only stores the choice and reloads the page in that language. The
 * app passes `onPick` to save the choice in the account first (components/i18n/LanguagePicker.tsx).
 * It lives apart from the full picker (23 Dec 2026) because that one brings the sheet, the settings
 * engine and the message sync with it, and the landing used to download all of them to draw a select.
 */
import React from 'react';
import { LOCALES, LOCALE_NAMES, setLocale, useLocale, useT, type Locale } from '@/lib/i18n/client';

export function LanguageSelect({ onPick = setLocale, only = LOCALES }: { onPick?: (next: Locale) => void | Promise<void>; only?: readonly Locale[] }) {
  const t = useT();
  const locale = useLocale();
  return (
    <span className="relative inline-flex shrink-0">
    <select
      aria-label={t('Language')}
      data-testid="language-picker"
      value={locale}
      onChange={(e) => { void onPick(e.target.value as Locale); }}
      className="lg-pill h-9 appearance-none rounded-full border border-[#e8e8e6] bg-white pl-3 pr-8 text-[13.5px] text-[#141900]"
    >
      {only.map((l) => (
        <option key={l} value={l} lang={l === 'zh' ? 'zh-Hans' : l}>
          {LOCALE_NAMES[l]}
        </option>
      ))}
    </select>
      {/* The arrow of the device sits on the curve of the pill: this one keeps its distance. */}
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#141900]"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}
