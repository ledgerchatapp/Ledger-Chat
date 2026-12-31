'use client';
/**
 * /nearby: messages by Bluetooth, with no Wi-Fi and no data (docs/protocol/NEARBY_SPEC.md). It does not need the message
 * network, nor our server, nor the rest of the chat: what it shows is on this phone, so it opens in airplane mode. For that the
 * service worker keeps this page and the files it names (public/sw.js, NEARBY): nothing here is downloaded when it is needed.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LdBar, LdButton, LdCard, LdHeader, LdNote, LdRow, LdSection, LdStatus, LdWarn } from '@/components/ledger-ds';
import { PasskeyLock } from '@/components/chat/lock/PasskeyLock';
import { useT } from '@/lib/i18n/client';
import type { Translate } from '@/lib/i18n/runtime';
import { useLedgerSettings } from '@/lib/hooks/useLedgerSettings';
import { passkeyLockAvailable, passkeyLockOn } from '@/lib/security/app-lock';
import { pinLockEnabled } from '@/lib/auth/pin-lock';
import { chatIsLocked } from '@/lib/chat/chat-lock';
import { appHasNear } from '@/lib/edition/play';
import { TURN_ON, bridge, type AppState } from '@/lib/nearby/bridge';
import type { Contact, NearMessage } from '@/lib/nearby/store';
import { wordsOf } from '@/lib/nearby/mark';
import { leaveParked, localOutbox, park } from '@/lib/chat/outbox';
import { newOptimisticId } from '@/lib/chat/optimistic-send';
import { near as nearNow, sendNear } from '@/lib/nearby/live';
import { useNear } from './useNear';

const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const nameOf = (c: Pick<Contact, 'name' | 'peer'>): string => c.name || shortAddress(c.peer);
/** A chat with its own PIN is not opened from here, nor any where the whole app has one that has not been given: the chat asks for them. */
const pinned = (peer: string): boolean => {
  try { return chatIsLocked(peer) || (pinLockEnabled() && sessionStorage.getItem('__enclave_clearance_v2__') !== 'granted'); } catch { return true; }
};

/** What stops it, said whole. Null when nothing does. */
export function whyNot(s: AppState, tr: Translate): string | null {
  if (!s.on || s.why === 'ok' || s.why === 'starting' || s.why === 'busy') return null;
  if (s.why === 'permission') return tr('Ledger Chat needs the Bluetooth permission again.');
  if (s.why === 'none') return tr('This phone cannot use nearby messages.');
  return tr('Bluetooth is off. Turn it on to send and receive.');
}
/** The line under the title. */
export function stateText(s: AppState, tr: Translate): string {
  if (!s.on) return tr('Nearby is off');
  if (whyNot(s, tr)) return tr('No Bluetooth');
  if (s.why !== 'ok') return tr('Starting Bluetooth…');
  return s.near === 0 ? tr('Looking for phones with Ledger Chat') : s.near === 1 ? tr('1 phone near you') : tr('{count} phones near you', { count: s.near });
}

export interface NearbyViewProps {
  app: boolean;
  state: AppState;
  contacts: Contact[];
  open: Contact | null;
  thread: NearMessage[];
  locked?: boolean;
  onOpen: (peer: string | null) => void;
  onBack: () => void;
  onSend: (text: string) => Promise<string | null>;
  onOff: () => void;
}

