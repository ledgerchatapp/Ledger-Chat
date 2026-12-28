'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { communityInviteUrl } from '@/lib/ui/format';
import { Bell, BellOff, Copy, Link2, LogOut, Mail, MessageSquare, Settings2, Trash2, ChevronRight } from 'lucide-react';
import { ContextMenu, useContextMenuTrigger, type MenuAt, type MenuItem } from './ui/ContextMenu';
import { toast } from 'sonner';
import { SectionLabel, EmptyState, PrimaryButton, SecondaryButton, SearchField, Sheet, tintFor } from './ui/kit';
import { t, useLocale, useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { CreateCommunitySheet } from '@/components/communities/CreateCommunitySheet';
import { JoinRequestSentSheet, requestedCommunityName } from '@/components/communities/JoinRequestSentSheet';
import { getOpenXmtpClient } from '@/lib/xmtp/client';
import { LdCard, LdRow } from '@/components/ledger-ds';
import { ReceivedInvitesSheet } from '@/components/communities/ReceivedInvitesSheet';
import { RECEIVED_INVITES_EVENT, forgetReceivedInvite, loadReceivedInvites, pendingInvites, type ReceivedInvitesState } from '@/lib/communities/received-invites';
import { CommunityMuteSheet } from '@/components/communities/CommunityMuteSheet';
import { DEVICE_SYNC_EVENT, getSynced, setSynced } from '@/lib/sync/runtime';
import { readChannelPosts } from '@/lib/communities/mls';
import { COMMUNITY_READ_EVENT, readLastRead } from '@/lib/communities/reading';
import { NOT_MUTED, badgeText, communityBadge, communityMuteChanges, communityUnmuteChanges, expiredCommunityMutes, isCommunityMuteKey, readCommunityMute, type CommunityBadge, type CommunityMute, type CommunityUnread } from '@/lib/communities/community-mute';
import { unreadByCommunity } from '@/lib/communities/community-unread';
import type { MuteChoice } from '@/lib/chat/mute';

export interface Community {
  id: string;
  name: string;
  description: string;
  membersCount: number;
  isPrivate: boolean;
  createdAt: number;
  joinCode: string;
  myRole?: string;
  /** Legacy community, read-only (lib/communities/legacy.ts). */
  postsReadOnly?: boolean;
  /** Ledger Chat's moderation (16 Dec 2026): FROZEN and REMOVED are said on the row. */
  moderationStatus?: string | null;
  /** Design 146: an encrypted community and its channels' groups, to count what is new on this device. */
  communityMls?: boolean | null;
  channels?: { id: string; xmtpGroupId?: string | null }[];
}

interface LedgerCommunitiesTabProps {
  myAddress: string;
  /** The XMTP client: with it a new community starts on MLS (its posts never reach our server). */
  xmtpClient?: any;
  onOpenCommunity: (id: string) => void;
  /** Opens the community straight on Manage (right click > Manage). */
  onManageCommunity?: (id: string) => void;
  /** Called after a community is deleted or left so the caller can clean up group-chat entries. */
  onCommunityRemoved?: (id: string) => void;
  /** Design 054: «New community» in the New chat sheet opens the create sheet here, once. */
  startCreate?: boolean;
  onCreateStarted?: () => void;
}

function CommunityMark({ c, size = 44 }: { c: Community; size?: number }) {
  const letters = c.name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '#';
  return (
    <span
      className="rounded-[14px] flex items-center justify-center font-semibold shrink-0 select-none"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36), ...tintFor(Array.from(c.id).map(ch => ch.charCodeAt(0).toString(16)).join('').slice(0, 6)), color: '#141900' }}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(t(done));
  } catch {
    toast.error(t("Could not copy on this device."));
  }
}

