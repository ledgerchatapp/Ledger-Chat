'use client';
/**
 * ContactCard — a contact shared in a chat (design 099, wave 106, 27 Dec 2026).
 *
 * The message carries only a username (lib/chat/contact-card.ts). The name on the card is what the
 * reader's own exact lookup returns, never what the message says, and there is no verified mark
 * (decision of 27 Dec 2026, docs/plan/DECISIONES_2026-12-27.md). The button asks the chat to open the
 * chat with that person by the same path as typing their @username (054): a request when they are
 * new, the chat when you already have one, nothing when it is you.
 *
 * States: looking (a still grey block), found, the username no longer exists, no connection (looked
 * up again when the connection is back) and a lookup that failed (with Try again).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, UserRound } from 'lucide-react';
import { LdButton, LdStatus } from '@/components/ledger-ds';
import {
  CONTACT_OPEN_EVENT,
  contactCardState,
  contactInitials,
  lookupContactOnce,
  type ContactCard as Card,
  type ContactRelation,
  type FoundContact,
} from '@/lib/chat/contact-card';
import { lookupUsername } from '@/lib/chat/useUsername';
import { useT } from '@/lib/i18n/client';

const isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

export function ContactCard({ card, isMe, peerName, relationOf, lookup = lookupUsername }: {
  card: Card;
  isMe: boolean;
  /** In a direct chat, the person you sent it to: the note under your own card names them. */
  peerName?: string;
  relationOf?: (address: string) => ContactRelation;
  /** The exact lookup; the harness passes its own so it needs no network. */
  lookup?: (username: string) => Promise<FoundContact | null>;
}) {
  const t = useT();
  const [found, setFound] = useState<FoundContact | null | undefined>(undefined);
  const [error, setError] = useState<unknown>(undefined);
  const [online, setOnline] = useState(isOnline);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFound(undefined);
    setError(undefined);
    if (!isOnline()) { setOnline(false); return; }
    lookupContactOnce(card.u, lookup)
      .then((r) => { if (alive) setFound(r); })
      .catch((e) => { if (alive) { setError(e ?? new Error('lookup')); setOnline(isOnline()); } });
    return () => { alive = false; };
  }, [card.u, lookup, attempt]);

  useEffect(() => {
    const up = () => { setOnline(true); setAttempt((n) => n + 1); };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  const state = contactCardState(card, found, error, online, relationOf);
  const open = useCallback(() => {
    window.dispatchEvent(new CustomEvent(CONTACT_OPEN_EVENT, { detail: { username: card.u } }));
  }, [card.u]);

  const handle = `@${card.u}`;
  const title = state.kind === 'found' ? state.name : handle;
  const radius = isMe ? '16px 16px 6px 16px' : '16px 16px 16px 6px';

  return (
    <div className="flex flex-col gap-2" style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }} data-testid="contact-card" data-state={state.kind}>
      <div className="ld-card ld-card--pad" style={{ width: 260, maxWidth: '100%', boxSizing: 'border-box', borderRadius: radius }}>
        <p className="ld-label" style={{ margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: 6 }}>
          <UserRound size={14} strokeWidth={2} aria-hidden="true" />{t("Contact")}
        </p>
        {state.kind === 'looking' ? (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }} role="status">
            <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 20, background: 'var(--ld-subtle)', flex: 'none' }} />
            <span aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <span style={{ height: 14, width: '70%', borderRadius: 6, background: 'var(--ld-subtle)' }} />
              <span style={{ height: 12, width: '45%', borderRadius: 6, background: 'var(--ld-subtle)' }} />
            </span>
            <span className="sr-only">{t("Looking up {handle}", { handle })}</span>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span
              aria-hidden="true"
              className="ld-meta"
              style={{ width: 40, height: 40, borderRadius: 20, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ld-subtle)', color: 'var(--ld-text-2)', fontWeight: 600 }}
            >
              {contactInitials(title)}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="ld-body" style={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{title}</span>
              {state.kind === 'found' ? <span className="ld-meta" style={{ display: 'block', overflowWrap: 'anywhere' }}>{handle}</span> : null}
            </span>
          </div>
        )}

        {state.kind === 'found' && state.moved ? (
          <p className="ld-small" role="note" style={{ margin: '10px 0 0', display: 'flex', gap: 6, color: 'var(--ld-warn)' }}>
            <AlertTriangle size={14} strokeWidth={2} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
            <span>{t("@{username} is not the account it was the last time you looked. Make sure it is the same person before you write.", { username: card.u })}</span>
          </p>
        ) : null}

        <div style={{ marginTop: 10 }}>
          {state.kind === 'found' && state.relation === 'self' ? (
            <LdStatus kind="muted">{t("This is you")}</LdStatus>
          ) : state.kind === 'found' ? (
            <LdButton variant="secondary" compact onClick={open} style={{ width: '100%' }} data-testid="contact-card-open">
              {state.relation === 'contact' ? t("Message") : t("Send a request")}
            </LdButton>
          ) : state.kind === 'gone' ? (
            <LdStatus kind="danger">{t("This username no longer exists")}</LdStatus>
          ) : state.kind === 'offline' ? (
            <LdStatus kind="muted">{t("No connection")}</LdStatus>
          ) : state.kind === 'error' ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <LdStatus kind="warn">{t("Could not look it up right now")}</LdStatus>
              <LdButton variant="text" compact onClick={() => setAttempt((n) => n + 1)}>
                <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />{t("Try again")}
              </LdButton>
            </div>
          ) : null}
        </div>
      </div>
      {isMe ? (
        <div className="ld-note" style={{ maxWidth: 300 }}>
          <span style={{ flex: 'none', marginTop: 2 }}><UserRound size={16} strokeWidth={2} aria-hidden="true" /></span>
          <span>{peerName ? t("Only the username is shared. {name} will have to send a request.", { name: peerName }) : t("Only the username is shared. Whoever opens it will have to send a request.")}</span>
        </div>
      ) : null}
    </div>
  );
}

export default ContactCard;
