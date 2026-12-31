'use client';
/**
 * The two questions of "is it still the same person?" (docs/design/SAME_PERSON.md): to you, about a device that joined your
 * account; and about someone else, before you pay them or when you say you have checked it is them.
 */
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useLocale, useT } from '@/lib/i18n/client';
import { LdSheet, LdToggleRow } from '@/components/ledger-ds';
import { BETWEEN_MS, useSheetTurn } from '@/lib/chat/sheet-turn';
import type { SamePerson } from '@/hooks/useSamePerson';
import { crashText } from '@/lib/errors/report-crash';
import { diag } from '@/lib/xmtp/diag';
import { whyNotConfirmed } from '@/lib/same-person/its-me';
import type { Status } from '@/lib/same-person/core';

export function useMoment(): (ms: number) => string {
  const locale = useLocale();
  return (ms) => { try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(ms); } catch { return new Date(ms).toLocaleString(); } };
}
const column = { display: 'flex', flexDirection: 'column', gap: 8 } as const;

/** Names of people, joined as the language does. */
export function useNames(): (names: readonly string[]) => string {
  const locale = useLocale();
  return (names) => { try { return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names); } catch { return names.join(', '); } };
}

export function MyNewDeviceSheet({ at, id, refused = false, waiting = 1, busy, onYes, onNo, onClose }: { at: number; id?: string; /** I said it is not mine and it could not be removed: straight to removing it. */ refused?: boolean; /** How many devices wait for an answer, with this one. */ waiting?: number; busy: boolean; onYes: () => void; onNo: () => void; onClose: () => void }) {
  const t = useT(), moment = useMoment();
  const [sure, setSure] = useState(refused);
  return (
    <LdSheet open title={sure ? t('It is not mine') : t('Is this new device yours?')} onClose={onClose} over>
      <div data-testid="same-person-mine">
        {sure ? <>
          <p className="ld-meta" style={{ margin: '0 0 8px' }}>{t('We remove it from your chats and tell your contacts not to trust it. If you do not know who it is, check who can use your passkey or your wallet.')}</p>
          <p className="ld-meta" style={{ margin: '0 0 16px' }}>{t('A passkey is kept by your phone or computer, for example in iCloud Keychain or Google Password Manager. Other devices signed in to the same Apple or Google account may be able to use it: check the list of devices of that account.')}</p>
        </> : <>
          {waiting > 1 ? <p className="ld-meta" style={{ margin: '0 0 8px', fontWeight: 600 }}>{t('{count} new devices are waiting for your answer. This is one of them.', { count: waiting })}</p> : null}
          <p className="ld-meta" style={{ margin: '0 0 8px' }}>{t('We noticed it on {date}. It can read what you are sent from now on.', { date: moment(at) })}</p>
          <p className="ld-meta" style={{ margin: '0 0 16px' }}>{t('If it is yours, say so from here: your contacts will see that you are still the same person.')}</p>
        </>}
        {/* Which one it is, as in «Send your chat history…» and in Linked devices of that one. What it is, nobody has told us. */}
        {id ? <p className="ld-small" style={{ margin: '0 0 16px' }}><b>{t('Device')} …{id.slice(-6)}</b><br />{t('To know which one it is, open Settings → Linked devices on that device: it shows this same number.')}</p> : null}
        <div style={column}>
          {sure ? <>
            {/* Red is never the main button (NORMA): on ink it read at 2.4 to 1. */}
            <button type="button" className="ld-btn ld-btn--secondary ld-btn--danger" style={{ height: 48 }} onClick={onNo} disabled={busy} data-testid="same-person-remove">{busy ? t('Removing…') : t('Remove it')}</button>
            <button type="button" className="ld-btn ld-btn--secondary" onClick={() => setSure(false)} disabled={busy}>{t('Back')}</button>
            {/* Also a way out while the signature is waited for, or if it cannot be given here. */}
            {busy || refused ? <button type="button" className="ld-btn ld-btn--text" onClick={onClose} data-testid="same-person-later">{t('Not now')}</button> : null}
          </> : <>
            <button type="button" className="ld-btn ld-btn--primary" onClick={onYes} disabled={busy} data-testid="same-person-yes">{t('Yes, it is mine')}</button>
            <button type="button" className="ld-btn ld-btn--secondary" onClick={() => setSure(true)} disabled={busy} data-testid="same-person-no">{t('It is not mine')}</button>
            <button type="button" className="ld-btn ld-btn--text" onClick={onClose} data-testid="same-person-later">{t('Not now')}</button>
          </>}
        </div>
      </div>
    </LdSheet>
  );
}

