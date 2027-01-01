/**
 * Ledger Chat in the app stores (lib/brand/stores.ts): Google Play in closed beta, the App Store later. At the foot of the
 * landing (SiteFooter) and of /connect. Each state has its sign and its word, and nothing moves.
 *
 * No hooks and no 'use client': the server footer and the client page of /connect both render it, each with its own `t`.
 * Callers wrap it in <WebOnly>, so the Android app, which is the app, does not show it.
 */
import React from 'react';
import Image from 'next/image';
import { Clock, Lock } from 'lucide-react';
import { MARK_HEIGHT, STATE_LABEL, STORES, type Store } from '@/lib/brand/stores';
import s from './StoreBadges.module.css';

type T = (key: string) => string;

/** The store's own logo, as it is, or its name in our type where the store does not allow its mark yet (the App Store). */
function Mark({ store }: { store: Store }) {
  const m = store.mark;
  return (
    <span className={s.mark} data-on-paper={m ? '' : undefined}>
      {m ? (
        <Image src={m.src} alt={store.name} width={Math.round((m.width / m.height) * MARK_HEIGHT)} height={MARK_HEIGHT} className={s.img} />
      ) : (
        <span className={s.name}>{store.name}</span>
      )}
    </span>
  );
}

export function StoreBadges({ t, compact = false, className = '' }: { t: T; compact?: boolean; className?: string }) {
  // Those apps open ledgerchat.org. From another server they would lead people to the wrong door (lib/site/self-host.ts).
  if (process.env.NEXT_PUBLIC_SELF_HOST) return null;
  return (
    <section className={`${s.stores} ${compact ? s.compact : ''} ${className}`} aria-label={t('Ledger Chat on your phone')} data-stores="">
      <p className={s.label} aria-hidden="true">{t('Ledger Chat on your phone')}</p>
      <ul className={s.list}>
        {STORES.map((store) => {
          const Sign = store.state === 'closed-beta' ? Lock : Clock;
          const body = (
            <>
              <Mark store={store} />
              <span className={s.state} data-state={store.state}>
                <Sign size={13} strokeWidth={2} aria-hidden="true" />
                {t(STATE_LABEL[store.state])}
              </span>
              <span className={s.line}>{t(store.line)}</span>
            </>
          );
          return (
            <li key={store.id} className={s.store} data-store={store.id}>
              {store.href ? <a href={store.href} target="_blank" rel="noopener noreferrer" className={s.link}>{body}</a> : body}
            </li>
          );
        })}
      </ul>
      <p className={s.note}>{t('The Android app is the chat: messages, calls and communities. Private payments stay on the web.')}</p>
    </section>
  );
}
