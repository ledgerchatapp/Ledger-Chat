"use client";

/**
 * "Ledger Chat in your hand": four live Ledger Chat screens on a vector
 * iPhone (DeviceFrame.tsx): a conversation with a private invoice, a voice
 * call, a video call and a community.
 *
 * The device is drawn, not photographed, and scaled as a whole to fit its
 * tile, so it is never cropped or re-proportioned. (The earlier version
 * placed screens on photographs with per-photo 3D matrices, then on a fixed
 * 390 x 844 CSS frame that clipped the 430 x 932 screens and drew a second
 * Dynamic Island under the screens' own.)
 *
 * Wide screens: the stage stays pinned while the visitor scrolls, the
 * phones travel along a diagonal and the step on the left follows.
 * Narrow screens and reduced motion: the phones stack with their text.
 *
 * Copy rule: every sentence here must be true of the product today.
 */

import { isScrolling } from "@/lib/landing/scrollActivity";
import React, { useEffect, useRef, useState } from "react";
import {
  InvoiceChatScreen,
  VideoCallScreen,
  VoiceCallScreen,
  CommunitiesScreen,
  ChatScreen,
  WalletScreen,
  ThemesScreen,
  StickerScreen,
  StudioScreen,
  type ScreenProps,
} from "./phoneScreens";
import { DeviceFrame, type IslandState } from "./DeviceFrame";
import { networkLabel } from "@/lib/aztec/wallet/config";
import { CHAT_THEMES } from "@/lib/chat/themes";
import { WALLPAPERS } from "@/lib/chat/wallpapers";
import { BUBBLE_STYLES } from "@/lib/chat/bubbleStyles";
import "@/app/ledger-chat-settings.css";
import s from "./PhoneShowcase.module.css";

interface Phone {
  id: string;
  label: string;
  title: string;
  text: string;
  Screen: React.ComponentType<ScreenProps>;
  /** What the Dynamic Island shows while this screen plays. */
  island: IslandState;
  /** For the call island: seconds at p = 0 and p = 1. */
  clock?: [number, number];
}

const PHONES: Phone[] = [
  {
    id: "messages",
    label: "Messages",
    title: "Your wallet is your account.",
    text: "No phone number. Direct messages are end-to-end encrypted with MLS over XMTP.",
    Screen: ChatScreen,
    island: "secure",
  },
  {
    id: "chat",
    label: "Payments",
    title: "Send money like a message.",
    text: `Paid from your Aztec wallet inside the conversation, on ${networkLabel()}.`,
    Screen: InvoiceChatScreen,
    island: "secure",
  },
  {
    id: "wallet",
    label: "Private wallet",
    title: "Everything you need to pay, on one screen.",
    text: "Balance, fees and payments. Proofs are made on your device; the keys never leave it.",
    Screen: WalletScreen,
    island: "idle",
  },
  {
    id: "themes",
    label: "Make it yours",
    title: "Every chat looks the way you want.",
    text: `${CHAT_THEMES.length} themes, ${WALLPAPERS.length - 1} wallpapers and ${BUBBLE_STYLES.length} bubble styles, with a live preview.`,
    Screen: ThemesScreen,
    island: "idle",
  },
  {
    id: "stickers",
    label: "Stickers",
    title: "Stickers that take over the chat.",
    text: "Original packs drawn for Ledger Chat. Each one plays a full-screen moment when it lands: paint, kisses, fireworks.",
    Screen: StickerScreen,
    island: "idle",
  },
  {
    id: "studio",
    label: "Ledger Studio",
    title: "Build it where you talk.",
    text: "Describe a page or a small app, and share it in a chat.",
    Screen: StudioScreen,
    island: "idle",
  },
  {
    id: "voice",
    label: "Voice calls",
    title: "Call straight from the chat.",
    text: "Device to device over WebRTC, encrypted in transit with DTLS-SRTP.",
    Screen: VoiceCallScreen,
    island: "call",
    clock: [3, 99],
  },
  {
    id: "video",
    label: "Video calls",
    title: "Face to face, without your IP address.",
    text: "Turn on Hide my IP address and calls go through a relay.",
    Screen: VideoCallScreen,
    island: "video",
  },
  {
    id: "communities",
    label: "Communities",
    title: "Read, write, Send.",
    text: "Members, pins and votes are in Manage. Posts are end-to-end encrypted, and new members get earlier ones from the devices of members who are online.",
    Screen: CommunitiesScreen,
    island: "idle",
  },
];

