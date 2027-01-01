'use client';
/**
 * The bar at the top of a conversation, without data: back (phones), who you talk to with their
 * presence, Verify, voice, video, Pay and More. LedgerChatV2 passes the values and the handlers;
 * the More menu comes in as `menu` because its entries act on the whole chat. Pure, so the chat
 * harness (/chat?e2e=conversation) mounts the same markup, and the design pass (059–103) changes
 * one file. The glass (lg-bar, lg-orb, lg-ink) stays: The operator, 14 Dec 2026.
 */
import React from 'react';
import { ChevronLeft, Flame, MoreVertical, Phone, ShieldCheck, Timer, Video, Wallet } from 'lucide-react';
import { GoldTick } from '@/components/personhood/GoldTick';
import { PresenceLine } from '@/components/chat/PresenceLine';
import { useT } from '@/lib/i18n/client';

export interface ConversationHeaderProps {
  displayName: string;
  avatar: React.ReactNode;
  verified: boolean;
  online: boolean;
  typing: boolean;
  /** The line under the name when the person is neither typing nor online. */
  idle: string;
  disappearing: boolean;
  secret: boolean;
  /** The safety number was compared with this person (lib/chat/verified-contacts.ts). */
  verifiedE2E: boolean;
  /** Null hides Pay (payments switched off in Settings). */
  pay: { title: string; onPay: () => void } | null;
  menuOpen: boolean;
  menu: React.ReactNode;
  onBack: () => void;
  onOpenContactInfo: () => void;
  onVerify: () => void;
  onVoiceCall: () => void;
  onVideoCall: () => void;
  onToggleMenu: () => void;
  /**
   * A group chat (designs 106 and 107): the name opens the group's info, and Verify is not shown,
   * because the safety number compares two people (lib/chat/verified-contacts.ts).
   */
  group?: boolean;
  /**
   * Design 230: 'dark' under a dark chat theme (lib/chat/themes.ts chromeTone). The bar's glass and
   * its colours follow the --ld-* and --lg-* tokens, which data-ld-tone turns dark for this bar only.
   */
  tone?: 'dark';
}