/** Back in the chat from the ZKPassport app (?samepassport=1): the same request, picked up again, and the proof sent. */
function PassportResume({ ready }: { ready: boolean }) {
  const t = useT();
  useEffect(() => {
    if (!ready) return;
    let url: URL;
    try { url = new URL(window.location.href); } catch { return; }
    if (url.searchParams.get('samepassport') !== '1') return;
    url.searchParams.delete('samepassport');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    void (async () => {
      const { pendingRequest, requestProof, forgetRequest } = await import('@/lib/same-person/passport');
      const { currentIds, linkPassport } = await import('@/lib/same-person/service');
      const req = pendingRequest(), ids = currentIds();
      if (!req || !ids || req.inbox !== ids.inbox || req.id !== ids.id) { forgetRequest(); return; }
      const wait = toast.loading(t('Receiving your passport proof'));
      try {
        const blob = await requestProof({ ...ids, name: 'Ledger Chat', purpose: PASSPORT_PURPOSE, phone: true, resume: req.kp, onUrl: () => {}, onPhase: () => {} });
        await linkPassport(blob);
        toast.success(t('Done. Your contacts can now recognize you with your passport.'), { id: wait });
      } catch (e) {
        toast.error(passportError(t, (e as Error)?.message), { id: wait });
      }
    })();
  }, [ready, t]);
  return null;
}

/** What the ZKPassport app shows the person: short, it travels inside the QR. */
export const PASSPORT_PURPOSE = 'Show your contacts it is still you.';
export function passportError(t: ReturnType<typeof useT>, code: string | undefined): string {
  if (code === 'REJECTED') return t('You declined in ZKPassport. Nothing was sent.');
  if (code === 'BRIDGE') return t('The connection with ZKPassport was lost. Try again.');
  if (code === 'STORAGE' || code === 'TOO_LARGE') return t('The proof could not be stored. Try again later.');
  if (code === 'NO_CHAT') return t('Open your chats first, then try again.');
  return t('ZKPassport is not available right now. Try again later.');
}

export function CheckPersonSheet({ name, status, paying, onConfirm, onCompare, onClose }: { name: string; status: Status; paying: boolean; onConfirm: (share: boolean) => void; onCompare: () => void; onClose: () => void }) {
  const t = useT(), moment = useMoment(), names = useNames();
  const [share, setShare] = useState(true);
  return (
    <LdSheet open title={paying ? t('Before you pay: is it {name}?', { name }) : t('Is it still {name}?', { name })} onClose={onClose}>
      <div data-testid="same-person-check">
        <p className="ld-meta" style={{ margin: '0 0 8px' }}>{status.state === 'denied'
          ? t('Another device of {name} says that the new one is not theirs. Someone may be using their account.', { name })
          : status.otherDoc ? t('{name} writes from a new device and proved a passport, but not one they had shown before. It may be a renewed passport, or someone else.', { name })
          : status.state === 'waiting' ? t('{people} have confirmed it. We wait until {date} in case {name} objects from another device.', { people: names(status.by ?? []), name, date: moment(status.until ?? 0) })
          : t('{name} writes from a new device and nobody has confirmed it is them. It may be a new phone, or someone using their account.', { name })}</p>
        <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t('Talk to them in person or on a video call, and ask something only they know. Do not check it by writing here.')}</p>
        <LdToggleRow title={t('Tell our contacts in common')} subtitle={t('People who know you both can see that you checked it.')} checked={share} onChange={setShare} />
        <div style={{ ...column, marginTop: 12 }}>
          <button type="button" className="ld-btn ld-btn--primary" onClick={() => onConfirm(share)} data-testid="same-person-confirm">{t('I have checked: it is them')}</button>
          <button type="button" className="ld-btn ld-btn--secondary" onClick={onCompare}>{t('Compare numbers')}</button>
          <button type="button" className="ld-btn ld-btn--text" onClick={onClose}>{t('Not now')}</button>
        </div>
      </div>
    </LdSheet>
  );
}

