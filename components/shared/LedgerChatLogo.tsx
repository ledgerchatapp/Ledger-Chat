/**
 * LedgerChatLogo: the logo of Ledger Chat, "Dialogue" (3 Dec 2026), in glass since 1 January 2027 ("Lente").
 *
 * Two speech bubbles: yours in ink, the other person's in outline. Where they overlap, gold: what the
 * two of you share. The outline is the one of the master files in public/brand/ledger-chat/logo/, point for point:
 * what changed is the material.
 *
 * The drawing is always here as vector, so it needs no request and is there from the first paint. Above 32 px the glass
 * (app/lente-192.webp, drawn by scripts/brand/glass-logo) is laid over it: lips, refraction and shadow are noise below that size,
 * where the outline is heavier and the gold flat, as in the favicon.
 *
 * Its colours and its picture are --logo-* variables with the light drawing as their own value, so it is right also where no
 * stylesheet of ours has loaded (app/global-error.tsx).
 */
'use client';

import React, { useId } from 'react';

const BACK = 'M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z';
const FRONT = 'M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z';
/** The glass, for every size above 32 px: 192 px covers 64 at three pixels per point. */
const GLASS = "url('/brand/ledger-chat/logo/app/lente-192.webp')";

export type LedgerChatLogoVariant = 'mark' | 'full';

interface Props {
  variant?: LedgerChatLogoVariant;
  /** `dark` draws dark text for light backgrounds, `light` white text. The icon does not depend on it. */
  theme?: 'dark' | 'light' | 'accent';
  size?: number;
  className?: string;
  label?: string;
}

/** The app icon: the plate, the two bubbles, the gold overlap. */
export function LedgerChatIcon({ size = 32, title }: { size?: number; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const small = size <= 32;
  const scale = small ? 0.96 : 0.84;
  const stop = (offset: string, name: string, light: string) => <stop offset={offset} style={{ stopColor: `var(--logo-${name}, ${light})` }} />;
  const ramp = (key: string, name: string, from: string, to: string) => (
    <linearGradient id={`${id}${key}`} x1="0" y1="0" x2="0" y2="1">{stop('0', `${name}-1`, from)}{stop('1', `${name}-2`, to)}</linearGradient>
  );
  return (
    <span aria-hidden={title ? undefined : true} style={{ position: 'relative', display: 'block', width: size, height: size, flexShrink: 0, borderRadius: '22.37%', overflow: 'hidden' }}>
      <svg width={size} height={size} viewBox="0 0 100 100" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} style={{ display: 'block' }}>
        {title ? <title>{title}</title> : null}
        <defs>
          {ramp('p', 'plate', '#ffffff', '#eceef2')}
          {ramp('b', 'back', '#262932', '#3b3e48')}
          {ramp('r', 'line', '#1d2028', '#393c46')}
          <clipPath id={`${id}c`}><path d={BACK} /></clipPath>
        </defs>
        <rect width="100" height="100" fill={`url(#${id}p)`} />
        <g transform={`translate(50 50) scale(${scale}) translate(-50 -50)`}>
          <path d={BACK} fill={`url(#${id}b)`} />
          <path d={FRONT} style={{ fill: 'var(--logo-inside, #f9fafb)' }} />
          <path d={FRONT} style={{ fill: 'var(--logo-gold, #e6b243)' }} clipPath={`url(#${id}c)`} />
          <path d={FRONT} fill="none" stroke={`url(#${id}r)`} strokeWidth={small ? 6.6 : 4.6} strokeLinejoin="round" />
        </g>
      </svg>
      {small ? null : <span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `var(--logo-glass, ${GLASS}) center / 100% 100% no-repeat` }} />}
    </span>
  );
}

export function LedgerChatLogo({ variant = 'full', theme = 'dark', size = 32, className = '', label = 'Ledger Chat' }: Props) {
  const onDark = theme === 'light';
  const icon = (
    <span aria-hidden="true" style={{ display: 'inline-flex', width: size, height: size, flexShrink: 0, borderRadius: '22.37%', boxShadow: onDark ? '0 0 0 1px rgba(255,255,255,0.16)' : '0 0 0 1px rgba(16,24,40,0.08), 0 1px 2px rgba(16,24,40,0.06)' }}>
      <LedgerChatIcon size={size} />
    </span>
  );
  if (variant === 'mark') {
    return (
      <span role="img" aria-label={label} className={className} style={{ display: 'inline-flex', width: size, height: size, flexShrink: 0 }}>
        {icon}
      </span>
    );
  }
  return (
    <span role="img" aria-label={label} className={className} style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32), flexShrink: 0 }}>
      {icon}
      <span style={{ fontFamily: 'var(--hl-font, system-ui, sans-serif)', fontSize: Math.round(size * 0.5), fontWeight: 650, letterSpacing: '-0.02em', lineHeight: 1, color: onDark ? '#ffffff' : 'var(--hl-ink, #15171c)', whiteSpace: 'nowrap' }}>
        {label}
      </span>
    </span>
  );
}
