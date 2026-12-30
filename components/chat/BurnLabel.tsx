"use client";
/**
 * components/chat/BurnLabel.tsx: the flame under a message that disappears, with what is left of it (30 Dec 2026).
 *
 * The time counts from when the message is read (lib/chat/burn.ts), and this is where that is known: the label is on the screen, the
 * page is open and nothing is over it. A list keeps some messages ready above and below the screen, a call or the lock covers the
 * chat, and a tab may be behind another: none of that is reading.
 */
import React, { useEffect, useRef } from 'react';
import { Flame } from 'lucide-react';
import { every } from '@/lib/perf/clock';
import { useT } from '@/lib/i18n/client';

/** Remaining time as a compact human-readable string (e.g. "24h", "1h 30m", "5m", "30s"). */
export function burnWords(secs: number): string {
  if (secs <= 0) return '0s';
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  if (d >= 1) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h >= 1) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m >= 1) return s > 0 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

/** Whether something is painted over the middle of `el`. Where a browser cannot say, nothing is. */
function covered(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint?.(r.left + r.width / 2, r.top + r.height / 2);
  return !!top && !el.contains(top) && !top.contains(el);
}

export function BurnLabel({ left, onSeen }: { left: number; /** Set while the message waits to be read. Called once. */ onSeen?: () => void }) {
  const t = useT();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useRef(onSeen); seen.current = onSeen;
  const waits = !!onSeen;
  useEffect(() => {
    const el = ref.current;
    if (!waits || !el) return;
    let onScreen = typeof IntersectionObserver === 'undefined';
    let done = false;
    const look = () => {
      if (done || !onScreen || document.visibilityState !== 'visible' || covered(el)) return;
      done = true;
      seen.current?.();
    };
    const eye = onScreen ? null : new IntersectionObserver((all) => { onScreen = all[all.length - 1].isIntersecting; look(); });
    eye?.observe(el);
    // It also looks again by itself: nobody says when a call or the lock stops covering the chat.
    const off = every(500, look);
    look();
    return () => { eye?.disconnect(); off(); };
  }, [waits]);
  const words = burnWords(left);
  return (
    <span
      ref={ref}
      className={`text-[12px] tabular-nums font-medium ${left < 60 ? 'text-[#c0362c]' : left < 3600 ? 'text-[#8f5b00]' : 'text-[#626554]'}`}
      title={t("This message disappears in {formatBurnRemaining}", { formatBurnRemaining: words })}
      aria-label={t("Disappears in {formatBurnRemaining}", { formatBurnRemaining: words })}
    >
      <Flame size={11} strokeWidth={2} className="inline -mt-0.5 mr-0.5" aria-hidden="true" />{words}
    </span>
  );
}
