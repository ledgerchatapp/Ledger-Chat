'use client';
/**
 * Design 108 «Add people» (27 Dec 2026; approved by the operator's delegation with today's policy
 * and no cap of our own, docs/plan/DECISIONES_2026-12-27.md). Opened from the group's info (106),
 * only when the group's policy lets you add people (109).
 *
 *   field «Search contacts»    filters your saved contacts on this device (lib/chat/new-chat.ts)
 *   list with check boxes      without you and without anyone already in the group
 *   the note                   they see the messages from now on, not the earlier ones (MLS)
 *   «Add N people»             one person at a time: their privacy setting first (the same
 *                              answer «Settings › Privacy › Groups» gives), then XMTP
 *   the summary                added; not allowed by their privacy; not checked; not added;
 *                              sent but not in the member list yet. «Added» is only what the
 *                              member list shows.
 *
 * Offline, nothing is sent: the button stays off and the band says so.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdCard, LdIcon, LdNote, LdStatus, LdWarn } from '@/components/ledger-ds';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { verifiedNameOf } from '@/lib/personhood/verified-names';
import { shortAddress } from '@/lib/ui/format';
import type { GroupRoster } from '@/lib/chat/group-roster';
import { addableContacts, addButtonLabel, addPeople, type AddSummary, type GroupManage } from '@/lib/chat/group-manage';

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

type Outcome = keyof AddSummary;
const OUTCOMES: ReadonlyArray<{ key: Outcome; kind: 'ok' | 'warn' | 'muted' | 'danger'; word: string }> = [
  { key: 'added', kind: 'ok', word: 'Added' },
  { key: 'pending', kind: 'warn', word: 'Sent. Not in the member list yet' },
  { key: 'refused', kind: 'muted', word: 'Their privacy settings do not allow it' },
  { key: 'unchecked', kind: 'muted', word: 'Could not check their privacy settings. Not added' },
  { key: 'failed', kind: 'danger', word: 'Not added' },
];

export function AddPeopleView({
  groupName,
  roster,
  self,
  manage,
  verifiedName = verifiedNameOf,
  onClose,
}: {
  groupName: string;
  roster: GroupRoster | null;
  self: string;
  manage: GroupManage;
  verifiedName?: (address: string) => string | null | undefined;
  onClose: () => void;
}) {
  const tr = useT();
  const online = useOnline();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<AddSummary | null>(null);
  const all = useMemo(() => addableContacts(manage.contacts, roster, self, '', verifiedName), [manage.contacts, roster, self, verifiedName]);
  const shown = useMemo(() => addableContacts(manage.contacts, roster, self, query, verifiedName), [manage.contacts, roster, self, query, verifiedName]);
  const nameOf = (a: string) => all.find((c) => c.peerAddress.toLowerCase() === a)?.name || shortAddress(a);
  const toggle = (a: string) => setChosen((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const run = async () => {
    if (!chosen.length || !online || busy) return;
    setBusy(true);
    try {
      const out = await addPeople(chosen, manage);
      setSummary(out);
      if (out.added.length || out.pending.length) manage.onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  if (summary) {
    const nobody = !summary.added.length && !summary.pending.length;
    return (
      <div className="flex flex-col gap-4" data-testid="group-add-summary">
        <p className="ld-meta">{groupName}</p>
        <p className="ld-body" role="status">{nobody ? tr('Nobody was added.') : tr('Done. This is what happened with each person.')}</p>
        <LdCard>
          {OUTCOMES.flatMap(({ key, kind, word }) => summary[key].map((a) => (
            <div key={`${key}-${a}`} className="ld-row" data-outcome={key}>
              <span className="ld-row__icon"><UserAvatar address={a} size={32} /></span>
              <span className="ld-row__text">
                <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{nameOf(a)}</span>
                <span style={{ display: 'block', marginTop: 2 }}><LdStatus kind={kind}>{tr(word)}</LdStatus></span>
              </span>
            </div>
          )))}
        </LdCard>
        <button type="button" className="ld-btn ld-btn--primary" onClick={onClose}>{tr('Done')}</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="group-add">
      <p className="ld-meta">{groupName}</p>
      {!online && <LdWarn>{tr('No connection. Nothing is sent until you are back online.')}</LdWarn>}
      <div>
        <label htmlFor="group-add-query" className="sr-only">{tr('Search contacts')}</label>
        <div className="flex items-center h-12 px-3 gap-2 rounded-[10px] border bg-[var(--ld-surface)]" style={{ borderColor: 'var(--ld-control-line)' }}>
          <Search size={18} aria-hidden="true" style={{ color: 'var(--ld-text-3)' }} className="shrink-0" />
          <input
            id="group-add-query"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('Search contacts')}
            autoComplete="off"
            className="flex-1 min-w-0 bg-transparent outline-none ld-body"
          />
        </div>
      </div>
      {all.length === 0 ? (
        <p className="ld-meta" data-testid="group-add-empty">
          {manage.contacts.length ? tr('Everyone in your contacts is already in this group.') : tr('You have no saved contacts yet.')}
        </p>
      ) : shown.length === 0 ? (
        <p className="ld-meta">{tr('No contact matches.')}</p>
      ) : (
        <LdCard>
          {shown.map((c) => {
            const a = c.peerAddress.toLowerCase();
            const on = chosen.includes(a);
            return (
              <label key={a} className="ld-row" style={{ cursor: 'pointer' }}>
                <span className="ld-row__icon"><UserAvatar address={a} size={32} /></span>
                <span className="ld-row__text">
                  <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{c.name || shortAddress(a)}</span>
                  {c.name ? <span className="ld-small font-mono tabular-nums" style={{ display: 'block' }}>{shortAddress(a)}</span> : null}
                </span>
                <input type="checkbox" checked={on} onChange={() => toggle(a)} className="w-5 h-5 shrink-0" style={{ accentColor: 'var(--ld-ink)' }} aria-label={c.name || shortAddress(a)} />
              </label>
            );
          })}
        </LdCard>
      )}
      <LdNote icon="alert">{tr('The people you add will see the messages from now on, not the earlier ones.')}</LdNote>
      <LdNote icon="alert">{tr('For each person, Ledger Chat first asks our server whether their privacy settings let you add them. Nobody is added without a yes.')}</LdNote>
      <button type="button" className="ld-btn ld-btn--primary" disabled={!chosen.length || !online || busy} onClick={() => void run()} aria-busy={busy || undefined}>
        {busy ? tr('Adding…') : chosen.length ? addButtonLabel(chosen.length, tr) : tr('Add people')}
      </button>
      {busy && <p className="ld-meta flex items-center gap-1.5" role="status"><LdIcon name="clock" size={16} />{tr('Adding one person at a time')}</p>}
    </div>
  );
}

export default AddPeopleView;
