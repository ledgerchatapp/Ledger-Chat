'use client';

/**
 * components/communities/CommunityTransfer.tsx — Manage › Transfer ownership, for the owner only (design 139
 * «Transferir la propiedad», wave 108, 27 Dec 2026). Ficha docs/plan/fichas/139-transferir-la-propiedad.md, approved by the
 * operator's delegation in its narrowest form (docs/plan/DECISIONES_2026-12-27.md). Rules in lib/communities/ownership.ts.
 *
 * The board's order: the community's name, what the new owner may do and what you become, the people who may take it over
 * (each with their role in words), the line about undoing it, and «Transfer to <name>». The admins of the community are
 * listed from GET …/members; in a public community an admin without a verified account is shown but not offered, with the
 * reason. Typing the community's name, then a ConfirmDialog, then POST …/owner. In an encrypted community the owner's app first
 * makes the new owner a super admin of each channel group it runs (prepareChannelsForOwner); if one cannot be prepared, the
 * server is not asked.
 *
 * Not from the boards (the code does not do it): «Te pediremos tu llave de acceso» (the delegation chose typing the name, and
 * passkey.ts is not touched) and offering a moderator (Lena Novak on the board): only an admin can become the owner.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { LdButton, LdNote, LdStatus } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { nameMatches, prepareChannelsForOwner, transferCandidates, type ChannelRef, type TransferMember } from '@/lib/communities/ownership';

type Member = TransferMember & { walletAddress: string; name?: string | null };
type Load = { state: 'loading' } | { state: 'ready'; members: Member[] } | { state: 'error'; text: string };

const short = (a: string) => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

export interface CommunityTransferProps {
  base: string;
  f: typeof fetch;
  headers: Record<string, string>;
  community: { name?: string | null; isPrivate?: boolean | null; ownerAddress?: string | null; channels?: ChannelRef[] | null };
  mls: boolean;
  /** The signed-in XMTP client, for the channel groups of an encrypted community. */
  xmtpClient?: any;
  /** Opens a channel group on this device (lib/xmtp/groups.ts resolveGroupForClient), injected so tests need no SDK. */
  resolveGroup?: (groupId: string) => Promise<any | null>;
  /** One change at a time per group (lib/xmtp/groups.ts runGroupSerial). */
  serial?: <T>(groupId: string, task: () => Promise<T>) => Promise<T>;
  nameFor?: (a: string) => string | undefined;
  /** To name someone admin first (Members). */
  onOpenMembers: () => void;
  /** After the server changed the owner: Manage reads the community again. */
  onDone: (newOwnerName: string) => Promise<void>;
}

