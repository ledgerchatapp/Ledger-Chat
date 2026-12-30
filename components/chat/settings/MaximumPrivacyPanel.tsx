'use client';
/**
 * Settings › Privacy › Maximum privacy (30 Dec 2026): every setting that gives something away, what
 * each one costs, and one button. The list and the rules are in lib/privacy/maximum.ts.
 */
import React, { useState } from 'react';
import { Check, Info, Minus, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import type { LedgerProtocolSettings } from '@/lib/settings/schema';
import { MAXIMUM_PRIVACY, forgetBefore, goBack, maximumMissing, readBefore, rememberBefore, turnOnMaximum } from '@/lib/privacy/maximum';

export function MaximumPrivacyPanel({ account, settings, onChange, onClose }: {
  account: string;
  settings: Partial<LedgerProtocolSettings>;
  onChange: (mutations: Partial<LedgerProtocolSettings>) => void | Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const [before, setBefore] = useState(() => readBefore(account));
  const missing = maximumMissing(settings);
  const back = before ? goBack(settings, before) : {};
  const canGoBack = missing.length === 0 && Object.keys(back).length > 0;

  const turnOn = () => {
    const change = turnOnMaximum(settings);
    // What was there the first time wins: turning it on twice must not forget how it was.
    const kept = { ...change.before, ...(before ?? {}) };
    rememberBefore(account, kept);
    setBefore(kept);
    void onChange(change.set);
  };
  const undo = () => {
    void onChange(back);
    forgetBefore(account);
    setBefore(null);
  };

  return (
    <div className="px-6 pb-6" data-testid="maximum-privacy">
      <div className="sticky top-0 z-10 -mx-6 mb-2 flex items-center justify-between gap-2 px-6 py-2" style={{ background: 'var(--ld-surface)' }}>
        <h3 className="ld-title">{t('Maximum privacy')}</h3>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="ld-icon-btn" style={{ width: 44, height: 44 }}>
          <X size={16} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
        </button>
      </div>
      <p className="ld-meta !mb-4" role="status">
        {missing.length === 0 ? t('Everything is in place.') : t('{done} of {all} in place', { done: MAXIMUM_PRIVACY.length - missing.length, all: MAXIMUM_PRIVACY.length })}
      </p>

      <ul className="ld-card mb-4 list-none p-0">
        {MAXIMUM_PRIVACY.map((item) => {
          const on = item.inPlace(settings);
          return (
            <li key={item.id} className="ld-row" style={{ alignItems: 'flex-start' }} data-item={item.id} data-on={on}>
              <span className="ld-row__text">
                <span className="ld-body block" style={{ fontWeight: 500 }}>{t(item.label)}</span>
                <span className="ld-small block">{t(item.cost)}</span>
              </span>
              <span className={`ld-status ld-status--${on ? 'ok' : 'muted'}`} style={{ flex: 'none' }}>
                {on ? <Check size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}
                {on ? t('On') : t('Off')}
              </span>
            </li>
          );
        })}
      </ul>

      {missing.length > 0 && (
        <button type="button" onClick={turnOn} className="ld-btn ld-btn--primary mb-4 w-full" style={{ minHeight: 48 }}>
          {t('Turn everything on')}
        </button>
      )}
      {canGoBack && (
        <button type="button" onClick={undo} className="ld-btn ld-btn--secondary mb-4 w-full" style={{ minHeight: 48 }}>
          {t('Go back to how it was')}
        </button>
      )}

      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Info size={16} aria-hidden="true" /></span>
        <span>{t('This does not hide everything. The message network still sees which accounts share a chat and when each one writes, and our server sees your IP address.')}</span>
      </div>
    </div>
  );
}
