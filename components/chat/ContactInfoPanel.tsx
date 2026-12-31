'use client';
import { BoundedLRU } from '@/lib/core/BoundedLRU';
import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone, Video, Search, ChevronLeft, ChevronRight, X, Lock, Bell, Image as ImageIcon,
  Bluetooth, Star, Palette, Clock, KeyRound, Download, Trash2, Ban, Flag, Copy, Check, Wallet, Link as LinkIcon, Users, UserPlus, ShieldCheck,
} from 'lucide-react';
import { EncryptionInfoSheet } from './EncryptionInfoSheet';
import { usePostQuantum } from './usePostQuantum';
import { useNearContact } from '@/components/nearby/useNear';
import { wasVerified } from '@/lib/chat/verified-contacts';
import { setSynced, DEVICE_SYNC_EVENT, type DeviceSyncEventDetail } from '@/lib/sync/runtime';
import { setChatTimer, timerWords, useChatTimer } from '@/lib/chat/chat-timer';
import { WALLPAPER_OPTIONS } from './WallpaperPickerSheet';
import { agreementMessageKind, isAgreementMessage } from '@/lib/aztec/agreement-message';
import { GiftShelf } from '@/components/gifts/GiftShelf';
import { parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import { useT } from '@/lib/i18n/client';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { useCompactLayout } from '@/lib/layout/mobileViewport';
import { isPrivateNotesPeer } from '@/lib/chat/private-notes';
import { GoldTick } from '@/components/personhood/GoldTick';
import { useVerifiedName } from '@/lib/personhood/verified-names';
import { groupMetaLine, type GroupSummary } from '@/lib/chat/group-roster';
import { buildChatFiles, firstChatFilesTab, type ChatFilesTab } from '@/lib/chat/chat-files';
import { ChatFilesSheet } from './ChatFilesSheet';
import { ChatExportSheet } from './settings/ChatExportSheet';
import { mayAct, permissionsView, type GroupPermissionsRead } from '@/lib/chat/group-manage';
import { isPlaceholderName, publicName } from '@/lib/chat/public-name';
import { GroupPermissionsView } from './group/GroupPermissionsView';
import { AddPeopleView } from './group/AddPeopleView';
import { PinPrompt } from './pin/PinPrompt';
import { PinCreate } from './pin/PinCreate';
import { pinRecovery, pinState } from '@/lib/auth/pin-client';
import { chatIsLocked, setChatLock } from '@/lib/chat/chat-lock';

/**
 * Contact info for one chat, in two places that share one body (ContactInfoSections):
 *
 *   column  the details column beside the conversation on wide screens (ChatDetailsPanel), under the
 *           safety glyphs: About, Media and files, Personalization, Privacy, Actions.
 *   drawer  the same sections in a sheet from the right, on screens too narrow for the column.
 *
 * Mute is controlled by the chat when it passes isMuted and onToggleMute, so the Mute button in the
 * column, this toggle and the chat list always agree.
 */

const shortAddr = (addr: string) => (addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : '');
const initials = (name: string, addr: string) => {
  if (name && name !== shortAddr(addr)) return name.slice(0, 2).toUpperCase();
  return addr ? addr.slice(2, 4).toUpperCase() : 'XX';
};

const ICON = { size: 17, strokeWidth: 1.75, 'aria-hidden': true } as const;
/** The long times. A short one, chosen next to the text field, is the same time of the same chat: it is shown here too, first in the list. */
const TIMER_LABEL: Record<number, string> = { 0: 'Off', 86_400: '24 hours', 604_800: '7 days', 7_776_000: '90 days' };
const timerLabel = (s: number) => TIMER_LABEL[s] ?? timerWords(s);
const PAYMENT_PREFIXES = ['__PAYMENT__', '__ZK_MONEY_PAYMENT__', '__ZK_INVOICE__', '__ZK_TIP__', '__TIP__', '__ZK_STREAM__'];

function inner(content: string): string {
  return content.startsWith('__') && content.includes('__::') ? content.split('__::').pop() || '' : content;
}

/** What has been shared in the messages already loaded on this device. */
export function countShared(messages: { content?: unknown }[]) {
  let payments = 0;
  let files = 0;
  let links = 0;
  for (const m of messages) {
    if (typeof m.content !== 'string') continue;
    const c = inner(m.content);
    if (PAYMENT_PREFIXES.some((p) => c.startsWith(p)) || (isAgreementMessage(c) && agreementMessageKind(c) !== 'gift')) payments++;
    else if (parseAttachmentMessage(c) || c.startsWith('{"type":"hl.largefile"') || c.startsWith('[ATTACHMENT') || c.startsWith('__MEDIA__') || c.startsWith('[GIF]')) files++;
    else if (/https?:\/\/\S+/i.test(c) && !c.startsWith('__')) links++;
  }
  return { payments, files, links };
}

type PeerProfile = { bio?: string; avatarUrl?: string; displayName?: string };
const profileCache = new BoundedLRU<string, PeerProfile | null>({ max: 64, name: 'chat.profileCache' });

/** The peer's public profile, fetched once per address per page load. */
export function usePeerProfile(peerAddress: string): PeerProfile | null {
  const key = (peerAddress || '').toLowerCase();
  const [profile, setProfile] = useState<PeerProfile | null>(() => profileCache.get(key) ?? null);
  useEffect(() => {
    // Private Notes is not a person: never ask /api/user/profile about it.
    if (!key || isPrivateNotesPeer(key)) return;
    if (profileCache.has(key)) {
      setProfile(profileCache.get(key) ?? null);
      return;
    }
    let live = true;
    fetch(`/api/user/profile?walletAddress=${encodeURIComponent(peerAddress)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const u = data && (data.data || data.user || data.profile);
        const p: PeerProfile | null = u
          ? {
              bio: typeof u.bio === 'string' && u.bio.trim() && !u.bio.includes('Sovereign') ? u.bio.trim() : undefined,
              avatarUrl: u.avatarUrl || u.image || undefined,
              displayName: publicName({ displayName: u.displayName, chatName: u.chatName }) ?? undefined,
            }
          : null;
        profileCache.set(key, p);
        if (live) setProfile(p);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, peerAddress]);
  return profile;
}

// ─── Controls ────────────────────────────────────────────────────────────────

const Toggle = ({ value }: { value: boolean }) => (
  <span
    aria-hidden="true"
    className={`icon-btn w-[44px] h-[26px] rounded-full flex items-center px-[2px] transition-colors duration-150 shrink-0 ${value ? 'bg-[#141900]' : 'bg-[#d3d4ce]'}`}
  >
    <span className={`icon-btn w-[22px] h-[22px] rounded-full bg-white transition-transform duration-150 ${value ? 'translate-x-[18px]' : 'translate-x-0'}`} />
  </span>
);

const Row = ({
  icon, label, sublabel, value, onTap, danger = false, toggle, compact = false,
}: {
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  value?: string;
  onTap?: () => void;
  danger?: boolean;
  toggle?: boolean;
  compact?: boolean;
}) => {
  return ((
  <button
    type="button"
    onClick={onTap}
    disabled={!onTap}
    role={toggle !== undefined ? 'switch' : undefined}
    aria-checked={toggle !== undefined ? toggle : undefined}
    className={`w-full min-h-[48px] flex items-center gap-3 border-b border-[#f2ede4] last:border-0 text-left transition-colors ${
      compact ? 'py-2.5 px-1 -mx-1 rounded-lg hover:bg-[#f9f3ea]' : 'py-3 active:bg-[#f9f3ea]'
    } disabled:cursor-default`}
  >
    <span
      className={`${compact ? 'w-8 h-8 rounded-[9px]' : 'w-[34px] h-[34px] rounded-[10px]'} flex items-center justify-center shrink-0 ${
        danger ? 'bg-[#FFF4F4] text-[#C0362C]' : 'lg-recessed text-[#292e17]'
      }`}
    >
      {icon}
    </span>
    <span className="flex-1 min-w-0">
      <span className={`block ${compact ? 'text-[14px]' : 'text-[15px]'} font-medium leading-tight ${danger ? 'text-[#C0362C]' : 'text-[#141900]'}`}>{label}</span>
      {sublabel && <span className="block text-[12px] text-[#626554] mt-0.5 leading-snug">{sublabel}</span>}
    </span>
    <span className="flex items-center gap-2 shrink-0">
      {value && <span className="text-[13.5px] text-[#626554] tabular-nums">{value}</span>}
      {toggle !== undefined ? <Toggle value={toggle} /> : onTap && !danger ? <ChevronRight size={16} strokeWidth={1.75} className="text-[#d3d4ce]" aria-hidden="true" /> : null}
    </span>
  </button>
));
};

const Group = ({ title, footer, variant, children }: { title?: string; footer?: string; variant: 'drawer' | 'column'; children: React.ReactNode }) => (
  <section aria-label={title} className={variant === 'column' ? '' : 'mb-5'}>
    {title && (
      <h4 className={variant === 'column' ? 'ld-label px-1 !mb-2' : 'text-[12.5px] font-semibold text-[#626554] px-1 mb-1.5'}>
        {title}
      </h4>
    )}
    {/* The desktop column (design 061) groups its rows in cards; the sheet keeps its glass group. */}
    <div className={variant === 'column' ? 'ld-card flex flex-col px-3' : 'lg-group rounded-[18px] overflow-hidden px-4'}>{children}</div>
    {footer && <p className="text-[12px] text-[#626554] px-1 mt-2 leading-relaxed">{footer}</p>}
  </section>
);

export const ContactInfoModal = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => {
  const tr = useT();
  // Back closes this dialog only; the Contact info panel underneath stays open.
  useBackLayer(true, onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Portalled to <body>: inside the drawer (transformed, overflow-clipped) WebKit cut it in half.
  return ((
  <BodyPortal>
  <div className="lg-scrim fixed inset-0 z-[260000] flex items-center justify-center p-3" onClick={onClose}>
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      onClick={(e) => e.stopPropagation()}
      className="lg-sheet rounded-[28px] w-[min(calc(100vw-24px),420px)] flex flex-col max-h-[85dvh] overflow-hidden"
    >
      <div className="flex items-center justify-between px-5 h-[60px] border-b border-black/[0.06]">
        <h3 className="font-semibold text-[16px] text-[#141900]">{title}</h3>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="lg-orb tap-b w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-[#141900]">
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>
      <div className="p-5 overflow-y-auto overscroll-contain pb-[max(20px,env(safe-area-inset-bottom))]">{children}</div>
    </motion.div>
  </div>
  </BodyPortal>
));
};

// ─── Sections ────────────────────────────────────────────────────────────────

export interface ContactInfoSectionsProps {
  peerAddress: string;
  displayName: string;
  myAddress: string;
  messages?: any[];
  variant: 'drawer' | 'column';
  onBlock: () => void;
  /** Report this account to moderation (design 195; App Store 1.2). */
  /** Opens the gifts to give one to this person. */
  onGift?: () => void;
  onReport?: () => void;
  onClearChat?: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
  /** The signed-in XMTP client, for the device-based safety number. */
  client?: any;
  /**
   * Design 106: this chat is a group. Members replace About (a group has no wallet address), and
   * Verify encryption is not offered (the safety number compares two people). Absent for a person.
   */
  group?: GroupSummary;
}

export function ContactInfoSections({
  peerAddress, displayName, myAddress, messages = [], variant, onBlock, onGift, onReport, onClearChat, isMuted: mutedProp, onToggleMute, client, group,
}: ContactInfoSectionsProps) {
  const tr = useT();
  const money = useMoneyInApp();
  const key = (peerAddress || '').toLowerCase();
  const compact = variant === 'column';
  const profile = usePeerProfile(peerAddress);
  const [lockChat, setLockChat] = useState(false);
  // Locking asks for the PIN first, or for a new one: nobody closes a chat with a PIN they do not have (31 Dec 2026).
  const [pinAsk, setPinAsk] = useState<'looking' | 'enter' | 'create' | null>(null);
  const [mutedLocal, setMutedLocal] = useState(false);
  const [isFav, setIsFav] = useState(false);
  const disappearing = useChatTimer(peerAddress);
  const [toast, setToast] = useState<string | null>(null);
  const [modal, setModal] = useState<'disappearing' | 'wallpaper' | 'encryption' | 'export' | 'permissions' | 'add' | null>(null);
  // Designs 108 and 109: the group's policy and your role, read once on this device to offer «Add people».
  const manage = group?.manage;
  const [groupPerm, setGroupPerm] = useState<GroupPermissionsRead | null>(null);
  const readPerm = manage?.readPermissions;
  useEffect(() => {
    setGroupPerm(null);
    if (!readPerm) return;
    let live = true;
    readPerm().then((r) => { if (live) setGroupPerm(r); }).catch(() => {});
    return () => { live = false; };
  }, [readPerm]);
  const groupView = groupPerm ? permissionsView(groupPerm.permissions) : null;
  const canAdd = !!groupView && !!groupPerm && mayAct(groupView.addPeople, groupPerm) === true;
  // Design 060: Files and links of this chat, opened on one of its tabs.
  const [filesTab, setFilesTab] = useState<ChatFilesTab | null>(null);
  const controlled = mutedProp !== undefined && !!onToggleMute;
  const pq = usePostQuantum(client, peerAddress, !!group);
  // Messages by Bluetooth with this person (lib/nearby): only in the Android app.
  const near = useNearContact(client, myAddress, peerAddress, displayName, !!group);
  const tapNear = async () => {
    const r = await near!.tap();
    if (r === 'open') { window.location.assign('/nearby'); return; }
    setToast(r === 'ready' ? tr("Ready. You can write to each other with no internet") : r === 'asked' ? tr("Done. When {name} turns it on too, you can write with no internet", { name: displayName }) : r === 'off' ? tr("Nearby messages turned off for this contact") : tr("Could not change it. It needs internet"));
  };
  const nearSublabel = !near ? undefined
    : near.with === 'turn-on' ? tr("By Bluetooth, with no internet. Turn it on in Nearby")
      : near.with === 'ready' ? tr("Ready: it works with no internet")
        : near.with === 'asked' ? tr("Waiting for {name} to turn it on too", { name: displayName })
          : near.with === 'they-asked' ? tr("{name} has it on. Turn it on to write with no internet", { name: displayName })
            : tr("By Bluetooth, with no internet");
  const togglePq = async () => {
    if (!pq) return;
    const r = await pq.toggle();
    setToast(r === 'on' ? tr("Post-quantum encryption turned on") : r === 'off' ? tr("Post-quantum encryption turned off") : tr("Could not change post-quantum encryption"));
  };
  const pqSublabel = !pq
    ? undefined
    : pq.status?.state === 'active'
      ? tr("On: new messages also use X-Wing (ML-KEM-768 + X25519)")
      : pq.status?.state === 'waiting'
        ? tr("Waiting for {value} device(s), yours or theirs, to turn it on", { value: pq.status.missing })
        : tr("Adds X-Wing (ML-KEM-768 + X25519) inside the current encryption");
  const isMuted = controlled ? !!mutedProp : mutedLocal;

  const shared = useMemo(() => countShared(messages), [messages]);
  const selfInboxId: string | undefined = client?.inboxId;
  const filesSelf = useMemo(() => ({ inboxId: selfInboxId, address: myAddress }), [selfInboxId, myAddress]);
  const chatFiles = useMemo(() => buildChatFiles(messages, filesSelf), [messages, filesSelf]);

  const readLocalPrefs = () => {
    try {
      setLockChat(chatIsLocked(key));
      setMutedLocal(!!localStorage.getItem('ledger_muted_' + key));
      let favs: string[] = [];
      try { favs = JSON.parse(localStorage.getItem('ledger_favourites') || '[]'); } catch {}
      setIsFav(favs.includes(key));
    } catch {}
  };

  useEffect(() => {
    readLocalPrefs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Mute, lock, timer and favourite follow the account to its other devices (lib/sync).
  useEffect(() => {
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (d?.source === 'remote' && d.keys.some((k) => k.endsWith(':' + key))) readLocalPrefs();
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const syncFlag = (ns: 'muted' | 'fav', on: boolean) => {
    if (myAddress) setSynced(myAddress, { [`${ns}:${key}`]: on ? true : null });
  };

  const toggleMute = () => {
    if (controlled) {
      onToggleMute!();
      setToast(isMuted ? tr("Notifications unmuted") : tr("Notifications muted"));
      return;
    }
    const v = !mutedLocal;
    setMutedLocal(v);
    syncFlag('muted', v);
    try { if (v) localStorage.setItem('ledger_muted_' + key, '1'); else localStorage.removeItem('ledger_muted_' + key); } catch {}
    setToast(v ? tr("Notifications muted") : tr("Notifications unmuted"));
  };

  const putLock = (on: boolean) => {
    setPinAsk(null);
    setLockChat(on);
    setChatLock(myAddress, key, on);
    setToast(on ? tr("Chat locked. Opening it asks for your PIN") : tr("Chat unlocked"));
  };
  const toggleLock = async () => {
    if (pinAsk) return;
    if (lockChat) { putLock(false); return; }
    setPinAsk('looking');
    const is = await pinState();
    if (is === 'set') setPinAsk('enter');
    else if (is === 'none') setPinAsk('create');
    else {
      setPinAsk(null);
      setToast(is === 'nosession' ? tr("Your session has ended. Sign in again to lock this chat.") : tr("Could not reach the server, so the chat is not locked."));
    }
  };

  const toggleFav = () => {
    syncFlag('fav', !isFav);
    let favs: string[] = [];
    try { favs = JSON.parse(localStorage.getItem('ledger_favourites') || '[]'); } catch {}
    try {
      if (isFav) localStorage.setItem('ledger_favourites', JSON.stringify(favs.filter((f) => f !== key)));
      else localStorage.setItem('ledger_favourites', JSON.stringify(Array.from(new Set([...favs, key]))));
    } catch {}
    setIsFav(!isFav);
    setToast(isFav ? tr("Removed from favorites") : tr("Added to favorites"));
  };

  const exportChat = () => {
    const lines = messages
      .filter((m: any) => typeof m.content === 'string' && (!m.content.startsWith('__') || m.content.startsWith('__BURN_')))
      .map((m: any) => {
        const t = new Date(typeof m.sentAtNs === 'number' ? m.sentAtNs : m.sent || m.sentAt || Date.now()).toLocaleString();
        const mine = m.isMe || (m.senderAddress || '').toLowerCase() === (myAddress || '').toLowerCase();
        return `[${t}] ${mine ? 'Me' : displayName}: ${String(m.content).replace(/^__BURN_\d+__::/, '')}`;
      });
    if (!lines.length) { setToast(tr("Nothing to export yet")); return; }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-${key.slice(0, 8)}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setToast(tr("Chat exported as a text file"));
  };

  const copyAddress = () => {
    navigator.clipboard?.writeText(peerAddress).then(() => setToast(tr("Wallet address copied")), () => setToast(tr("Copy is not available here")));
  };

  const chooseTimer = (seconds: number) => {
    const kept = setChatTimer(myAddress, key, seconds || null);
    setModal(null);
    setToast(!kept ? tr("Could not save.") : seconds ? tr("Timer saved") : tr("Timer is off"));
  };

  const g = { variant } as const;

  return (
    <>
      <div className={compact ? 'flex flex-col gap-5' : 'flex flex-col'}>
        {group ? (
          <Group title={tr("Members")} {...g}>
            {/* Read from the group's member list on this device. 108: «Add people» only when the group's policy lets you. */}
            <Row compact={compact} icon={<Users {...ICON} />} label={tr("Members")} sublabel={group.roster ? group.membersLine : tr("Shown once the group has synced on this device.")} value={group.roster ? String(group.roster.count) : undefined} />
            {manage && canAdd && <Row compact={compact} icon={<UserPlus {...ICON} />} label={tr("Add people")} sublabel={tr("From your contacts")} onTap={() => setModal('add')} />}
            {/* 109: the group's permissions, shown and never changed. */}
            {manage && <Row compact={compact} icon={<ShieldCheck {...ICON} />} label={tr("Permissions")} sublabel={tr("Who can add people and change the group's details")} onTap={() => setModal('permissions')} />}
            <Row compact={compact} icon={<Star {...ICON} />} label={tr("Favorite chat")} toggle={isFav} onTap={toggleFav} />
          </Group>
        ) : (
        <Group title={tr("About")} {...g}>
          {profile?.bio && <p className="py-3 text-[14px] leading-relaxed text-[#292e17] border-b border-[#f2ede4]">{profile.bio}</p>}
          <Row compact={compact} icon={<Copy {...ICON} />} label={tr("Wallet address")} sublabel={tr("Tap to copy")} value={shortAddr(peerAddress)} onTap={copyAddress} />
          <Row compact={compact} icon={<Star {...ICON} />} label={tr("Favorite contact")} toggle={isFav} onTap={toggleFav} />
        </Group>
        )}

        {!group && <GiftShelf address={peerAddress} onGive={onGift} />}

        <Group title={tr("Media and files")} {...g}>
          <Row compact={compact} icon={<ImageIcon {...ICON} />} label={tr("Photos and files")} value={String(chatFiles.media.length + chatFiles.files.length)} onTap={() => setFilesTab(firstChatFilesTab(chatFiles))} />
          {money && <Row compact={compact} icon={<Wallet {...ICON} />} label={tr("Payments")} value={String(shared.payments)} />}
          <Row compact={compact} icon={<LinkIcon {...ICON} />} label={tr("Links")} value={String(chatFiles.links.length)} onTap={() => setFilesTab('links')} />
        </Group>

        <Group title={tr("Personalization")} {...g}>
          <Row compact={compact} icon={<Palette {...ICON} />} label={tr("Chat wallpaper")} sublabel={tr("A background for this chat only")} onTap={() => setModal('wallpaper')} />
        </Group>

        <Group title={tr("Privacy")} footer={tr("Mute, timer and lock apply on every device signed in to this account.")} {...g}>
          <Row compact={compact} icon={<Bell {...ICON} />} label={tr("Mute notifications")} toggle={isMuted} onTap={toggleMute} />
          <Row compact={compact} icon={<Clock {...ICON} />} label={tr("Disappearing messages")} value={tr(timerLabel(disappearing))} onTap={() => setModal('disappearing')} />
          <Row compact={compact} icon={<Lock {...ICON} />} label={tr("Lock chat with PIN")} toggle={lockChat} onTap={() => void toggleLock()} />
          {near && <Row compact={compact} icon={<Bluetooth {...ICON} />} label={tr("Nearby messages")} sublabel={nearSublabel} toggle={near.with === 'turn-on' ? undefined : near.with === 'ready' || near.with === 'asked'} onTap={() => void tapNear()} />}
          {pq && <Row compact={compact} icon={<KeyRound {...ICON} />} label={tr("Post-quantum encryption")} sublabel={pqSublabel} toggle={pq.status?.state !== 'off'} onTap={pq.busy ? undefined : togglePq} />}
          {!group && <Row compact={compact} icon={<KeyRound {...ICON} />} label={tr("Verify encryption")} sublabel={wasVerified(peerAddress) ? tr("Verified on this device. Check the safety number again") : tr("Compare your safety number with them")} onTap={() => setModal('encryption')} />}
        </Group>

        <Group title={tr("Actions")} {...g}>
          {/* Design 216: the whole chat on this device, encrypted with a passphrase; plain text stays as a second choice. */}
          <Row compact={compact} icon={<Download {...ICON} />} label={tr("Export chat")} sublabel={tr("A file encrypted with a passphrase you choose")} onTap={() => setModal('export')} />
          {onClearChat && <Row compact={compact} icon={<Trash2 {...ICON} />} label={tr("Clear chat")} danger onTap={onClearChat} />}
          {onReport && <Row compact={compact} icon={<Flag {...ICON} />} label={tr("Report account")} danger onTap={onReport} />}
          <Row compact={compact} icon={<Ban {...ICON} />} label={tr("Block contact")} danger onTap={onBlock} />
        </Group>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#141900] lg-ink text-white px-5 h-11 rounded-full flex items-center gap-2.5 z-[250003]"
          >
            <Check size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[14px] font-medium">{toast}</span>
          </motion.div>
        )}

        {modal === 'disappearing' && (
          <ContactInfoModal title={tr("Disappearing messages")} onClose={() => setModal(null)}>
            <div className="flex flex-col gap-2.5">
              <p className="text-[13px] text-[#626554] mb-1 leading-relaxed">
                {group
                  ? tr("Messages you send in this group from now on disappear for everyone after the time you choose. Messages already sent are not affected.")
                  : tr("New messages in this chat disappear for both of you after the time you choose. Messages already sent are not affected.")}
              </p>
              {[...new Set([0, disappearing, 86_400, 604_800, 7_776_000])].map((opt) => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => chooseTimer(opt)}
                  aria-pressed={disappearing === opt}
                  className="flex items-center justify-between min-h-[52px] px-4 rounded-xl lg-card hover:border-[#141900] transition-colors"
                >
                  <span className="text-[15px] font-semibold text-[#141900]">{tr(timerLabel(opt))}</span>
                  <span className={`icon-btn w-5 h-5 rounded-full border-2 flex items-center justify-center ${disappearing === opt ? 'border-[#141900]' : 'border-[#d3d4ce]'}`}>
                    {disappearing === opt && <span className="w-2.5 h-2.5 bg-[#141900] rounded-full" />}
                  </span>
                </button>
              ))}
            </div>
          </ContactInfoModal>
        )}

        {modal === 'export' && (
          <ContactInfoModal title={tr("Export a chat")} onClose={() => setModal(null)}>
            <ChatExportSheet
              peer={peerAddress}
              name={displayName}
              account={myAddress}
              onClose={() => setModal(null)}
              onPlainText={() => { setModal(null); exportChat(); }}
            />
          </ContactInfoModal>
        )}

        {modal === 'permissions' && manage && (
          <ContactInfoModal title={tr("Permissions")} onClose={() => setModal(null)}>
            <GroupPermissionsView groupName={displayName} read={manage.readPermissions} />
          </ContactInfoModal>
        )}

        {modal === 'add' && manage && group && (
          <ContactInfoModal title={tr("Add people")} onClose={() => setModal(null)}>
            <AddPeopleView groupName={displayName} roster={group.roster} self={myAddress} manage={manage} onClose={() => setModal(null)} />
          </ContactInfoModal>
        )}

        {filesTab && (
          <ChatFilesSheet
            key="chat-files"
            messages={messages}
            self={filesSelf}
            title={displayName}
            peerLabel={group ? undefined : displayName}
            initialTab={filesTab}
            onClose={() => setFilesTab(null)}
          />
        )}

        {modal === 'wallpaper' && (
          <ContactInfoModal title={tr("Chat wallpaper")} onClose={() => setModal(null)}>
            <p className="text-[13px] text-[#626554] mb-3 leading-relaxed">{tr("Choose a background for your chat with {displayName}.", { displayName })}</p>
            <div className="grid grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {WALLPAPER_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => {
                    try {
                      const stored = JSON.parse(localStorage.getItem('ledger_conv_wallpapers') || '{}');
                      if (opt.id === 'default' || opt.background === 'default') delete stored[key];
                      else stored[key] = opt.background;
                      localStorage.setItem('ledger_conv_wallpapers', JSON.stringify(stored));
                      window.dispatchEvent(new CustomEvent('ledger_wallpaper_changed', { detail: { peer: key, bg: opt.id === 'default' ? 'default' : opt.background } }));
                      if (myAddress) setSynced(myAddress, { [`wallpaper:${key}`]: opt.id === 'default' ? null : opt.id });
                    } catch {}
                    setModal(null);
                    setToast(tr("Wallpaper updated for {displayName}", { displayName }));
                  }}
                  className="rounded-xl overflow-hidden border border-[#e8e8e6] hover:border-[#141900] transition-colors text-left"
                >
                  <div className="w-full h-14" style={opt.preview} />
                  <div className="bg-white px-1.5 py-1 text-center">
                    <span className="text-[12px] font-medium text-[#141900] truncate block">{tr(opt.label)}</span>
                  </div>
                </button>
              ))}
            </div>
          </ContactInfoModal>
        )}
      </AnimatePresence>
      {pinAsk === 'enter' && (
        <BodyPortal>
          <PinPrompt
            title={tr("Enter your PIN")}
            subtitle={tr("It is the one this chat will ask for.")}
            onUnlock={() => putLock(true)}
            onCancel={() => setPinAsk(null)}
            onNeedsSetup={() => setPinAsk('create')}
            recover={pinRecovery(myAddress)}
          />
        </BodyPortal>
      )}
      {pinAsk === 'create' && (
        <BodyPortal>
          <PinCreate
            title={tr("Choose your PIN")}
            subtitle={tr("Six digits, the same for every chat you lock.")}
            onCreated={() => putLock(true)}
            onExists={() => setPinAsk('enter')}
            onCancel={() => setPinAsk(null)}
          />
        </BodyPortal>
      )}
      <EncryptionInfoSheet
        open={modal === 'encryption'}
        onClose={() => setModal(null)}
        peerName={displayName}
        myAddress={myAddress}
        peerAddress={peerAddress}
        serverCount={messages.filter((m: any) => m.viaServer).length}
        client={client}
      />
    </>
  );
}

// ─── Drawer ──────────────────────────────────────────────────────────────────

interface ContactInfoPanelProps {
  peerAddress: string;
  peerName: string;
  myAddress: string;
  messages?: any[];
  onClose: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onSearch: () => void;
  onBlock: () => void;
  /** Opens the gifts to give one to this person. */
  onGift?: () => void;
  onReport?: () => void;
  onClearChat?: () => void;
  onAddToGroup?: () => void;
  groups?: Array<{ id: string; name: string }>;
  isMuted?: boolean;
  onToggleMute?: () => void;
  client?: any;
  /** Opens the private payment to this person (design 073). Absent when payments are off. */
  onPay?: () => void;
  /** Design 106: the chat is a group (see ContactInfoSectionsProps.group). */
  group?: GroupSummary;
}

export const ContactInfoPanel: React.FC<ContactInfoPanelProps> = ({
  peerAddress, peerName, myAddress, messages = [], onClose, onVoiceCall, onVideoCall, onSearch, onBlock, onGift, onReport, onClearChat, isMuted, onToggleMute, client, onPay, group,
}) => {
  const tr = useT();
  const profile = usePeerProfile(peerAddress);
  // A person verified with ZKPassport is always shown with the name of their document and the gold tick.
  const verifiedPerson = useVerifiedName(peerAddress);
  // `peerName` is the name the chat shows (the one you saved, or theirs). Their profile first made the same
  // person change name between the chat and this panel.
  const displayName = verifiedPerson.name || (isPlaceholderName(peerName) ? profile?.displayName : peerName) || shortAddr(peerAddress);
  // Phones and screens under 1024 px: the panel covers the whole screen, edge to edge.
  const compact = useCompactLayout();
  const quick = [
    { label: tr("Audio"), icon: <Phone size={20} strokeWidth={1.75} aria-hidden="true" />, onClick: onVoiceCall },
    { label: tr("Video"), icon: <Video size={20} strokeWidth={1.75} aria-hidden="true" />, onClick: onVideoCall },
    { label: tr("Search"), icon: <Search size={20} strokeWidth={1.75} aria-hidden="true" />, onClick: onSearch },
    ...(onPay ? [{ label: tr("Pay"), icon: <Wallet size={20} strokeWidth={1.75} aria-hidden="true" />, onClick: onPay }] : []),
  ];

  return (
    <BodyPortal>
      <motion.div key="contact-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} className={`fixed inset-0 z-[250000] ${compact ? 'bg-white' : 'lg-scrim'}`} aria-hidden="true" />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={group ? tr("Group info") : tr("Contact info")}
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
        data-hl-side-panel={compact ? '' : undefined}
        style={compact ? { height: '100dvh' } : undefined}
        className={compact
          ? 'lg-canvas fixed inset-0 z-[250001] w-full max-w-none flex flex-col'
          : 'lg-canvas lg-drawer fixed inset-y-0 right-0 z-[250001] w-[400px] max-w-[100vw] flex flex-col'}
      >
        <div className="lg-bar sticky top-0 z-10 min-h-[60px] pt-[max(8px,env(safe-area-inset-top))] pb-1 flex items-center gap-2 px-2 shrink-0">
          {/* Phones: a full screen, so back; wide screens: a drawer, so close. */}
          <button type="button" onClick={onClose} aria-label={compact ? tr("Back") : tr("Close")} className="lg-orb tap-b w-11 h-11 min-w-[44px] flex items-center justify-center rounded-full text-[#141900]">
            {compact ? <ChevronLeft size={24} strokeWidth={1.9} /> : <X size={22} strokeWidth={1.75} />}
          </button>
          <h2 className="text-[16px] font-semibold text-[#141900]">{group ? tr("Group info") : tr("Contact info")}</h2>
        </div>

        <div data-hl-scroll className="flex-1 overflow-y-auto overscroll-contain pb-[max(28px,env(safe-area-inset-bottom))]">
          <div className="pt-7 pb-6 px-4 flex flex-col items-center mb-2">
            <div className="mb-4 flex items-center justify-center leading-none"><UserAvatar address={peerAddress} photo={profile?.avatarUrl} size={112} /></div>
            <h1 className="text-[24px] text-[#141900] text-center inline-flex items-center justify-center gap-1.5 max-w-full font-display font-normal leading-[1.25] tracking-[-0.045em]"><span className="truncate">{displayName}</span>{verifiedPerson.verified ? <GoldTick size={22} /> : null}</h1>
            {/* A group shows how many are in it (design 106), never its id. */}
            {group ? <p className="ld-meta !mt-1" data-testid="group-meta">{groupMetaLine(group.roster, tr)}</p>
              : displayName !== shortAddr(peerAddress) && <p className="text-[14px] text-[#626554] font-mono tabular-nums mt-1">{shortAddr(peerAddress)}</p>}
            {verifiedPerson.verified ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-[#6e470c] bg-gradient-to-b from-[#fdf5e6] to-[#f6e7bf] ring-1 ring-[#e2c67f]">
                <GoldTick size={13} />{tr("Identity verified with ZKPassport")}
              </p>
            ) : null}
            <div className={`mt-5 grid ${quick.length === 4 ? 'grid-cols-4 max-w-[380px]' : 'grid-cols-3 max-w-[300px]'} gap-2 w-full`}>
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={q.onClick} className="lg-tile h-[68px] rounded-2xl text-[#141900] flex flex-col items-center justify-center gap-1.5 active:scale-[0.97] transition">
                  {q.icon}
                  <span className="text-[12.5px] font-semibold leading-none">{q.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="px-4 pb-6">
            <ContactInfoSections
              variant="drawer"
              peerAddress={peerAddress}
              displayName={displayName}
              myAddress={myAddress}
              messages={messages}
              onBlock={onBlock}
              onGift={onGift}
              onReport={onReport}
              onClearChat={onClearChat}
              isMuted={isMuted}
              onToggleMute={onToggleMute}
              client={client}
              group={group}
            />
          </div>
        </div>
      </motion.aside>
    </BodyPortal>
  );
};
