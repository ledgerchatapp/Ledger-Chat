'use client';

/**
 * lib/dashboard/useAccount.ts — keeps the account's server facts live on the dashboard: one
 * LiveSource each (lib/dashboard/live.ts), so they pause while the tab is hidden or offline, retry
 * with a growing delay and keep their last value with its age, like the wallet's reads.
 */
import { useEffect, useState } from 'react';
import { useLive } from './useLive';
import { ACCOUNT_EVERY_MS, readAccount, type AccountValue } from './account';
import type { LiveState } from './live';

export interface AccountLive {
  identity: LiveState<AccountValue['identity']>;
  beta: LiveState<AccountValue['beta']>;
  profile: LiveState<AccountValue['profile']>;
  service: LiveState<AccountValue['service']>;
  refresh: () => void;
}

export function useAccountLive(on: boolean, account: string): AccountLive {
  const [identity, kickIdentity] = useLive(on, { everyMs: ACCOUNT_EVERY_MS.identity, read: () => readAccount('identity', account) });
  const [beta, kickBeta] = useLive(on, { everyMs: ACCOUNT_EVERY_MS.beta, firstReadMs: 300, read: () => readAccount('beta', account) });
  const [profile, kickProfile] = useLive(on, { everyMs: ACCOUNT_EVERY_MS.profile, firstReadMs: 300, read: () => readAccount('profile', account) });
  const [service, kickService] = useLive(on, { everyMs: ACCOUNT_EVERY_MS.service, read: () => readAccount('service', account) });
  return {
    identity,
    beta,
    profile,
    service,
    refresh: () => {
      kickIdentity();
      kickBeta();
      kickProfile();
      kickService();
    },
  };
}

/** Whether the browser says it is online, kept current. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(typeof navigator === 'undefined' || navigator.onLine !== false);
    set();
    window.addEventListener('online', set);
    window.addEventListener('offline', set);
    return () => {
      window.removeEventListener('online', set);
      window.removeEventListener('offline', set);
    };
  }, []);
  return online;
}