/** The screen without what is behind it, so that it can be drawn and tested in each state. */
export function NearbyView(p: NearbyViewProps) {
  const tr = useT();
  if (p.open) return <Thread {...p} open={p.open} />;
  const ready = p.contacts.filter((c) => c.on);
  return (
    <main id="main-content" className="ld-screen" data-testid="nearby" style={{ minHeight: '100%', background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column' }}>
      <LdHeader title={tr('Nearby')} subtitle={stateText(p.state, tr)} onBack={p.onBack} backLabel={tr('Back')} />
      <Stopped state={p.state} />
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 640, margin: '0 auto', boxSizing: 'border-box' }}>
        {!p.state.on ? (
          <LdCard padded>
            <h2 className="ld-display">{tr('Messages with no internet')}</h2>
            <p className="ld-body" style={{ marginTop: 10 }}>{tr('With no Wi-Fi and no data, your messages go by Bluetooth to your contacts who are close, or from phone to phone until they reach them.')}</p>
            <p className="ld-meta" style={{ marginTop: 10 }}>{tr('They are encrypted. The phones that carry them cannot open them, and neither can we.')}</p>
            {p.app ? null : <p className="ld-meta" style={{ marginTop: 10 }}>{tr('It works in the Ledger Chat app for Android, from version 1.1.')}</p>}
            <p className="ld-meta" style={{ marginTop: 10 }}><a href="/direct" style={{ fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>{p.app ? tr('Calls and video do not fit in Bluetooth. On the same Wi-Fi, use a direct link') : tr('On an iPhone or a computer, talk with somebody next to you with a direct link')}</a></p>
          </LdCard>
        ) : (
          <>
            {ready.length ? <LdSection>{tr('Who you can write to')}</LdSection> : null}
            {ready.length ? (
              <LdCard>
                {ready.map((c) => <LdRow key={c.peer} title={nameOf(c)} subtitle={c.sessions.length ? tr('Ready with no internet') : tr('Waiting for them to turn it on too')} onClick={() => p.onOpen(c.peer)} />)}
              </LdCard>
            ) : null}
            <LdNote icon="clock">{tr('To add somebody: with internet, open your chat with them, go to their info and turn on «Nearby messages». They do the same.')}</LdNote>
            {p.state.carried > 0 ? <p className="ld-small">{p.state.carried === 1 ? tr('Your phone is carrying 1 sealed message of somebody else.') : tr('Your phone is carrying {count} sealed messages of other people.', { count: p.state.carried })}</p> : null}
            <LdNote>{tr('A message waits up to 3 days for a phone that brings it closer. How far it gets depends on how many people around you have this on.')}</LdNote>
            <div><LdButton variant="text" onClick={p.onOff}>{tr('Turn off Nearby')}</LdButton></div>
          </>
        )}
      </div>
      {/* A plain link: Android only opens the app's own question from a real tap. */}
      {!p.state.on && p.app ? <LdBar primary={<a className="ld-btn ld-btn--primary" href={TURN_ON} data-testid="nearby-turn-on">{tr('Turn on')}</a>} help={tr('Android will ask for the Bluetooth permission.')} /> : null}
    </main>
  );
}

/** Said once at the top. With the permission taken away, the same question as the first time gives it back. */
function Stopped({ state }: { state: AppState }) {
  const tr = useT(), why = whyNot(state, tr);
  if (!why) return null;
  return (
    <div style={{ padding: '12px 16px 0', width: '100%', maxWidth: 640, margin: '0 auto', boxSizing: 'border-box' }}>
      <LdWarn>{why}{state.why === 'permission' ? <>{' '}<a href={TURN_ON} style={{ fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>{tr('Turn on')}</a></> : null}</LdWarn>
    </div>
  );
}

function Thread(p: NearbyViewProps & { open: Contact }) {
  const tr = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = p.thread[p.thread.length - 1]?.id;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [last]);
  const can = p.state.on && p.open.sessions.length > 0;
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const e = await p.onSend(t);
    setBusy(false);
    setError(e);
    if (!e) setText('');
  };
  return (
    <main id="main-content" className="ld-screen" data-testid="nearby-thread" style={{ height: '100%', background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column' }}>
      <LdHeader title={nameOf(p.open)} subtitle={stateText(p.state, tr)} onBack={() => p.onOpen(null)} backLabel={tr('Back')} />
      <Stopped state={p.state} />
      <div role="log" aria-label={tr('Messages')} style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 640, margin: '0 auto', boxSizing: 'border-box' }}>
        {p.locked ? <LdNote>{tr('This chat has a PIN. Open it in Ledger Chat to read it.')}</LdNote> : null}
        {!p.locked && p.thread.length === 0 ? <LdNote icon="clock">{can ? tr('Write to {name}. The message goes by Bluetooth.', { name: nameOf(p.open) }) : tr('Waiting for {name} to turn on nearby messages. It needs internet once.', { name: nameOf(p.open) })}</LdNote> : null}
        {p.locked ? null : p.thread.map((m) => (
          <div key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '84%', background: m.mine ? 'var(--ld-ink)' : 'var(--ld-surface)', color: m.mine ? 'var(--ld-on-ink)' : 'var(--ld-ink)', border: m.mine ? 0 : '1px solid var(--ld-line)', borderRadius: 16, padding: '9px 13px' }}>
            <p style={{ margin: 0, fontSize: 16, lineHeight: '22px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{wordsOf(m.text)}</p>
            <p style={{ margin: '3px 0 0', fontSize: 12, lineHeight: '16px', opacity: 0.8 }}>
              {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              {m.mine ? ` · ${m.state === 'delivered' ? tr('Delivered') : tr('Not delivered yet')}` : ''}
            </p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {p.locked ? null : (
        <div className="ld-bar">
          {error ? <p role="alert" style={{ margin: '0 0 8px', fontSize: 13, lineHeight: '18px', color: 'var(--ld-danger)' }}>{error}</p> : null}
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea value={text} onChange={(e) => { setText(e.target.value); setError(null); }} disabled={!can} rows={1} maxLength={1800} enterKeyHint="send" aria-label={tr('Message')} placeholder={tr('Message')}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 132, resize: 'none', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, border: '1px solid var(--ld-control-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)', font: 'inherit', fontSize: 16, lineHeight: '22px' }} />
            <button type="submit" className="ld-btn ld-btn--primary" disabled={!can || !text.trim() || busy} style={{ width: 'auto', padding: '0 18px' }}>{tr('Send')}</button>
          </form>
        </div>
      )}
    </main>
  );
}

const FAILS: Record<string, string> = {
  off: 'Nearby is off. Turn it on and send it again.',
  'no-keys': 'They have not turned on nearby messages yet.',
  'not-words': 'Only words go by Bluetooth. This starts like a card or a command.',
  'too-long': 'That is too long for Bluetooth. Send it in parts.',
  'too-many': 'Too many messages are waiting for them. Wait until some arrive.',
};

export function NearbyScreen() {
  const tr = useT(), router = useRouter(), params = useSearchParams();
  const [peer, setPeer] = useState<string | null>(null);
  const asked = params?.get('with')?.toLowerCase() ?? null;
  useEffect(() => { if (asked && /^0x[0-9a-f]{40}$/.test(asked)) setPeer(asked); }, [asked]);
  const near = useNear(null, peer);
  const open = useMemo(() => near.contacts.find((c) => c.peer === peer && c.on) ?? null, [near.contacts, peer]);
  const { settings, isLoaded } = useLedgerSettings(near.account ?? '0x0');
  const [app, setApp] = useState(false);
  useEffect(() => { setApp(appHasNear()); }, []);
  // Until the settings of the account say whether the app has a lock, nothing is shown: they are on the phone too.
  if (!near.ready || (near.account && !isLoaded)) return <main id="main-content" style={{ minHeight: '100%', background: 'var(--ld-canvas)' }} />;
  const send = async (text: string): Promise<string | null> => {
    const n = nearNow();
    if (!open || !n) return tr(FAILS.off);
    const at = Date.now(), id = newOptimisticId(at), how = await sendNear(open.peer, text, at, id);
    if (how !== 'sent') return tr(FAILS[how]);
    // And by the internet when there is one: for their other devices, and for the history of the chat (lib/chat/outbox.ts).
    const box = localOutbox(n.account);
    park(box, { id, peer: open.peer, content: text, at });
    leaveParked(box, id);
    return null;
  };
  return (
    <>
      <NearbyView app={app} state={near.state} contacts={near.contacts} open={open} thread={near.thread} locked={open ? pinned(open.peer) : false}
        onOpen={setPeer} onBack={() => router.push('/chat')} onSend={send}
        onOff={() => { bridge.post({ op: 'off' }); }} />
      <PasskeyLock on={passkeyLockOn((settings as { passkey_lock?: unknown })?.passkey_lock, passkeyLockAvailable(near.account))} ready={isLoaded} after={(settings as { app_lock_after?: unknown })?.app_lock_after} />
    </>
  );
}
