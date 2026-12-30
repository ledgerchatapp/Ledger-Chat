'use client';
/**
 * components/push/AlertsCard.tsx: above the chats of a phone, once: messages and calls ring only if the person lets them.
 *
 * An iPhone asks for the permission only inside a tap and only in the app of the Home Screen, and Chrome asks once. The first
 * run asks after waiting for the network, which an iPhone does not take for a tap: nobody was asked there (30 Dec 2026).
 */
import React, { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { isAppleMobile } from '@/lib/push/pushStatus';
import { asAnApp } from './InstallSteps';

export const ALERTS_CARD_KEY = 'hl.alerts.card';
const REST_MS = 14 * 86_400_000;

/** Whether this device is asked now. Pure: the card and its test read the same. */
export function asksForAlerts(o: { supported: boolean; permission: string | null; app: boolean; apple: boolean; coarse: boolean; restedAt: number; now: number }): boolean {
  if (!o.supported || o.permission !== 'default') return false;
  // In a tab of Safari on an iPhone there is no permission to give: the way there is InstallSteps.
  if (o.apple && !o.app) return false;
  return (o.app || o.coarse) && o.now - o.restedAt > REST_MS;
}

export function AlertsCard({ turnOn }: { turnOn: () => Promise<boolean> }) {
  const t = useT();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let restedAt = 0;
    try { restedAt = Number(localStorage.getItem(ALERTS_CARD_KEY)) || 0; } catch { /* storage closed */ }
    setShow(asksForAlerts({
      supported: 'serviceWorker' in navigator && 'PushManager' in window, permission: 'Notification' in window ? Notification.permission : null,
      app: asAnApp(), apple: isAppleMobile(navigator.userAgent, navigator.maxTouchPoints || 0), coarse: !!window.matchMedia?.('(pointer: coarse)').matches, restedAt, now: Date.now(),
    }));
  }, []);
  if (!show) return null;
  const rest = () => { setShow(false); try { localStorage.setItem(ALERTS_CARD_KEY, String(Date.now())); } catch { /* it asks again */ } };
  return (
    <div role="region" aria-label={t('Alerts')} data-testid="alerts-card" className="ld-card mx-3 mt-2" style={{ padding: '10px 14px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <BellRing size={20} strokeWidth={1.9} aria-hidden="true" style={{ flex: 'none' }} />
        <p className="ld-small" style={{ flex: 1, minWidth: 0 }}>{t('Turn on the alerts, and messages and calls ring with Ledger Chat closed.')}</p>
        <button type="button" onClick={rest} aria-label={t('Dismiss')} className="ld-icon-btn" style={{ flex: 'none', marginRight: -10 }}><X size={16} strokeWidth={2.2} /></button>
      </div>
      <button type="button" disabled={busy} className="ld-btn ld-btn--primary" style={{ width: '100%', minHeight: 44, marginTop: 8 }}
        onClick={() => { setBusy(true); void turnOn().catch(() => false).finally(() => { setBusy(false); rest(); }); }}>{t('Turn on')}</button>
    </div>
  );
}