/** Right click (long press on a phone) on a community: open it, manage it, copy its invite link or name. */
function rowMenu(c: Community, onOpen: () => void, onManage?: () => void, onLeave?: () => void, onDelete?: () => void, mute?: { muted: boolean; onMute: () => void; onUnmute: () => void }): MenuItem[] {
  const items: MenuItem[] = [{ label: 'Open', icon: <MessageSquare size={16} strokeWidth={1.9} />, onSelect: onOpen }];
  if (onManage) items.push({ label: 'Manage', icon: <Settings2 size={16} strokeWidth={1.9} />, onSelect: onManage });
  // Design 146: mute, or unmute at once (no sheet to undo it).
  if (mute) items.push(mute.muted
    ? { label: 'Unmute', icon: <Bell size={16} strokeWidth={1.9} />, onSelect: mute.onUnmute }
    : { label: 'Mute', icon: <BellOff size={16} strokeWidth={1.9} />, onSelect: mute.onMute });
  const link = communityInviteUrl(c.joinCode);
  if (link) items.push({ label: 'Copy invite link', icon: <Link2 size={16} strokeWidth={1.9} />, onSelect: () => copyText(link, 'Invite link copied.') });
  items.push({ label: 'Copy name', icon: <Copy size={16} strokeWidth={1.9} />, onSelect: () => copyText(c.name, 'Name copied.') });
  // ── Danger zone ─────────────────────────────────────────────────────────────
  if (onLeave) items.push({ label: 'Leave community', icon: <LogOut size={16} strokeWidth={1.9} />, danger: true, onSelect: onLeave });
  if (onDelete) items.push({ label: 'Delete community', icon: <Trash2 size={16} strokeWidth={1.9} />, danger: true, onSelect: onDelete });
  return items;
}

/**
 * One community in the list. Design 146: the number of posts you have not read on this device (only
 * mentions of you while it is muted with mentions on), and «Muted» as icon and word.
 */
export function CommunityRow({ c, onOpen, onManage, onLeave, onDelete, mute, badge, onMute, onUnmute }: { c: Community; onOpen: () => void; onManage?: () => void; onLeave?: () => void; onDelete?: () => void; mute?: CommunityMute; badge?: CommunityBadge; onMute?: () => void; onUnmute?: () => void }) {
  const t = useT();
  const locale = useLocale();
  const members = c.membersCount || 1;
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const { handlers, consumeLongPress } = useContextMenuTrigger(setMenu);
  const muted = !!mute?.muted;
  const count = badge?.count ?? 0;
  const countLabel = count > 0 ? (badge?.mentionsOnly ? t(count === 1 ? "1 mention of you" : "{count} mentions of you", { count }) : t("{unreadCount} unread", { unreadCount: count })) : '';
  // The button's name is what a screen reader says: the number and «Muted» go in it too.
  const label = [t("Open {name}", { name: c.name }), countLabel, muted ? t("Community muted") : ''].filter(Boolean).join(', ');
  return (
    <li>
      {menu && <ContextMenu at={menu} items={rowMenu(c, onOpen, onManage, onLeave, onDelete, onMute && onUnmute ? { muted, onMute, onUnmute } : undefined)} label={t("{name} actions", { name: c.name })} onClose={() => setMenu(null)} />}
      <button type="button" {...handlers} style={{ WebkitTouchCallout: 'none' }} onClick={() => { if (!consumeLongPress()) onOpen(); }} aria-label={label} className="ld-row w-full focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/20 transition-colors text-left">
        <CommunityMark c={c} size={44} />
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="block ld-body truncate" style={{ fontWeight: 600 }}>{c.name}</span>
            {muted && <BellOff size={14} strokeWidth={1.9} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />}
          </span>
          <span className="block ld-meta tabular-nums truncate">
            {t(members === 1 ? "{count} member" : "{count} members", { count: members.toLocaleString(locale) })} · {c.isPrivate ? t("Private") : t("Public")}{c.myRole === 'ADMIN' ? t(" · You manage it") : c.myRole === 'MODERATOR' ? t(" · You moderate it") : ''}{c.postsReadOnly ? t(" · Read-only") : ''}{muted ? t(" · Muted") : ''}{c.moderationStatus === 'REMOVED' ? t(" · Removed by Ledger Chat") : c.moderationStatus === 'FROZEN' ? t(" · Frozen by Ledger Chat") : ''}
          </span>
          {c.description && (
            <span className="block ld-small truncate">{c.description}</span>
          )}
        </span>
        {count > 0 && (
          <span
            className="min-w-[24px] h-6 px-1.5 brand-count rounded-full flex items-center justify-center shrink-0 text-[12px] font-semibold tabular-nums"
            data-testid="community-unread"
            aria-hidden="true"
          >
            {badge?.mentionsOnly ? `@${badgeText(count)}` : badgeText(count)}
          </span>
        )}
        <ChevronRight size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />
      </button>
    </li>
  );
}

