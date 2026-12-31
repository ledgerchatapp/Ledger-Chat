'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, LoaderCircle, Lock } from 'lucide-react';
import s from './PinPrompt.module.css';
import { useT } from '@/lib/i18n/client';
import { createPin } from '@/lib/auth/pin-client';

/**
 * PinCreate — chooses the six digit PIN of the account, written twice (31 Dec 2026).
 *
 * «Lock chat with PIN» could be turned on by an account with no PIN, and since 11 Nov 2026 there was nowhere to create one: the
 * chat closed, asked for a PIN that did not exist, and its switch was inside. A lock is put on only after this has said that the
 * server has the PIN (components/chat/ContactInfoPanel.tsx).
 */
const LENGTH = 6;

export function PinCreate({ title, subtitle, onCreated, onExists, onCancel }: {
  title: string;
  subtitle: string;
  /** The server has it. */
  onCreated: () => void;
  /** Another device of this person gave the account a PIN meanwhile: that one is asked for. */
  onExists: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [digits, setDigits] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const typed = useRef('');
  const field = useRef<HTMLInputElement>(null);
  const put = useCallback((v: string) => { typed.current = v; setDigits(v); }, []);
  const say = useCallback((text: string, error = false) => { setMessage(text); setIsError(error); }, []);

  const whole = useCallback(async (pin: string) => {
    put('');
    if (first === null) { setFirst(pin); say(''); return; }
    if (pin !== first) { setFirst(null); say(t("The two PINs are not the same. Choose it again."), true); return; }
    setSaving(true);
    say('');
    const saved = await createPin(pin);
    setSaving(false);
    if (saved === 'ok') { onCreated(); return; }
    if (saved === 'exists') { onExists(); return; }
    setFirst(null);
    say(saved === 'nosession' ? t("Your session has ended. Sign in again to create a PIN.") : t("Your PIN was not saved, so the chat is not locked. Try again."), true);
  }, [first, onCreated, onExists, put, say, t]);

  const push = useCallback((d: string) => {
    if (saving || typed.current.length >= LENGTH) return;
    const next = typed.current + d;
    put(next);
    if (next.length === LENGTH) void whole(next);
  }, [saving, put, whole]);
  const back = useCallback(() => { if (!saving) put(typed.current.slice(0, -1)); }, [saving, put]);

  useEffect(() => { field.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); push(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key === 'Escape' && !saving) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [push, back, onCancel, saving]);

  return (
    <div
      data-lg-secret=""
      data-glass-skip=""
      className={`${s.wrap} ${s.overlay}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="pin-create"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onCancel(); }}
    >
      <div className={s.card}>
        <span className={s.icon} aria-hidden="true"><Lock size={22} strokeWidth={1.9} /></span>
        <h2 className={s.title}>{first === null ? title : t("Confirm your PIN")}</h2>
        <p className={s.subtitle}>{first === null ? subtitle : t("Write the same six digits again.")}</p>
        <div className={s.dots} aria-hidden="true">
          {Array.from({ length: LENGTH }).map((_, i) => <span key={i} className={`${s.dot} ${i < digits.length ? s.dotFilled : ''}`} />)}
        </div>
        <p className={`${s.message} ${isError ? s.error : ''}`} role="status" aria-live="polite">
          {saving ? <LoaderCircle size={16} strokeWidth={2} className={s.spin} aria-label={t("Saving")} /> : message}
        </p>
        <input
          ref={field}
          className={s.hiddenInput}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          aria-label={first === null ? title : t("Confirm your PIN")}
          value={digits}
          onChange={(e) => {
            const only = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
            if (only.length > digits.length) for (const ch of only.slice(digits.length)) push(ch);
            else put(only);
          }}
        />
        <div className={s.pad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" className={s.key} onClick={() => push(d)} disabled={saving}>{d}</button>)}
          <span />
          <button type="button" className={s.key} onClick={() => push('0')} disabled={saving}>0</button>
          <button type="button" className={`${s.key} ${s.keyGhost}`} onClick={back} disabled={saving || digits.length === 0} aria-label={t("Delete last digit")}>
            <Delete size={22} strokeWidth={1.8} />
          </button>
        </div>
        <div className={s.footer}>
          <button type="button" className={s.textButton} onClick={onCancel} disabled={saving}>{t("Cancel")}</button>
        </div>
      </div>
    </div>
  );
}

export default PinCreate;
