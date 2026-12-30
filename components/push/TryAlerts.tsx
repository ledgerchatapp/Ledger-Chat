'use client';
/** components/push/TryAlerts.tsx: under «This device» in Settings › Notifications: does it ring here, now, with the phone locked? */
import React, { useCallback, useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { isAppleMobile } from '@/lib/push/pushStatus';
import { lookTrial, startTrial, type Trial } from '@/lib/push/wake/trial';

export function TryAlerts({ account }: { account: string }) {
  const t = useT();
  const [trial, setTrial] = useState<Trial>({ at: 'idle' });
  const [left, setLeft] = useState(0);
  const due = trial.at === 'waiting' ? trial.due : 0;
  const look = useCallback(async () => {
    if (!due) return;
    setLeft(Math.max(0, Math.ceil((due - Date.now()) / 1_000)));
    const end = await lookTrial(account, due);
    if (end) setTrial((now) => (now.at === 'waiting' && now.due === due ? end : now));
  }, [account, due]);
  useEffect(() => {
    if (!due) return;
    void look();
    const every = setInterval(() => void look(), 1_000), back = () => { if (document.visibilityState === 'visible') void look(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', back); };
  }, [due, look]);

  const apple = typeof navigator !== 'undefined' && isAppleMobile(navigator.userAgent, navigator.maxTouchPoints || 0);
  const says = trial.at === 'waiting'
    ? left > 0 ? t('Lock the phone now. The alert leaves in {n} s.', { n: left }) : t('It has left. Wait for it with the phone locked.')
    : trial.at === 'came' ? t('It arrived {n} s after it left. Messages and calls take the same way.', { n: trial.seconds })
    : trial.at !== 'failed' ? t('A real alert, to see it arrive with the phone locked and Ledger Chat closed.')
    : trial.why === 'later' ? t('Too many tests. Wait a minute.')
    : trial.why === 'none' ? t('Our server did not answer. Check your connection and try again.')
    : trial.why === 'refused' ? t('The alert service of your browser refused it. Turn the alerts off and on again, here above.')
    : apple ? t('It left, and this iPhone did not show it. Look in Settings of the iPhone, Notifications, Ledger Chat, and at your Focus.')
    : t('It left, and this device did not show it. Allow the notifications of Ledger Chat and of your browser, and let both use the battery without restrictions.');
  const busy = trial.at === 'asking' || trial.at === 'waiting';
  return (
    <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--ld-line)' }} data-testid="try-alerts">
      <div className="flex items-center gap-3">
        <p className="ld-body flex-1 min-w-0" style={{ fontWeight: 600 }}>{t('Will it ring?')}</p>
        <button type="button" disabled={busy} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ minHeight: 44 }} onClick={() => { setTrial({ at: 'asking' }); void startTrial(account).then(setTrial); }}>{t('Try it')}</button>
      </div>
      <p className="ld-meta !mt-1" role="status">{says}</p>
      <p className="ld-small !mt-1">{apple
        ? t('On iPhone, a call with Ledger Chat closed comes as an alert with the sound of the system, and not as a phone call.')
        : t('A call with Ledger Chat closed comes as an alert that sounds again until you answer it.')}</p>
    </div>
  );
}
