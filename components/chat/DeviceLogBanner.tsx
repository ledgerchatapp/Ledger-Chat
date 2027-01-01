'use client';

/**
 * components/chat/DeviceLogBanner.tsx: the message server has not proven which devices somebody has, or has signed two lists of them
 * that cannot both be true (lib/wire/log.ts). It says what happened, what is safe and what to do, and it is never shown over XMTP.
 */
import { ground } from '@/lib/theme/colours';
import React, { useState, useSyncExternalStore } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { logNews } from '@/lib/wire/log';

export function DeviceLogBanner() {
  const t = useT();
  const news = useSyncExternalStore(logNews.subscribe, logNews.get, () => null);
  const [copied, setCopied] = useState(false);
  if (!news) return null;
  const grave = news.what === 'two';
  const copy = () => {
    if (news.what !== 'two') return;
    void navigator.clipboard?.writeText(JSON.stringify(news.evidence)).then(() => setCopied(true), () => {});
  };
  return (
    <div role={grave ? 'alert' : 'status'} data-testid="device-log-banner" data-what={news.what} className="flex flex-col gap-2 px-4 py-3 border-b"
      style={grave ? { background: ground('#fdeeec'), borderColor: 'var(--ld-danger-line)', color: 'var(--ld-danger)' } : { background: 'var(--ld-surface)', borderColor: 'var(--ld-line)', color: 'var(--ld-ink)' }}>
      <div className="flex items-start gap-2.5">
        <ShieldAlert size={18} aria-hidden="true" className="mt-[1px] shrink-0" />
        <p className="text-[13px] leading-[19px]">
          {news.what === 'two' && t('The message server signed two lists of devices that cannot both be true. Somebody may have been shown a device that is not theirs. Do not send anything sensitive, and compare safety numbers with your contacts.')}
          {news.what === 'unproven' && t('The message server has not proven which devices one of your contacts has. Until it does, nobody new comes into your chats. Your chats with the people who are already in them go on.')}
          {news.what === 'again' && t('The message server began its list of devices again. This happens when it is put back from a copy, and we say so when we do it. If we have not said anything, compare safety numbers with your contacts.')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[28px]">
        {grave && <button type="button" onClick={copy} className="ld-btn ld-btn--primary" style={{ height: 44, fontSize: 14 }}>{copied ? t('Copied') : t('Copy the evidence')}</button>}
        <button type="button" onClick={logNews.read} className="ld-btn ld-btn--secondary" style={{ height: 44, fontSize: 14 }}>{t('Got it')}</button>
      </div>
    </div>
  );
}