/** Screens available to LivePhone by id, including ones not in the scroll story. */
const SCREENS: Record<string, React.ComponentType<ScreenProps>> = {
  chat: InvoiceChatScreen,
  invoice: InvoiceChatScreen,
  messages: ChatScreen,
  voice: VoiceCallScreen,
  video: VideoCallScreen,
  communities: CommunitiesScreen,
  wallet: WalletScreen,
  themes: ThemesScreen,
  stickers: StickerScreen,
  studio: StudioScreen,
};


const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));



function PhoneTile({
  ph,
  i,
  progress,
  active,
  screen,
  fit,
}: {
  ph: Phone;
  i: number;
  progress: number;
  active: boolean;
  screen?: React.ComponentType<ScreenProps>;
  fit?: number;
}) {
  const Screen = screen ?? ph.Screen;
  const seconds = ph.clock ? Math.round(ph.clock[0] + (ph.clock[1] - ph.clock[0]) * progress) : 0;
  // A call island only once the call has connected (VoiceCallScreen connects at p = 0.12).
  const island: IslandState = ph.island === "call" && progress < 0.12 ? "idle" : ph.island;
  return (
    <div className={s.photo} data-photo={i}>
      <DeviceFrame island={active || progress >= 1 ? island : "idle"} callSeconds={seconds} fit={fit}>
        <Screen p={progress} active={active} />
      </DeviceFrame>
    </div>
  );
}

/**
 * One phone on its own, playing its screen on a loop. Used where there is no
 * scroll to drive it, such as the sign-in page.
 */
export function LivePhone({
  id = "chat",
  screen,
  zoom,
  fill,
  className,
  bare = false,
  settled = false,
}: {
  /** Which step's island and timing to use. */
  id?: string;
  /** Which screen to play (defaults to the step's own): chat, invoice, messages, voice, video, communities. */
  screen?: string;
  /** Kept for compatibility; the device always fits its box now. Values above 1 are ignored. */
  zoom?: number;
  /** Share of the box's limiting side the phone takes (e.g. 0.85). */
  fill?: number;
  className?: string;
  /** No card behind the device (the landing's scenes draw their own white page). */
  bare?: boolean;
  /** Show the screen complete and still: no loop, no re-render (the landing's scenes move instead). */
  settled?: boolean;
}) {
  const i = Math.max(0, PHONES.findIndex((ph) => ph.id === id));
  const ScreenOverride = screen ? SCREENS[screen] : undefined;
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(settled ? 1 : 0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (settled || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setP(1);
      return;
    }
    if (!visible) return;
    const PLAY = 6500;
    const HOLD = 3000;
    let start = performance.now();
    const timer = window.setInterval(() => {
      // Paused while hidden or while the visitor scrolls: no React render competes with the scroll.
      if (document.hidden || isScrolling()) {
        start += 120;
        return;
      }
      const t = performance.now() - start;
      if (t > PLAY + HOLD) {
        start = performance.now();
        setP(0);
        return;
      }
      setP(Math.round(clamp(t / PLAY) * 50) / 50);
    }, 120);
    return () => window.clearInterval(timer);
  }, [visible, settled]);

  const fit = fill ?? (zoom && zoom <= 1 ? zoom : 0.9);
  return (
    <div ref={ref} data-tone="fixed" className={`${s.live} ${bare ? s.bare : ""} ${className ?? ""}`}>
      <PhoneTile ph={PHONES[i]} i={i} progress={p} active={visible} screen={ScreenOverride} fit={fit} />
    </div>
  );
}

export { s as phoneShowcaseStyles };
