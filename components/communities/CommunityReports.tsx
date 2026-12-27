'use client';

/**
 * components/communities/CommunityReports.tsx — Manage › Reports, for the owner, admins and moderators of a
 * community (designs 123 «Moderación» and 141 «denuncias resueltas», wave 107, 27 Dec 2026).
 *
 * Two tabs over GET /api/chat/communities/:id/reports: «Open · N» (123) and «Resolved · N» (141). One card
 * per reported member or post: who, «Reported for spam · 4 people» (no number below 2), the post's text
 * (open community: as our server keeps it; encrypted: only the text a reporter attached, marked as not
 * checked) and, while open, the actions the server allows, each behind a ConfirmDialog:
 *   Keep          closes the report for the community, nothing else;
 *   Delete post   only in an open community (our server cannot delete in an encrypted one);
 *   Remove        only someone of a lower role who is still a member.
 * Nobody here sees who reported or which person of the moderation resolved a report.
 *
 * Not from the boards (the code does not do it): «Silenciar 24 h» (members cannot be muted), «Borrar» in
 * an encrypted community, «por Hugo» (who resolved it) and the average response time
 * ([OBJETIVO DE RESPUESTA] is the operator's). Fichas docs/plan/fichas/123-… and 141-….
 */

import React, { useCallback, useEffect, useState } from 'react';
import { LdButton, LdNote, LdSegmented, LdStatus } from '@/components/ledger-ds';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { RESOLUTION_LABEL, queueActions, reasonPhrase, type CommunityReportAction, type QueueItem } from '@/lib/moderation/community-queue';
import { postText } from './CommunityReader';

export type ReportItem = QueueItem & { name?: string | null; post?: { content: string } | null; stillMember?: boolean; canRemove?: boolean };
type Answer = { items: ReportItem[]; more: boolean; open: boolean; encrypted: boolean; locked: boolean };
type Load = { state: 'loading' } | { state: 'ready'; data: Answer } | { state: 'error'; text: string };
type Tab = 'open' | 'resolved';

const short = (a: string) => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

/** The count on a tab: «2», or «50+» when there is another page; null until it is read. */
export function tabCount(load: Load): string | null {
  if (load.state !== 'ready') return null;
  return `${load.data.items.length}${load.data.more ? '+' : ''}`;
}

