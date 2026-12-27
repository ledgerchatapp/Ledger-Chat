'use client';
/**
 * Share a contact (design 099, wave 106, 27 Dec 2026): from the attach sheet, «Contact».
 *
 * You write the exact @username of the person you want to share. This device looks it up once (the
 * same exact lookup as a new chat, 054) and sends only that username (lib/chat/contact-card.ts):
 * never their address, never the name you gave them, never a verified mark.
 *
 * Not from the ficha: picking from your contacts. The app does not know the usernames of your
 * contacts, and there is no lookup from an address to a username on purpose (nobody can walk the
 * directory), so the person writes the username they know.
 */
import React, { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { LdButton, LdNote, LdSheet } from '@/components/ledger-ds';
import { encodeContactCard, type FoundContact } from '@/lib/chat/contact-card';
import { canonicalUsername, usernameProblem } from '@/lib/chat/usernames';
import { lookupUsername } from '@/lib/chat/useUsername';
import { useT } from '@/lib/i18n/client';

/** Why nothing was sent, as a key and its values; null when the message went. */
export type ShareProblem = readonly [key: string, values?: Record<string, string>];

/**
 * The steps of sharing, without the screen: check the name, look it up, send. Each failure says
 * whether anything was sent (it never is).
 */
export async function shareContact(
  input: string,
  deps: { online: boolean; lookup: (u: string) => Promise<FoundContact | null>; send: (message: string) => Promise<boolean> },
): Promise<ShareProblem | null> {
  const username = canonicalUsername(input);
  if (!username) return ["Write the username."];
  const message = encodeContactCard(username);
  if (usernameProblem(username) !== null || !message) return ["That is not a username. Usernames look like @marina or @marina.01."];
  if (!deps.online) return ["You are offline. Nothing was sent."];
  let found: FoundContact | null;
  try {
    found = await deps.lookup(username);
  } catch (e) {
    const why = e instanceof Error && e.message === 'Too many searches. Wait a minute.' ? e.message : 'Search is unavailable right now.';
    return ["{why} Nothing was sent.", { why }];
  }
  if (!found) return ["Nobody has the username @{username}. Nothing was sent.", { username }];
  const ok = await deps.send(message).catch(() => false);
  return ok ? null : ["Nothing was sent."];
}

export function ShareContactSheet({ open, peerName, onSend, onClose, lookup = lookupUsername }: {
  open: boolean;
  /** In a direct chat, who receives it. */
  peerName?: string;
  onSend: (message: string) => Promise<boolean>;
  onClose: () => void;
  lookup?: (username: string) => Promise<FoundContact | null>;
}) {
  const t = useT();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ShareProblem | null>(null);
  useEffect(() => { if (open) { setValue(''); setBusy(false); setProblem(null); } }, [open]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const result = await shareContact(value, { online, lookup, send: onSend });
    setBusy(false);
    if (result) { setProblem(result); return; }
    onClose();
  };

  const inputId = 'ld-share-contact-username';
  const why = problem ? (problem[1]?.why ? { ...problem[1], why: t(problem[1].why) } : problem[1]) : undefined;
  return (
    <LdSheet open={open} title={t("Share a contact")} onClose={onClose}>
      <form className="flex flex-col gap-3" data-testid="share-contact-sheet" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div>
          <label htmlFor={inputId} className="ld-label block" style={{ margin: '0 4px 6px' }}>{t("Username")}</label>
          <input
            id={inputId}
            type="text"
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            maxLength={40}
            onChange={(e) => { setValue(e.target.value); if (problem) setProblem(null); }}
            placeholder="@username"
            aria-invalid={!!problem}
            aria-describedby={problem ? `${inputId}-problem` : `${inputId}-help`}
            className="w-full h-12 px-4 rounded-[10px] text-[15px] text-[var(--ld-ink)] bg-[var(--ld-surface)] border border-[var(--ld-line)] focus:outline focus:outline-2 focus:outline-[var(--ld-ink)]"
          />
          {problem ? (
            <p id={`${inputId}-problem`} className="ld-small flex items-center gap-1.5" role="alert" style={{ margin: '6px 4px 0', color: 'var(--ld-danger)' }}>
              <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />{t(problem[0], why)}
            </p>
          ) : (
            <p id={`${inputId}-help`} className="ld-small" style={{ margin: '6px 4px 0' }}>{t("The exact username, as they gave it to you.")}</p>
          )}
        </div>
        <LdNote icon="alert">
          {peerName ? t("Only the username is shared, not their address or the name you gave them. {name} will have to send a request.", { name: peerName }) : t("Only the username is shared, not their address or the name you gave them. Whoever opens it will have to send a request.")}
        </LdNote>
        <button type="submit" className="ld-btn ld-btn--primary" disabled={busy || !value.trim()} aria-busy={busy || undefined} data-testid="share-contact-send">
          {busy ? t("Checking…") : t("Share")}
        </button>
        <LdButton variant="text" onClick={onClose}>{t("Cancel")}</LdButton>
      </form>
    </LdSheet>
  );
}

export default ShareContactSheet;
