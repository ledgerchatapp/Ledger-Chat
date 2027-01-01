import React from 'react';
import { AZTEC_WORDMARK, AZTEC_WORDMARK_MIN, AZTEC_WORDMARK_RATIO } from '@/lib/brand/aztec';
import { words } from '@/lib/theme/colours';
import { EXTERNAL_LINKS } from '@/lib/constants/links';

/**
 * Aztec's wordmark, with the rules it is published with (lib/brand/aztec.ts): the file as it is, never under 60 px, and air
 * around it. It names the network that private payments run on. It is never set beside our own logo as one mark, and never
 * with "partner", "official" or "backed by". With the files off it is the name, in text.
 */
export function AztecWordmark({ on = 'paper', width = 88, className = '' }: { on?: 'paper' | 'ink'; width?: number; className?: string }) {
  const src = on === 'ink' ? AZTEC_WORDMARK.onInk : AZTEC_WORDMARK.onPaper, w = Math.max(AZTEC_WORDMARK_MIN, width);
  const size = { width: w, height: Math.round((w / AZTEC_WORDMARK_RATIO) * 100) / 100 }, box = { width: w, height: 'auto', maxWidth: 'none' } as const;
  return (
    <a href={EXTERNAL_LINKS.aztec} target="_blank" rel="noopener noreferrer" className={`inline-flex shrink-0 items-center ${className}`} data-aztec-mark={on}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="Aztec Network" {...size} style={{ display: 'block', ...box }} /> : 'Aztec Network'}
      {/* On paper that dark mode turns to ink, Aztec's file for ink takes its place (app/theme-dark.css); until then it is not even loaded. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && on === 'paper' && AZTEC_WORDMARK.onInk ? <img src={AZTEC_WORDMARK.onInk} alt="Aztec Network" {...size} style={box} loading="lazy" hidden /> : null}
    </a>
  );
}

/** "Built on", in small capitals, and the wordmark under it with its own room. `label` comes translated. */
export function BuiltOnAztec({ label, on = 'paper', width = 96, align = 'start', className = '' }: { label: string; on?: 'paper' | 'ink'; width?: number; align?: 'start' | 'center' | 'end'; className?: string }) {
  return (
    <div className={`flex flex-col ${align === 'center' ? 'items-center' : align === 'end' ? 'items-end' : 'items-start'} ${className}`}>
      <span style={{ fontSize: 11.5, fontWeight: 520, letterSpacing: '0.1em', textTransform: 'uppercase', color: on === 'ink' ? '#b6b8b0' : words('#626554') }}>{label}</span>
      <AztecWordmark on={on} width={width} className="py-3" />
    </div>
  );
}
