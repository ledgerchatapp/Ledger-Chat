'use client';
/**
 * components/push/InstallSteps.tsx: how to put Ledger Chat on the Home Screen of an iPhone, for the banner (293) and for Settings.
 *
 * Safari has no button a page can press for it. Since iOS 26 «Share» is behind the three dots, and the app of the Home Screen
 * starts with nothing of Safari: its own session, its own storage and its own permission. The steps say so, because that is
 * where people think that they were signed out, and where the alerts are still to be turned on.
 */
import React from 'react';
import { Bell, MoreHorizontal, Share } from 'lucide-react';
import { PrimaryButton, Sheet } from '@/components/chat/ui/kit';
import { useT } from '@/lib/i18n/client';

export function InstallSteps({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('Install Ledger Chat')} footer={<PrimaryButton className="w-full" onClick={onDone ?? onClose}>{t('Got it')}</PrimaryButton>}>
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="pwa-install-steps">
        <div className="ld-card ld-card--pad"><ol className="list-decimal pl-6 space-y-2 ld-body">
          <li>
            {t('In Safari, tap the three dots and then Share. If you see Share in the bar, tap it there.')}{' '}
            <span className="inline-flex items-center gap-1 align-[-2px]" aria-hidden="true"><MoreHorizontal size={16} strokeWidth={2.2} /><Share size={14} strokeWidth={2.2} /></span>
          </li>
          <li>{t('Choose "Add to Home Screen", leave "Open as Web App" on, and tap Add.')}</li>
          <li>{t('Open Ledger Chat from the new icon and sign in there. It does not share your session with Safari.')}</li>
          <li>{t('Turn on the alerts when it asks you.')}</li>
        </ol></div>
        <div className="ld-note"><span style={{ flex: 'none', marginTop: 2 }}><Bell size={16} aria-hidden="true" /></span><span>{t('On iPhone, notifications only work when the app is added to the Home Screen.')}</span></div>
      </div>
    </Sheet>
  );
}

/** Ledger Chat open as an app, from the Home Screen or from its store. */
export const asAnApp = (): boolean => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