/**
 * One device at a time. The one on the screen stays until it is answered: a slower list never changes it for another under the
 * finger. And the next one waits a moment, so that a double tap on «Yes, it is mine» does not let in two (sheet-turn.ts).
 */
function useOneAsk(asks: SamePerson['mine']['asks']): SamePerson['mine']['asks'][number] | null {
  const [id, setId] = useState<string | null>(null);
  const shown = asks.find((a) => a.id === id) ?? null, here = !!shown, next = asks[0]?.id ?? null;
  useEffect(() => {
    if (here || next === id) return;
    if (!id || !next) { setId(next); return; }
    const t = setTimeout(() => setId(next), BETWEEN_MS);
    return () => clearTimeout(t);
  }, [here, id, next]);
  return shown;
}

/** Everything of this that floats over the chat. `unlock`: asks for Face ID where the account has a passkey. */
export function SamePersonLayer({ person, nameOf, asking, onAsked, onCompare, unlock }: {
  person: SamePerson;
  nameOf: (address: string) => string;
  /** The person you pressed "check" about, in the chat. */
  asking: string | null;
  onAsked: () => void;
  onCompare: () => void;
  unlock: () => Promise<unknown>;
}) {
  const t = useT();
  /** The device whose answer is on its way: the buttons of another one are not off because of it. */
  const [busy, setBusy] = useState<string | null>(null);
  const going = useRef(new Set<string>());
  const ask = useOneAsk(person.mine.asks);
  const who = person.held ?? asking;
  const close = () => { person.release(); onAsked(); };
  const checking = !!who && !!person.status && person.status.state !== 'same';
  const myTurn = useSheetTurn('is-this-device-mine', person.mine.asks.length > 0 && !checking);

  const answer = async (yes: boolean) => {
    // Two taps before the buttons go off would ask for Face ID, or for the signature, twice.
    if (!ask || going.current.has(ask.id)) return;
    going.current.add(ask.id);
    setBusy(ask.id);
    try {
      if (yes) await unlock();
      await person.answer(ask.id, yes);
      toast.success(yes ? t('Done. Your contacts will see that it is still you.') : t('Removed. Your contacts are told not to trust it.'));
    } catch (e) {
      // Seen on this device with /chat?debug=delivery, and sent to nobody: the photo of 31 Dec 2026 did not say what had failed.
      diag('same_person_not_answered', { yes, why: crashText('', e) });
      toast.error(yes ? whyNotConfirmed(t, e) : t('Your contacts are told not to trust it, but it is still in your account. Remove it again and sign.'));
    } finally { going.current.delete(ask.id); setBusy((b) => (b === ask.id ? null : b)); }
  };

  const resume = <PassportResume ready={person.ready} />;
  if (who && person.status && person.status.state !== 'same') {
    return <>{resume}<CheckPersonSheet name={nameOf(who)} status={person.status} paying={!!person.held} onClose={close} onCompare={() => { close(); onCompare(); }}
      onConfirm={(share) => { void person.confirm(who, share).then(() => { onAsked(); toast.success(t('Noted: {name} is the same person.', { name: nameOf(who) })); }); }} /></>;
  }
  return <>{resume}{ask && myTurn ? <MyNewDeviceSheet key={ask.id} id={ask.id} at={ask.at} refused={ask.refused} waiting={person.mine.asks.length} busy={busy === ask.id} onYes={() => void answer(true)} onNo={() => void answer(false)} onClose={() => person.later(ask.id)} /> : null}</>;
}