export function CommunityTransfer({ base, f, headers, community, mls, xmtpClient, resolveGroup, serial, nameFor, onOpenMembers, onDone }: CommunityTransferProps) {
  const t = useT();
  const name = String(community.name || '');
  const isPrivate = community.isPrivate === true;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setOnline(navigator.onLine !== false);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);

  const readMembers = useCallback(async () => {
    try {
      const res = await f(`${base}/members`, { headers, credentials: 'include', cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setLoad({ state: 'error', text: serverWords(d?.error, t('The members could not be loaded. Try again.'), t) });
      setLoad({ state: 'ready', members: Array.isArray(d.members) ? d.members : [] });
    } catch {
      setLoad({ state: 'error', text: t('This device could not reach the server. Check your connection and try again.') });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, f, headers]);
  useEffect(() => { void readMembers(); }, [readMembers]);

  const people = load.state === 'ready' ? transferCandidates(load.members, String(community.ownerAddress || ''), isPrivate) : [];
  const who = (p: { address: string; member: Member }) => nameFor?.(p.address) || p.member.name || short(p.address);
  const picked = people.find((p) => p.address === chosen && p.allowed) ?? null;
  const pickedName = picked ? who(picked) : '';
  const ready = !!picked && nameMatches(typed, name) && online && !busy;

  const transfer = async () => {
    if (!picked) return;
    setBusy(true);
    setNote(null);
    try {
      if (mls) {
        if (!xmtpClient || !resolveGroup) { setNote(t('Encrypted messaging is not connected on this device yet. Try again in a moment.')); return; }
        const prep = await prepareChannelsForOwner(community.channels || [], picked.address, { selfInbox: String(xmtpClient.inboxId || ''), resolveGroup, serial });
        if (!prep.ok) { setNote(t('Not transferred. The channel {channel} could not be prepared on this device. You are still the owner.', { channel: prep.channel })); return; }
      }
      const res = await f(`${base}/owner`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ to: picked.address }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setNote(serverWords(d?.error, t('Not transferred. You are still the owner.'), t)); return; }
      await onDone(pickedName);
    } catch {
      setNote(t('This device could not reach the server. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 min-w-0" data-testid="community-transfer">
      <ConfirmDialog
        open={asking}
        title={t('Transfer ownership to {name}?', { name: pickedName })}
        text={t('{name} will own {community}: they can delete it and change who runs it. You become an admin. It cannot be undone unless {name} gives it back.', { name: pickedName, community: name })}
        confirmLabel={t('Transfer')}
        danger
        onCancel={() => setAsking(false)}
        onConfirm={() => { setAsking(false); void transfer(); }}
      />

      <div className="ld-card px-4 py-4 flex flex-col gap-2 min-w-0">
        <p className="ld-title break-words">{name}</p>
        <p className="ld-body">{t('The new owner can delete the community and change who runs it. You become an admin.')}</p>
      </div>

      {note && <p role="alert" className="ld-card px-4 py-3 ld-body text-[var(--ld-danger)]" data-testid="community-transfer-note">{note}</p>}

      {load.state === 'loading' && <p className="ld-body py-8 text-center" role="status">{t('Loading…')}</p>}
      {load.state === 'error' && (
        <div className="py-6 text-center flex flex-col items-center gap-3" role="alert">
          <p className="ld-body">{load.text}</p>
          <LdButton variant="secondary" onClick={() => { setLoad({ state: 'loading' }); void readMembers(); }}>{t('Try again')}</LdButton>
        </div>
      )}
      {load.state === 'ready' && people.length === 0 && (
        <div className="ld-card px-4 py-5 flex flex-col gap-3 min-w-0" data-testid="community-transfer-empty">
          <p className="ld-body">{t('Nobody can take it over yet. First make someone an admin in Members.')}</p>
          <LdButton variant="secondary" onClick={onOpenMembers}>{t('Members')}</LdButton>
        </div>
      )}
      {people.length > 0 && (
        <ul className="ld-card divide-y divide-[var(--ld-line)] overflow-hidden min-w-0" role="radiogroup" aria-label={t('Who will own it')}>
          {people.map((p) => {
            const on = p.address === chosen && p.allowed;
            return (
              <li key={p.address}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!p.allowed || busy}
                  onClick={() => setChosen(p.address)}
                  className="w-full min-h-[64px] px-4 py-3 flex items-center gap-3 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#141900]/25 disabled:cursor-not-allowed"
                  data-testid="community-transfer-person"
                >
                  <UserAvatar address={p.address} size={40} />
                  <span className="flex-1 min-w-0">
                    <span className="ld-title block truncate">{who(p)}</span>
                    <span className="ld-meta block">{p.allowed ? t('Admin') : t('Admin · Needs a verified account, because this community is public')}</span>
                  </span>
                  {on
                    ? <LdStatus kind="ok">{t('Chosen')}</LdStatus>
                    : <span aria-hidden="true" className="w-6 h-6 shrink-0 rounded-full border-2 border-[var(--ld-line)]" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {people.length > 0 && <p className="ld-meta">{t('Only admins can become the owner. To offer someone else, make them an admin in Members first.')}</p>}

      {picked && (
        <div className="ld-card px-4 py-4 flex flex-col gap-3 min-w-0">
          <p className="ld-body">{t('It cannot be undone unless {name} gives it back.', { name: pickedName })}</p>
          {mls && <LdNote icon="alert">{t('Before the change, your app makes {name} a super admin of each encrypted channel you created. You stay in every channel.', { name: pickedName })}</LdNote>}
          <label htmlFor="transfer-confirm" className="ld-body font-semibold">{t('Type the name to confirm: {typeToConfirm}', { typeToConfirm: name })}</label>
          <input
            id="transfer-confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="w-full min-h-[52px] rounded-2xl lg-recessed border-2 border-transparent focus:border-[#141900] outline-none px-4 py-3 ld-body"
          />
          {!online && <LdStatus kind="muted">{t('Offline. Connect to transfer.')}</LdStatus>}
          <LdButton variant="danger" disabled={!ready} onClick={() => setAsking(true)} data-testid="community-transfer-go">
            {busy ? t('Transferring…') : t('Transfer to {name}', { name: pickedName })}
          </LdButton>
        </div>
      )}
    </div>
  );
}
