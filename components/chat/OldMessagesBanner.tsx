'use client';

/**
 * components/chat/OldMessagesBanner.tsx: something that was sent to this person in the old message network may not be here
 * (lib/wire/import/collect.ts). While that network is open it is tried again; afterwards it says so once. Never shown over XMTP.
 */
import React, { useSyncExternalStore } from 'react';
import { History } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { oldNews } from '@/lib/wire/import/news';

export function OldMessagesBanner() {
  const t = useT();
  const news = useSyncExternalStore(oldNews.subscribe, oldNews.get, () => null);
  if (!news) return null;
  return (
    <div role="status" data-testid="old-messages-banner" data-what={news.what} className="flex flex-col gap-2 px-4 py-3 border-b"
      style={{ background: 'var(--ld-surface)', borderColor: 'var(--ld-line)', color: 'var(--ld-ink)' }}>
      <div className="flex items-start gap-2.5">
        <History size={18} aria-hidden="true" className="mt-[1px] shrink-0" />
        <p className="text-[13px] leading-[19px]">
          {news.what === 'missing' && t('Something that was written to you before we changed our message network may be missing. Ledger Chat will look for it again in a few minutes.')}
          {news.what === 'late' && t('Something that was written to you before we changed our message network may be missing. That network closed on 1 February 2027, so it can no longer be brought. If you expected a message, ask for it again.')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[28px]">
        {news.what === 'missing' && <button type="button" onClick={news.again} className="ld-btn ld-btn--primary" style={{ height: 44, fontSize: 14 }}>{t('Try again')}</button>}
        <button type="button" onClick={oldNews.read} className="ld-btn ld-btn--secondary" style={{ height: 44, fontSize: 14 }}>{t('Got it')}</button>
      </div>
    </div>
  );
}
