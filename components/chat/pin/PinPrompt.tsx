'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, LoaderCircle, Lock } from 'lucide-react';
import s from './PinPrompt.module.css';
import { useT } from '@/lib/i18n/client';
import { askRemoval, pinState, type PinRemoved, type RemovalAsk } from '@/lib/auth/pin-client';

/**
 * PinPrompt — asks for the six digit PIN and checks it with the server.
 *
 * Every lock in Ledger Chat goes through this one component and the same
 * endpoint, /api/auth/enclave-pin, which hashes with Argon2id and enforces
 * the attempt limit. Nothing here compares a PIN in the browser: an earlier
 * version accepted any key press on the lock screen, and locked chats
 * accepted the fixed PINs 0000 and 1234.
 *
 * Session ended (design 023, 15 Dec 2026): when the server answers 401 there is no session to check
 * a PIN against, so the prompt becomes "Sign in again": what happened, that the chats are still in
 * the encrypted inbox, and one action. No keypad: digits typed then could only fail again.
 *
 * 31 Dec 2026, a lock with no way out. The server answers 401 to a wrong PIN too, and says how many attempts are left: one wrong
 * digit read as an ended session. Whether there is a PIN is asked on opening, and not after six digits nobody has. And a forgotten
 * PIN is taken away by the account itself, with its passkey (`recover`, lib/auth/pin-client.ts).
 */

type Phase = 'idle' | 'checking' | 'wrong' | 'blocked' | 'nopin' | 'nosession' | 'error' | 'forgot';

export interface PinPromptProps {
  /** "screen" fills its container; "overlay" floats over the page. */
  variant?: 'screen' | 'overlay';
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
  /** Called when the account has no PIN (404 / needsPinSetup). Takes precedence over the built-in message. */
  onNeedsSetup?: () => void;
  /** Called by the "Create PIN" button shown when the account has no PIN and onNeedsSetup is not provided. */
  onCreatePin?: () => void;
  /** Takes a forgotten PIN away, with the passkey of the account. Null: not on this device, and it says where. Left out: no such way here. */
  recover?: ((ask: RemovalAsk) => Promise<PinRemoved>) | null;
}

const LENGTH = 6;
const NO_PIN_MESSAGE = 'No PIN is set for this account. Create one to continue.';

