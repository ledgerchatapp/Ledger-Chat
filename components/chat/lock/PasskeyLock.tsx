'use client';

/**
 * Design 214, form A (27 Dec 2026): the app lock with the account's passkey. The rules are in
 * lib/security/app-lock.ts: a curtain on this device, nothing sent anywhere, no PRF, no passkey.ts.
 *
 * It covers the chat (the chat stays mounted underneath, so nothing reloads) when Ledger Chat opens
 * and when the person comes back after the chosen time. «Unlock» asks the system for the passkey;
 * the system shows face, fingerprint or the device code. There is no «Skip». If this browser cannot
 * ask at all, the lock cannot protect anything here: it opens and says so, as the PIN lock does when
 * the account has no PIN. Turning the switch on does not lock at once: it applies the next time.
 */
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { LedgerChatLogo } from '@/components/shared/LedgerChatLogo';
import { LdNote } from '@/components/ledger-ds';
import { OnPage } from '@/components/ui/OnPage';
import { useT } from '@/lib/i18n/client';
import { confirmWithPasskey, shouldLockOnReturn, type UnlockResult } from '@/lib/security/app-lock';

export const PASSKEY_LOCK_NOTE = 'If your passkey is not on this device, turn the lock off from another of your devices in Settings › Security.';

export function PasskeyLock({ on, ready, after, unlock = () => confirmWithPasskey(), startLocked }: {
  /** The switch is on and this browser can do it (passkeyLockOn). */
  on: boolean;
  /** The account's settings have loaded: only then does opening the app lock it. */
  ready: boolean;
  /** app_lock_after. */
  after: unknown;
  unlock?: () => Promise<UnlockResult>;
  /** Harness only. */
  startLocked?: boolean;
}) {
  const tr = useT();
  const [locked, setLocked] = useState(!!startLocked);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UnlockResult | null>(null);
  const opened = useRef(false);
  const hiddenAt = useRef<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Opening Ledger Chat: once the settings are known.
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    if (on) setLocked(true);
  }, [ready, on]);

  // The switch turned off: nothing to cover.
  useEffect(() => { if (!on && !startLocked) setLocked(false); }, [on, startLocked]);

  // Coming back after the chosen time (lib/security/app-lock.ts).
  useEffect(() => {
    if (!on) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') { hiddenAt.current = Date.now(); return; }
      if (shouldLockOnReturn(after, hiddenAt.current, Date.now())) { setResult(null); setLocked(true); }
      hiddenAt.current = null;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [on, after]);

  useEffect(() => { if (locked) button.current?.focus(); }, [locked]);

  if (!locked) return null;

  const tryUnlock = async () => {
    if (busy) return;
    setBusy(true);
    const r = await unlock().catch((): UnlockResult => 'error');
    setBusy(false);
    setResult(r);
    if (r === 'ok') { setLocked(false); setResult(null); return; }
    if (r === 'unavailable') {
      setLocked(false);
      toast.warning(tr('This browser cannot ask for your passkey'), {
        description: tr('So the lock cannot cover Ledger Chat here, and it opened. You can turn the lock off in Settings › Security.'),
        duration: 9000,
      });
    }
  };

  return (
    // On the page itself: inside the chat, whatever was open on the page (a photo, a sheet, a story) stayed over the curtain (1 Jan 2027).
    <OnPage>
    <div
      className="fixed inset-0 flex flex-col items-center justify-center px-6"
      style={{ zIndex: 300000, background: 'var(--ld-canvas)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="passkey-lock-title"
      data-testid="passkey-lock"
    >
      <div className="w-full max-w-[400px] flex flex-col items-center text-center gap-4">
        <LedgerChatLogo variant="mark" size={56} />
        <h1 id="passkey-lock-title" className="ld-title">{tr('Ledger Chat is locked')}</h1>
        <p className="ld-meta">{tr('Confirm it is you with your passkey. Your system asks for your face, your fingerprint or the device code.')}</p>
        <button ref={button} type="button" className="ld-btn ld-btn--primary" onClick={() => void tryUnlock()} disabled={busy} aria-busy={busy}>
          {busy ? tr('Waiting for your passkey') : tr('Unlock')}
        </button>
        {(result === 'cancelled' || result === 'error') && (
          <p className="ld-small" role="status" data-testid="passkey-lock-result">
            {tr(result === 'cancelled' ? 'Not unlocked. You can try again.' : 'Your passkey could not be checked. Try again.')}
          </p>
        )}
        <LdNote icon="alert">{tr(PASSKEY_LOCK_NOTE)}</LdNote>
      </div>
    </div>
    </OnPage>
  );
}

export default PasskeyLock;