export function ConversationHeader(p: ConversationHeaderProps) {
  const tr = useT();
  return (
    <div className="lg-bar h-[72px] pl-2 pr-3 max-[392px]:pl-1 max-[392px]:pr-1.5 md:pl-5 md:pr-5 flex items-center justify-between gap-2 shrink-0 z-30 relative" data-conversation-header="" data-ld-tone={p.tone}>
      <div className="flex items-center gap-1 min-w-0">
        <button type="button" onClick={p.onBack} className="icon-btn tap-b min-[900px]:hidden w-10 h-10 rounded-full lg-orb flex items-center justify-center text-[var(--ld-ink)]" aria-label={tr("Back to chats")}>
          <ChevronLeft size={22} strokeWidth={1.9} />
        </button>
        <button type="button" onClick={p.onOpenContactInfo} className="flex items-center gap-3 min-w-0 rounded-xl px-1.5 max-[392px]:gap-2 max-[392px]:px-0.5 py-1 hover:bg-[var(--ld-subtle)] transition-colors text-left">
          <div className="relative shrink-0 flex max-[299px]:hidden items-center justify-center leading-none">
            {p.avatar}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--ld-ink)] flex items-center gap-1.5 truncate">
              <span className="truncate">{p.displayName}</span>
              {p.verified ? <GoldTick size={16} /> : null}
              {p.disappearing && (
                <Timer size={13} strokeWidth={2} className="text-[var(--ld-text-3)] shrink-0" aria-label={tr("Disappearing messages on")} />
              )}
              {p.secret && (
                <Flame size={13} strokeWidth={2} className="text-[#c0362c] shrink-0" aria-label={tr("Secret chat on")} />
              )}
            </span>
            <PresenceLine typing={p.typing} online={p.online} idle={p.idle} />
          </div>
          {/* The name is what is on the button, and then what it opens: "tap Ana" works by voice (WCAG 2.5.3). */}
          <span className="sr-only">{p.group ? tr("Group info") : tr("Contact info")}</span>
        </button>
      </div>

      {/* The actions stand in one body of glass, as in the bars of iOS 26 (26 Dec 2026); Pay, on wide screens, is its own. Who it is
          comes first: up to 392 px (every phone since 1 Jan 2027, shown 12 % larger by app/layout.tsx) the margins are tighter, so that the name
          keeps its room, and a button of 40 is a finger of 44.
          With large text (Chrome on Android makes the page narrower) Verify stays in the menu and in the contact's sheet,
          and, larger still, so do the two calls. Under 300 px the picture gives its place to the name: an address did not fit whole. */}
      <div className="relative flex items-center gap-2 shrink-0">
        {p.pay && (
          <button type="button" onClick={p.pay.onPay} className="hidden lg:flex h-[42px] px-4 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] text-white text-[14px] font-semibold items-center gap-2 transition-colors" title={p.pay.title} aria-label={tr("Send a private payment")}>
            <Wallet size={17} strokeWidth={1.8} aria-hidden="true" />{" "}{tr("Pay")}
          </button>
        )}
        <div className="lg-cluster flex items-center">
          {/* Verify: compare the safety number with this person (lib/chat/verified-contacts.ts). */}
          {!p.group && <button type="button" onClick={p.onVerify} className="icon-btn max-[339px]:hidden tap-b h-10 md:h-[42px] px-2.5 [@media(any-pointer:coarse)_and_(min-width:340px)_and_(max-width:392px)]:px-[11px] [@media(any-pointer:coarse)_and_(min-width:393px)]:px-[13px] md:px-3 rounded-full hover:bg-[var(--ld-subtle)] inline-flex items-center gap-1.5 text-[var(--ld-ink)] text-[13.5px] font-semibold transition-colors" title={tr("Verify encryption")} aria-label={tr("Verify encryption with this person")} data-testid="verify-button">
            <ShieldCheck size={18} strokeWidth={1.8} className={p.verifiedE2E ? 'ld-mark-ok' : ''} />
            <span className="hidden sm:inline">{p.verifiedE2E ? tr("Verified") : tr("Verify")}</span>
          </button>}
          <button type="button" onClick={p.onVoiceCall} className="icon-btn max-[259px]:hidden tap-b w-10 h-10 [@media(any-pointer:coarse)_and_(min-width:321px)_and_(max-width:392px)]:w-[40px] [@media(any-pointer:coarse)_and_(min-width:393px)]:w-[44px] md:w-[42px] md:h-[42px] rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-ink)] transition-colors" title={tr("Voice call")} aria-label={tr("Voice call")}>
            <Phone size={19} strokeWidth={1.8} />
          </button>
          <button type="button" onClick={p.onVideoCall} className="icon-btn max-[279px]:hidden tap-b w-10 h-10 [@media(any-pointer:coarse)_and_(min-width:321px)_and_(max-width:392px)]:w-[40px] [@media(any-pointer:coarse)_and_(min-width:393px)]:w-[44px] md:w-[42px] md:h-[42px] rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-ink)] transition-colors" title={tr("Video call")} aria-label={tr("Video call")}>
            <Video size={20} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={p.onToggleMenu}
            className={`icon-btn tap-b w-10 h-10 [@media(any-pointer:coarse)_and_(min-width:321px)_and_(max-width:392px)]:w-[40px] [@media(any-pointer:coarse)_and_(min-width:393px)]:w-[44px] md:w-[42px] md:h-[42px] rounded-full hover:bg-[var(--ld-subtle)] flex items-center justify-center text-[var(--ld-ink)] transition-colors ${p.menuOpen ? 'lg-orb-active' : ''}`}
            title={tr("More")}
            aria-label={tr("More options")}
            aria-haspopup="menu"
            aria-expanded={p.menuOpen}
          >
            <MoreVertical size={19} strokeWidth={1.8} />
          </button>
        </div>
        {/* Beside the glass, not in it: the glass swells under the finger, and the menu must not. */}
        {p.menu}
      </div>
    </div>
  );
}