export function PinPrompt({
  variant = 'overlay',
  title = 'Enter your PIN',
  subtitle = 'Your six digit Ledger Chat PIN.',
  onUnlock,
  onCancel,
  onNeedsSetup,
  onCreatePin,
  recover,
}: PinPromptProps) {
  const t = useT();
  const [digits, setDigits] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = phase === 'checking';

  // The current digits, readable synchronously. Verification must not run
  // inside a state updater: React may call updaters twice in development.
  const digitsRef = useRef('');
  const setBoth = useCallback((value: string) => {
    digitsRef.current = value;
    setDigits(value);
  }, []);

  const noPinHere = useCallback(() => {
    setPhase('nopin');
    setMessage(t(NO_PIN_MESSAGE));
    onNeedsSetup?.();
  }, [t, onNeedsSetup]);
  const sessionEnded = useCallback(() => {
    setPhase('nosession');
    setMessage(t("For your security, the session in this browser has ended. Your chats stay in your encrypted inbox."));
  }, [t]);
  // Asked once, on opening. If nobody answers, the keypad is there and the PIN will say.
  const opening = useRef({ noPinHere, sessionEnded });
  opening.current = { noPinHere, sessionEnded };
  useEffect(() => {
    let here = true;
    void pinState().then((is) => {
      if (!here) return;
      if (is === 'none') opening.current.noPinHere();
      else if (is === 'nosession') opening.current.sessionEnded();
    });
    return () => { here = false; };
  }, []);

  const verify = useCallback(
    async (pin: string) => {
      setPhase('checking');
      setMessage(t("Checking"));
      try {
        const res = await fetch('/api/auth/enclave-pin', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          setPhase('idle');
          setMessage('');
          onUnlock();
          return;
        }
        digitsRef.current = '';
        setDigits('');
        setShakeKey((k) => k + 1);
        if (res.status === 401 && typeof data?.attemptsRemaining !== 'number') {
          sessionEnded();
        } else if (data?.needsPinSetup) {
          noPinHere();
        } else if (res.status === 429 || data?.blocked) {
          setPhase('blocked');
          setMessage(t("Too many attempts. Try again in a few minutes."));
        } else if (typeof data?.attemptsRemaining === 'number') {
          setPhase('wrong');
          setMessage(
            data.attemptsRemaining === 1
              ? t("Incorrect PIN. 1 attempt left before a short lockout.")
              : t("Incorrect PIN. {attemptsRemaining} attempts left.", { attemptsRemaining: data.attemptsRemaining }),
          );
        } else {
          // The server could not look: it is not the person's mistake.
          setPhase('error');
          setMessage(t("Your PIN could not be checked. Try again in a minute."));
        }
      } catch {
        digitsRef.current = '';
        setDigits('');
        setPhase('error');
        setMessage(t("Could not reach the server. Check your connection and try again."));
      }
    },
    [onUnlock, noPinHere, sessionEnded, t],
  );

  // Forgotten: what is signed is asked for now, so that the passkey is asked for right after the tap.
  const removal = useRef<RemovalAsk | null>(null);
  const [removing, setRemoving] = useState(false);
  const forgot = useCallback(() => {
    setBoth('');
    setPhase('forgot');
    setMessage('');
    if (recover) void askRemoval().then((a) => { removal.current = a; });
  }, [recover, setBoth]);
  const takeAway = useCallback(async () => {
    if (!recover || removing) return;
    setRemoving(true);
    setMessage('');
    const ask = removal.current ?? (await askRemoval());
    const done = ask ? await recover(ask).catch((): PinRemoved => 'failed') : 'failed';
    setRemoving(false);
    if (done === 'ok') { noPinHere(); return; }
    setMessage(done === 'cancelled' ? t("Your PIN is still there. You can try again.") : t("Your PIN could not be removed. Check your connection and try again."));
    void askRemoval().then((a) => { removal.current = a; }); // each one works once
  }, [recover, removing, noPinHere, t]);

  const push = useCallback(
    (d: string) => {
      if (busy || phase === 'blocked' || phase === 'nopin' || phase === 'nosession') return;
      if (phase === 'forgot') return;
      const prev = digitsRef.current;
      if (prev.length >= LENGTH) return;
      const next = (prev + d).slice(0, LENGTH);
      setBoth(next);
      if (phase === 'wrong' || phase === 'error') {
        setPhase('idle');
        setMessage('');
      }
      if (next.length === LENGTH) void verify(next);
    },
    [busy, phase, verify, setBoth],
  );

  const back = useCallback(() => {
    if (busy) return;
    setBoth(digitsRef.current.slice(0, -1));
  }, [busy, setBoth]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        push(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        back();
      } else if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [push, back, onCancel]);

  const noPin = phase === 'nopin';
  const noSession = phase === 'nosession';
  // An ended session is not the person's mistake: it reads in the normal text colour, not as an error.
  const isError = phase === 'wrong' || phase === 'blocked' || phase === 'error';
  const lost = phase === 'forgot';
  const keypad = !noPin && !noSession && !lost;

  const body = (
    <div className={s.card}>
      <span className={s.icon} aria-hidden="true">
        <Lock size={22} strokeWidth={1.9} />
      </span>
      <h2 className={s.title}>{noSession ? t("Sign in again") : lost ? t("Forgot your PIN?") : title}</h2>
      {noSession ? null : <p className={s.subtitle}>{!lost ? subtitle : recover ? t("Confirm it is you with your passkey and your PIN is removed. Then you can choose another one.") : t("Your PIN is removed with the passkey of your account. Open Ledger Chat on the device that has it, open a locked chat and choose «Forgot your PIN?».")}</p>}

      {keypad && (
        <div key={shakeKey} className={`${s.dots} ${shakeKey ? s.shake : ''}`} aria-hidden="true">
          {Array.from({ length: LENGTH }).map((_, i) => (
            <span key={i} className={`${s.dot} ${i < digits.length ? s.dotFilled : ''}`} />
          ))}
        </div>
      )}

      <p className={`${s.message} ${isError ? s.error : ''} ${noSession ? s.explain : ''}`} role="status" aria-live="polite">
        {busy ? (
          <LoaderCircle size={16} strokeWidth={2} className={s.spin} aria-label={t("Checking")} />
        ) : (
          message
        )}
      </p>

      {/* A real input so phones show the number pad and screen readers can enter the PIN. */}
      {keypad && <input
        ref={inputRef}
        className={s.hiddenInput}
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={t("PIN")}
        value={digits}
        onChange={(e) => {
          const only = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
          if (only.length > digits.length) {
            for (const ch of only.slice(digits.length)) push(ch);
          } else {
            setBoth(only);
          }
        }}
      />}

      {keypad && <div className={s.pad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={s.key} onClick={() => push(d)} disabled={busy || phase === 'blocked'}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" className={s.key} onClick={() => push('0')} disabled={busy || phase === 'blocked'}>
          0
        </button>
        <button
          type="button"
          className={`${s.key} ${s.keyGhost}`}
          onClick={back}
          disabled={busy || digits.length === 0}
          aria-label={t("Delete last digit")}
        >
          <Delete size={22} strokeWidth={1.8} />
        </button>
      </div>}

      <div className={`${s.footer} ${noSession || lost ? s.footerStack : ''}`}>
        {noSession && (
          <a className={`ld-btn ld-btn--primary ${s.primaryLink}`} href="/connect?redirect=%2Fchat" data-testid="pin-sign-in-again">
            {t("Sign in again")}
          </a>
        )}
        {phase === 'nopin' && !onNeedsSetup && onCreatePin && (
          <button type="button" className={s.textButton} onClick={onCreatePin}>
            {t("Create PIN")}
          </button>
        )}
        {lost && recover && (
          <button type="button" className={`ld-btn ld-btn--primary ${s.primaryLink}`} onClick={() => void takeAway()} disabled={removing} aria-busy={removing} data-testid="pin-remove">
            {removing ? t("Waiting for your passkey") : t("Remove my PIN")}
          </button>
        )}
        {lost && (
          <button type="button" className={s.textButton} onClick={() => { setPhase('idle'); setMessage(''); }} disabled={removing}>
            {t("Back")}
          </button>
        )}
        {keypad && recover !== undefined && (
          <button type="button" className={s.textButton} onClick={forgot} disabled={busy} data-testid="pin-forgot">
            {t("Forgot your PIN?")}
          </button>
        )}
        {onCancel && !lost && (
          <button type="button" className={s.textButton} onClick={onCancel}>
            {t("Cancel")}
          </button>
        )}
      </div>
    </div>
  );

  if (variant === 'screen') {
    return <div data-lg-secret="" data-glass-skip="" className={`${s.wrap} ${s.screen}`}>{body}</div>;
  }
  return (
    <div
      // Never drawn by the glass kit, nor into the picture another glass takes of the page (lib/ui/glass-hosts.ts).
      data-lg-secret=""
      data-glass-skip=""
      className={`${s.wrap} ${s.overlay}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onCancel) onCancel();
      }}
    >
      {body}
    </div>
  );
}

export default PinPrompt;