export const LedgerCommunitiesTab: React.FC<LedgerCommunitiesTabProps> = ({ myAddress, xmtpClient, onOpenCommunity, onManageCommunity, onCommunityRemoved, startCreate, onCreateStarted }) => {
  const t = useT();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [view, setView] = useState<'mine' | 'discover'>('mine');
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [isPrivate, setIsPrivate] = useState(true);
  const [joinLink, setJoinLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  // Design 134: after a join link that needs approval, a sheet that says what happens next (was a toast).
  const [requestSent, setRequestSent] = useState<{ name: string | null } | null>(null);
  const [publicOnes, setPublicOnes] = useState<Community[]>([]);
  const [search, setSearch] = useState('');
  // Design 142: the community links people sent you in your chats, collected on this device.
  const [received, setReceived] = useState<ReceivedInvitesState>(() => loadReceivedInvites(myAddress));
  const [showInvites, setShowInvites] = useState(false);
  // Design 146: mutes (device store, synced to your devices) and what is new, counted on this device.
  const [mutes, setMutes] = useState<Record<string, CommunityMute>>({});
  const [unread, setUnread] = useState<Record<string, CommunityUnread>>({});
  const [muting, setMuting] = useState<Community | null>(null);

  // Design 054: arriving from «New community» in the New chat sheet.
  useEffect(() => {
    if (!startCreate) return;
    setIsPrivate(true);
    setShowCreate(true);
    onCreateStarted?.();
  }, [startCreate, onCreateStarted]);

  useEffect(() => {
    const read = () => setReceived(loadReceivedInvites(myAddress));
    read();
    window.addEventListener(RECEIVED_INVITES_EVENT, read);
    return () => window.removeEventListener(RECEIVED_INVITES_EVENT, read);
  }, [myAddress]);

  const fetchMine = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/chat/communities', { credentials: 'include', headers: { 'x-web3-address': myAddress } });
      if (res.ok) setCommunities((await res.json()).communities || []);
    } catch { /* empty state covers it */ }
    setLoading(false);
  }, [myAddress]);

  const fetchPublic = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/communities?discover=true', { credentials: 'include', headers: { 'x-web3-address': myAddress } });
      if (res.ok) setPublicOnes((await res.json()).communities || []);
    } catch { /* empty state covers it */ }
  }, [myAddress]);

  useEffect(() => { fetchMine(); fetchPublic(); }, [fetchMine, fetchPublic]);

  // Design 146: read the mutes, clear the ones whose time is over, and read again when one ends,
  // when another device changes one, and when the app comes back to the front.
  const ids = communities.map((c) => c.id).join(',');
  useEffect(() => {
    if (!myAddress) return;
    const list = ids ? ids.split(',') : [];
    const me = myAddress.toLowerCase();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const get = (k: string) => getSynced(myAddress, k);
      for (const id of expiredCommunityMutes(list, get)) {
        const off = communityUnmuteChanges(id);
        if (off) setSynced(myAddress, off);
      }
      const next: Record<string, CommunityMute> = {};
      let nearest = Infinity;
      for (const id of list) {
        const m = readCommunityMute(get, id);
        if (!m.muted) continue;
        next[id] = m;
        if (m.until) nearest = Math.min(nearest, m.until);
      }
      setMutes(next);
      if (timer) clearTimeout(timer);
      if (Number.isFinite(nearest)) timer = setTimeout(read, Math.min(Math.max(nearest - Date.now(), 0) + 500, 24 * 3_600_000));
    };
    read();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<{ account: string; keys: string[] }>).detail;
      if (d?.account === me && d.keys.some(isCommunityMuteKey)) read();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') read(); };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [myAddress, ids]);

  // Design 146, form (a): the number per community, from the posts this device already holds (no
  // network, nothing new to our server). Read again when the app comes back to the front.
  useEffect(() => {
    let live = true;
    const count = () => {
      const client = xmtpClient ?? getOpenXmtpClient(myAddress);
      if (!client || !communities.length) return;
      void unreadByCommunity(communities, (gid) => readChannelPosts(client, gid, { held: true }), readLastRead, String(client?.inboxId ?? ''), myAddress)
        .then((r) => { if (live) setUnread(r); })
        .catch(() => { /* no number is shown */ });
    };
    count();
    const onVisible = () => { if (document.visibilityState === 'visible') count(); };
    // Reading a channel (also beside the list, on a computer) moves its mark: count again, once.
    let soon: ReturnType<typeof setTimeout> | undefined;
    const onRead = () => { if (soon) clearTimeout(soon); soon = setTimeout(count, 500); };
    // New posts reach this device's database through the messages stream: look again every minute
    // while the app is in front (a local read, nothing is asked from the network).
    const every = setInterval(() => { if (document.visibilityState === 'visible') count(); }, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(COMMUNITY_READ_EVENT, onRead);
    return () => {
      live = false;
      clearInterval(every);
      if (soon) clearTimeout(soon);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(COMMUNITY_READ_EVENT, onRead);
    };
  }, [communities, xmtpClient, myAddress]);

  const muteCommunity = (c: Community, choice: MuteChoice, notifyMentions: boolean) => {
    const changes = communityMuteChanges(c.id, choice, notifyMentions);
    setMuting(null);
    if (!changes || !myAddress) { toast.error(t("Could not mute on this device.")); return; }
    setSynced(myAddress, changes);
    // Read it back: with this device's storage blocked nothing was kept, and the toast must not say it was.
    const saved = readCommunityMute((k) => getSynced(myAddress, k), c.id);
    if (!saved.muted) { toast.error(t("Could not mute on this device.")); return; }
    setMutes((prev) => ({ ...prev, [c.id]: saved }));
    toast.success(t("Community muted"));
  };
  const unmuteCommunity = (c: Community) => {
    const changes = communityUnmuteChanges(c.id);
    if (changes && myAddress) setSynced(myAddress, changes);
    setMutes((prev) => { const next = { ...prev }; delete next[c.id]; return next; });
    toast.success(t("Community unmuted"));
  };

  /** Leave a community (member flow): DELETE /api/chat/communities/:id/members then also leave the XMTP group if present. */
  const handleLeave = useCallback(async (communityId: string) => {
    try {
      const res = await fetch(`/api/chat/communities/${communityId}/members`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-web3-address': myAddress },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(serverWords(d?.error, t("Could not leave. Try again."), t));
        return;
      }
      // Also leave the XMTP MLS group if the client is open.
      try {
        const client = xmtpClient ?? getOpenXmtpClient(myAddress);
        if (client) {
          const groups: any[] = await (client.conversations as any).listGroups?.() ?? [];
          const group: any = groups.find((g: any) => g.id === communityId || g.topic === communityId);
          if (group?.leave) await (group as any).leave();
        }
      } catch { /* XMTP leave is best-effort */ }
      toast.success(t("You left the community."));
      setCommunities(prev => prev.filter(c => c.id !== communityId));
      onCommunityRemoved?.(communityId);
    } catch {
      toast.error(t("Could not reach the server. Try again."));
    }
  }, [myAddress, xmtpClient, t, onCommunityRemoved]);

  /** Delete a community (owner/admin flow): DELETE /api/chat/communities/:id. */
  const handleDelete = useCallback(async (communityId: string) => {
    try {
      const res = await fetch(`/api/chat/communities/${communityId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-web3-address': myAddress },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(serverWords(d?.error, t("Could not delete. Try again."), t));
        return;
      }
      toast.success(t("Community deleted."));
      setCommunities(prev => prev.filter(c => c.id !== communityId));
      onCommunityRemoved?.(communityId);
    } catch {
      toast.error(t("Could not reach the server. Try again."));
    }
  }, [myAddress, t, onCommunityRemoved]);

  const join = async () => {
    let code = joinLink.trim();
    const m = code.match(/\/join\/([A-Z0-9]+)/i);
    if (m) code = m[1].toUpperCase();
    if (!code || joining) return;
    setJoining(true);
    try {
      const res = await fetch('/api/chat/communities/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-web3-address': myAddress },
        credentials: 'include',
        body: JSON.stringify({ joinCode: code }),
      });
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        forgetReceivedInvite(myAddress, code);
        if (d?.status === 'PENDING_APPROVAL') {
          setJoinLink(''); setShowJoin(false);
          setRequestSent({ name: requestedCommunityName(d) });
          return;
        }
        const id: string | undefined = d?.community?.id;
        await fetchMine();
        setJoinLink(''); setShowJoin(false);
        // Joining opens the community you joined.
        if (id) onOpenCommunity(id);
        else toast.success(t("You joined the community"));
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(serverWords(d.error, t("That invite did not work"), t));
      }
    } catch {
      toast.error(t("Could not reach the server. Try again."));
    } finally {
      setJoining(false);
    }
  };

  const q = search.trim().toLowerCase();
  const visiblePublic = publicOnes.filter(c => !q || c.name.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q));
  // An invitation to a community you are in (when you can see its code) is not shown.
  const invites = pendingInvites(received, communities.map(c => c.joinCode));
  const field = 'w-full min-h-[48px] px-4 py-3 rounded-[12px] lg-recessed border-2 border-transparent text-[15px] text-[#141900] placeholder:text-[#4b4f3b] outline-none focus:border-[#141900] focus:ring-2 focus:ring-[#141900]/10';

  return (
    <div className="flex-1 overflow-y-auto flex flex-col bg-transparent">
      <div className="lg-bar px-4 pt-3 pb-2 sticky top-0 z-10">
        <GlassTabs className="flex p-1 lg-recessed rounded-full" role="tablist" aria-label={t("Communities")}>
          {([['mine', 'Your communities'], ['discover', 'Find one']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`flex-1 min-h-[40px] text-[14px] font-semibold rounded-full transition-colors ${view === id ? 'lg-active-capsule text-[#141900]' : 'text-[#4b4f3b] hover:text-[#141900]'}`}
            >
              {t(label)}
            </button>
          ))}
        </GlassTabs>
        {view === 'mine' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 mt-3">
            <SecondaryButton onClick={() => setShowJoin(true)} className="flex-1 min-h-[44px] text-[15px]">
              {t("Join with an invite")}
            </SecondaryButton>
            <SecondaryButton onClick={() => setShowCreate(true)} className="flex-1 min-h-[44px] text-[15px]">
              {t("Start one")}
            </SecondaryButton>
          </div>
        ) : (
          <div className="mt-3"><SearchField value={search} onChange={setSearch} placeholder={t("Search public communities")} /></div>
        )}
      </div>

      {view === 'mine' && !loading && invites.length > 0 && (
        <div style={{ margin: '12px 16px 0' }}>
          <LdCard>
            <LdRow
              leading={<Mail size={18} aria-hidden="true" />}
              title={t("Invitations")}
              subtitle={invites.length === 1 ? t("1 from your chats") : t("{count} from your chats", { count: invites.length })}
              onClick={() => setShowInvites(true)}
            />
          </LdCard>
        </div>
      )}

      {view === 'mine' ? (
        loading ? (
          <p className="flex-1 px-5 py-8 ld-meta" role="status">{t("Loading your communities…")}</p>
        ) : communities.length === 0 ? (
          <EmptyState
            title={t("You are not in a community yet")}
            text={t("If someone sent you an invite, tap Join with an invite. You can also start one for a team, a project or friends.")}
            action={<PrimaryButton onClick={() => setShowJoin(true)} className="min-h-[48px] text-[15px]">{t("Join with an invite")}</PrimaryButton>}
          />
        ) : (
          <ul className="ld-card" style={{ margin: '12px 16px' }}>
            {communities.map(c => {
              const isOwnerOrAdmin = c.myRole === 'ADMIN' || !c.myRole;
              return (
                <CommunityRow
                  key={c.id}
                  c={c}
                  onOpen={() => onOpenCommunity(c.id)}
                  onManage={onManageCommunity ? () => onManageCommunity(c.id) : undefined}
                  onLeave={!isOwnerOrAdmin ? () => handleLeave(c.id) : undefined}
                  onDelete={isOwnerOrAdmin ? () => handleDelete(c.id) : undefined}
                  mute={mutes[c.id] ?? NOT_MUTED}
                  badge={communityBadge(unread[c.id], mutes[c.id] ?? NOT_MUTED)}
                  onMute={() => setMuting(c)}
                  onUnmute={() => unmuteCommunity(c)}
                />
              );
            })}
          </ul>
        )
      ) : (
        <>
          <SectionLabel>{visiblePublic.length === 1 ? t("1 public community") : t("{count} public communities", { count: visiblePublic.length })}</SectionLabel>
          {visiblePublic.length === 0 ? (
            <EmptyState
              title={q ? t("No matches") : t("No public communities yet")}
              text={q ? t("Try another word.") : t("Public communities can be found and joined by anyone.")}
              action={!q ? <SecondaryButton onClick={() => { setIsPrivate(false); setShowCreate(true); }}>{t("Create a public one")}</SecondaryButton> : undefined}
            />
          ) : (
            <ul className="ld-card" style={{ margin: '0 16px 12px' }}>
              {visiblePublic.map(c => <CommunityRow key={c.id} c={c} onOpen={() => onOpenCommunity(c.id)} />)}
            </ul>
          )}
        </>
      )}

      {showCreate && (
        <CreateCommunitySheet
          // The client is read each time: encrypted messaging may still be starting (the sheet waits).
          getClient={() => xmtpClient ?? getOpenXmtpClient(myAddress)}
          defaultPublic={!isPrivate}
          onClose={() => { setShowCreate(false); setIsPrivate(true); }}
          onCreated={(_id, priv) => { void fetchMine(); if (!priv) void fetchPublic(); }}
          onOpen={(id) => onOpenCommunity(id)}
        />
      )}

      <ReceivedInvitesSheet
        open={showInvites}
        myAddress={myAddress}
        invites={invites}
        onRemove={(code) => forgetReceivedInvite(myAddress, code)}
        onClose={() => setShowInvites(false)}
      />

      <CommunityMuteSheet
        open={!!muting}
        communityName={muting?.name ?? ''}
        onMute={(choice, notifyMentions) => { if (muting) muteCommunity(muting, choice, notifyMentions); }}
        onClose={() => setMuting(null)}
      />

      {requestSent && <JoinRequestSentSheet name={requestSent.name} onClose={() => setRequestSent(null)} />}

      <Sheet
        open={showJoin}
        onClose={() => setShowJoin(false)}
        title={t("Join a community")}
        subtitle={t("Paste the invite link or code you were sent")}
        footer={
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setShowJoin(false)} className="min-h-[48px] text-[15px] px-5">{t("Cancel")}</SecondaryButton>
            <PrimaryButton onClick={join} disabled={!joinLink.trim() || joining} className="min-h-[48px] text-[15px] px-5">{joining ? t("Joining") : t("Join")}</PrimaryButton>
          </div>
        }
      >
        <div className="px-5 pb-4">
          <input
            value={joinLink}
            onChange={e => setJoinLink(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') join(); }}
            placeholder={t("Invite link or code")}
            aria-label={t("Invite link or code")}
            autoFocus
            className={field}
          />
        </div>
      </Sheet>
    </div>
  );
};
