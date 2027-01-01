/**
 * A photograph of a hand holding an iPhone, with Ledger Chat drawn on its display. Also a render
 * of a phone on its own (lib/landing/devices.ts): transparent, with its own soft shadow, offered
 * at two sizes so it stays sharp while the hero grows on scroll (ScrollMotion, data-zoom).
 *
 * The app is laid out in a 300 x 652.2 box (an iPhone 16 Pro screen, 402 x 874 pt) and projected
 * onto the display of the photo with one matrix3d, fitted to the photo's display edges
 * (lib/landing/mockups.ts). A mask cut from the same photo clips it to the display and keeps the
 * fingers that sit in front of the screen in front of the app.
 *
 * No script: the stage is scaled with a fixed factor per breakpoint, because each mock has a
 * fixed width per breakpoint (see .mock in phones.module.css). So the server HTML is already exact.
 */
import React from 'react';
import { MOCKUPS, SCREEN_H, SCREEN_W, type Mockup, type MockupId } from '@/lib/landing/mockups';
import { DEVICES, type Device, type DeviceId } from '@/lib/landing/devices';
import { ISLAND_PT, IosIslandSensors, IosStatusIcons, LANDING_PT, iosIsland } from '@/components/device/IosStatus';
import p from './phones.module.css';

/** Width of the mock at each breakpoint: xs < 380 px, sm < 768 px, md < 1100 px, xl from 1100 px. */
const TIERS = {
  hero: { xs: 300, sm: 340, md: 420, xl: 540 },
  row: { xs: 300, sm: 340, md: 400, xl: 500 },
  /** A phone on its own (a render): about as tall as the hero photo. */
  device: { xs: 228, sm: 252, md: 286, xl: 326 },
  /** One of several side by side. */
  trio: { xs: 164, sm: 178, md: 226, xl: 282 },
} as const;

/** The `sizes` of a render: its width at each breakpoint, with room for the hero's zoom (up to 12 %). */
const SIZES = Object.fromEntries(
  Object.entries(TIERS).map(([k, t]) => [k, `(min-width: 1100px) ${Math.round(t.xl * 1.15)}px, (min-width: 768px) ${Math.round(t.md * 1.15)}px, (min-width: 380px) ${Math.round(t.sm * 1.15)}px, ${Math.round(t.xs * 1.15)}px`]),
) as Record<keyof typeof TIERS, string>;

const isDevice = (id: MockupId | DeviceId): id is DeviceId => Object.prototype.hasOwnProperty.call(DEVICES, id);

export function PhotoMockup({
  id,
  size = 'row',
  label,
  priority,
  children,
  className,
}: {
  id: MockupId | DeviceId;
  size?: keyof typeof TIERS;
  /** What the picture shows, for screen readers. Omit when the screen inside is itself readable. */
  label?: string;
  priority?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const device: Device | undefined = isDevice(id) ? DEVICES[id] : undefined;
  const m: Mockup = device ?? MOCKUPS[id as MockupId];
  const vars: Record<string, string> = {};
  for (const [tier, w] of Object.entries(TIERS[size])) {
    vars[`--w-${tier}`] = `${w}px`;
    vars[`--k-${tier}`] = String(Math.round((w / m.width) * 1e6) / 1e6);
  }
  const [bx, by, bw, bh] = m.maskBox;
  // The display of every picture is painted white, and a hair of it showed round a dark screen. The mask is laid four times, a
  // little to each side, and the screen has a border of its own colour (phones.module.css, .handset) that reaches over the edge.
  const r = device ? 3 : 1.5;
  const at = [[-r, -r], [r, -r], [-r, r], [r, r]].map(([x, y]) => `${bx + x}px ${by + y}px`).join(', ');
  const mask = Array(4).fill(`url(${m.mask})`).join(', ');
  return (
    <figure
      className={`${p.mock} ${device ? p.mockDevice : ''} ${className ?? ''}`}
      style={{ ...vars, aspectRatio: `${m.width} / ${m.height}` } as React.CSSProperties}
      {...(label ? { role: 'img', 'aria-label': label } : {})}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={p.mockPhoto}
        src={m.src}
        {...(device ? { srcSet: device.srcSet, sizes: SIZES[size] } : {})}
        width={m.width}
        height={m.height}
        alt=""
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        {...(priority ? { fetchPriority: 'high' as const } : {})}
      />
      <div className={p.mockStage} style={{ width: m.width, height: m.height }} {...(label ? { 'aria-hidden': true } : {})}>
        <div
          className={p.mockClip}
          style={{
            WebkitMaskImage: mask,
            maskImage: mask,
            WebkitMaskPosition: at,
            maskPosition: at,
            WebkitMaskSize: `${bw}px ${bh}px`,
            maskSize: `${bw}px ${bh}px`,
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
          }}
        >
          <div className={p.mockScreen} style={{ width: SCREEN_W, height: SCREEN_H, transform: m.matrix }}>
            {children}
          </div>
        </div>
      </div>
    </figure>
  );
}

const pt = (n: number) => +(n * LANDING_PT).toFixed(2);
const ISLAND = { top: pt(ISLAND_PT.top), width: pt(ISLAND_PT.width), height: pt(ISLAND_PT.height), marginLeft: pt(-ISLAND_PT.width / 2) };

/**
 * The display of the phone: status bar and Dynamic Island over the app, light or dark. Both are the iPhone's own
 * (components/device/IosStatus.tsx), the island that of iPhone 18 Pro, on the photos and on the render alike.
 */
export function DeviceScreen({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`${p.handset} ${dark ? p.handsetDark : ''}`} data-tone={dark ? 'fixed' : undefined}>
      <div className={p.dStatus} aria-hidden="true">
        <span className={p.dClock}>9:41</span>
        <span className={`${p.dIsland} ${iosIsland}`} style={ISLAND}>
          <IosIslandSensors scale={LANDING_PT} />
        </span>
        <span className={p.dIcons}>
          <IosStatusIcons scale={LANDING_PT} dark={dark} />
        </span>
      </div>
      {children}
      <span className={p.dHome} aria-hidden="true" />
    </div>
  );
}