export function CommunityReports({ base, f, headers, mls, nameFor, onChanged, initialTab = 'open' }: {
  base: string;
  f: typeof fetch;
  headers: Record<string, string>;
  mls: boolean;
  nameFor?: (a: string) => string | undefined;
  /** After someone was removed: the community is read again and, for an admin, its encrypted channels updated. */
  onChanged: () => Promise<void>;
  /** The harness opens «Resolved» directly (design 141). */
  initialTab?: Tab;
}) {
  const t = useT();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [lists, setLists] = useState<Record<Tab, Load>>({ open: { state: 'loading' }, resolved: { state: 'loading' } });
  const [asking, setAsking] = useState<{ item: ReportItem; action: CommunityReportAction; who: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const read = useCallback(async (which: Tab): Promise<Load> => {
    try {
      const res = await f(`${base}/reports?status=${which}`, { headers, credentials: 'include', cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { state: 'error', text: serverWords(d?.error, t('The reports could not be loaded. Try again.'), t) };
      return { state: 'ready', data: { items: Array.isArray(d.items) ? d.items : [], more: d.more === true, open: d.open === true, encrypted: d.encrypted === true, locked: d.locked === true } };
    } catch {
      return { state: 'error', text: t('This device could not reach the server. Check your connection and try again.') };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, f, headers]);

  const refresh = useCallback(async () => {
    const [open, resolved] = await Promise.all([read('open'), read('resolved')]);
    setLists({ open, resolved });
  }, [read]);
  useEffect(() => { void refresh(); }, [refresh]);

  const nameOf = (item: ReportItem) => (item.reportedAddress ? nameFor?.(item.reportedAddress) || item.name || short(item.reportedAddress) : t('Unknown author'));

  const act = async (item: ReportItem, action: CommunityReportAction) => {
    setBusy(item.key);
    setNote(null);
    try {
      const res = await f(`${base}/reports`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ key: item.key, action }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setNote({ kind: 'error', text: serverWords(d?.error, t('Nothing was changed. Try again.'), t) });
      else {
        const done = d?.resolution ?? (action === 'keep' ? 'kept' : action === 'delete' ? 'deleted' : 'removed');
        setNote({ kind: 'ok', text: t(done === 'deleted' ? 'Post deleted. The report is closed.' : done === 'removed' ? 'Removed. The report is closed.' : 'Kept. The report is closed.') });
        if (d?.removed) await onChanged();
      }
    } catch {
      setNote({ kind: 'error', text: t('This device could not reach the server. Nothing was changed.') });
    }
    await refresh();
    setBusy(null);
  };

  const load = lists[tab];
  const openCount = tabCount(lists.open);
  const resolvedCount = tabCount(lists.resolved);
  const answer = load.state === 'ready' ? load.data : null;
  const dialog = asking && (asking.action === 'keep'
    ? { title: t('Keep it?'), text: t('The report is closed for the community. Nothing is deleted and nobody is told. Ledger Chat moderation still sees the report.'), confirm: t('Keep'), danger: false }
    : asking.action === 'delete'
      ? { title: t('Delete this post?'), text: t('It is deleted for everyone in the community, with its reactions and votes. It cannot be undone.'), confirm: t('Delete post'), danger: true }
      : {
        title: t('Remove {name}?', { name: asking.who }),
        text: mls
          ? t('They leave the community and can no longer read new posts once the encrypted channel is updated. What they already read stays with them.')
          : t('They leave the community and no longer see new posts. What they already read stays with them.'),
        confirm: t('Remove'), danger: true,
      });

  return (
    <div className="flex flex-col gap-3 min-w-0" data-testid="community-reports">
      <ConfirmDialog
        open={!!asking}
        title={dialog ? dialog.title : ''}
        text={dialog ? dialog.text : ''}
        confirmLabel={dialog ? dialog.confirm : ''}
        danger={dialog ? dialog.danger : true}
        onCancel={() => setAsking(null)}
        onConfirm={() => { const a = asking; setAsking(null); if (a) void act(a.item, a.action); }}
      />
      <LdSegmented<Tab>
        label={t('Reports')}
        value={tab}
        onChange={(v) => { setTab(v); setNote(null); }}
        options={[
          { value: 'open', label: openCount ? t('Open · {count}', { count: openCount }) : t('Open reports') },
          { value: 'resolved', label: resolvedCount ? t('Resolved · {count}', { count: resolvedCount }) : t('Resolved reports') },
        ]}
      />
      {note && (
        <p role={note.kind === 'error' ? 'alert' : 'status'} className={`ld-card px-4 py-3 ld-body ${note.kind === 'error' ? 'text-[var(--ld-danger)]' : ''}`} data-testid="community-reports-note">{note.text}</p>
      )}
      {answer?.locked && <LdNote icon="pause">{t('While Ledger Chat reviews this community, its reports can be read but not resolved here.')}</LdNote>}

      {load.state === 'loading' && <p className="ld-body py-8 text-center" role="status">{t('Loading…')}</p>}
      {load.state === 'error' && (
        <div className="py-6 text-center flex flex-col items-center gap-3" role="alert">
          <p className="ld-body">{load.text}</p>
          <LdButton variant="secondary" onClick={() => { setLists((l) => ({ ...l, [tab]: { state: 'loading' } })); void refresh(); }}>{t('Try again')}</LdButton>
        </div>
      )}
      {answer && answer.items.length === 0 && (
        <p className="ld-card px-4 py-6 ld-body text-center" data-testid="community-reports-empty">
          {tab === 'open' ? t('No open reports in this community.') : t('No report has been resolved in this community yet.')}
        </p>
      )}
      {answer && answer.items.length > 0 && (
        <ul className="flex flex-col gap-3 min-w-0" aria-label={tab === 'open' ? t('Open reports') : t('Resolved reports')}>
          {answer.items.map((item) => {
            const who = nameOf(item);
            const actions = tab === 'open' ? queueActions(item, { open: answer.open, canRemove: item.canRemove === true, locked: answer.locked }) : [];
            const when = new Date(item.resolvedAt ?? item.last);
            return (
              <li key={item.key} className="ld-card px-4 py-3 flex flex-col gap-2 min-w-0" data-testid="community-report">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar address={item.reportedAddress} size={40} />
                  <div className="flex-1 min-w-0">
                    <p className="ld-title truncate">{who}</p>
                    <p className="ld-meta">{item.kind === 'post' ? t('A post') : t('A member')} · <time dateTime={when.toISOString()}>{when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time></p>
                  </div>
                </div>
                <p className="ld-body !mt-0">
                  {t(reasonPhrase(item.reason))}{item.people ? ` · ${t('{count} people', { count: item.people })}` : ''}
                </p>
                {item.kind === 'post' && (
                  answer.open
                    ? (item.post
                      ? <p className="rounded-xl border border-[var(--ld-line)] px-3 py-2 ld-body whitespace-pre-wrap break-words line-clamp-6">{postText({ id: item.postId ?? item.key, content: item.post.content })}</p>
                      : <p className="ld-meta">{t('The post is no longer there.')}</p>)
                    : (item.attached
                      ? (
                        <div className="flex flex-col gap-1">
                          <p className="ld-meta">{t('Text the reporter attached. Ledger Chat cannot check it in an encrypted community.')}</p>
                          <p className="ld-meta">{t('Who wrote it is what the reporter’s app says. To remove someone, read the post in its channel first, then use Members.')}</p>
                          <p className="rounded-xl border border-[var(--ld-line)] px-3 py-2 ld-body whitespace-pre-wrap break-words line-clamp-6">{item.attached}</p>
                        </div>
                      )
                      : <p className="ld-meta">{t('No text was attached. Read the post in its channel.')}</p>)
                )}
                {item.resolution && (
                  <LdStatus kind="ok">{t(RESOLUTION_LABEL[item.resolution])}</LdStatus>
                )}
                {tab === 'open' && item.stillMember === false && item.reportedAddress && (
                  <p className="ld-meta">{t('No longer a member of this community.')}</p>
                )}
                {actions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {actions.includes('keep') && <LdButton variant="secondary" disabled={busy === item.key} onClick={() => setAsking({ item, action: 'keep', who })}>{t('Keep')}</LdButton>}
                    {actions.includes('delete') && <LdButton variant="danger" disabled={busy === item.key} onClick={() => setAsking({ item, action: 'delete', who })}>{t('Delete post')}</LdButton>}
                    {actions.includes('remove') && <LdButton variant="danger" disabled={busy === item.key} onClick={() => setAsking({ item, action: 'remove', who })}>{t('Remove from the community')}</LdButton>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {answer?.more && <p className="ld-meta">{t('Showing the 50 most recent.')}</p>}
      {answer && answer.encrypted && <LdNote>{t('In an encrypted community our server cannot read or delete posts. The text shown is only what a reporter chose to attach.')}</LdNote>}
      <LdNote>{tab === 'open'
        ? t('Nobody in the community sees who reported. Ledger Chat moderation sees every report too.')
        : t('Resolved by the moderation of this community. It does not show who resolved each report, or who reported.')}</LdNote>
    </div>
  );
}
