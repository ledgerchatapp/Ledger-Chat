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
 * fixed width per breakpoint (see .mock in site.module.css). So the server HTML is already exact.
 */
import React from 'react';
import { MOCKUPS, SCREEN_H, SCREEN_W, type Mockup, type MockupId } from '@/lib/landing/mockups';
import { DEVICES, type Device, type DeviceId } from '@/lib/landing/devices';
import { IosIslandSensors, IosStatusIcons, LANDING_PT, iosIsland } from '@/components/device/IosStatus';
import s from './site.module.css';

/** Width of the mock at each breakpoint: xs < 380 px, sm < 768 px, md < 1100 px, xl from 1100 px. */
const TIERS = {
  hero: { xs: 300, sm: 340, md: 420, xl: 540 },
  row: { xs: 300, sm: 340, md: 400, xl: 500 },
  /** A phone on its own (a render): about as tall as the hero photo. */
  device: { xs: 228, sm: 252, md: 286, xl: 326 },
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
  const mask = `url(${m.mask})`;
  return (
    <figure
      className={`${s.mock} ${device ? s.mockDevice : ''} ${className ?? ''}`}
      style={{ ...vars, aspectRatio: `${m.width} / ${m.height}` } as React.CSSProperties}
      {...(label ? { role: 'img', 'aria-label': label } : {})}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={s.mockPhoto}
        src={m.src}
        {...(device ? { srcSet: device.srcSet, sizes: SIZES[size] } : {})}
        width={m.width}
        height={m.height}
        alt=""
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        {...(priority ? { fetchPriority: 'high' as const } : {})}
      />
      <div className={s.mockStage} style={{ width: m.width, height: m.height }} {...(label ? { 'aria-hidden': true } : {})}>
        <div
          className={s.mockClip}
          style={{
            WebkitMaskImage: mask,
            maskImage: mask,
            WebkitMaskPosition: `${bx}px ${by}px`,
            maskPosition: `${bx}px ${by}px`,
            WebkitMaskSize: `${bw}px ${bh}px`,
            maskSize: `${bw}px ${bh}px`,
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
          }}
        >
          <div className={s.mockScreen} style={{ width: SCREEN_W, height: SCREEN_H, transform: m.matrix }}>
            {children}
          </div>
        </div>
      </div>
    </figure>
  );
}

/**
 * The display of the phone: status bar and Dynamic Island over the app, light or dark. The status bar
 * and the island's camera and sensor are the iPhone's own (components/device/IosStatus.tsx).
 */
export function DeviceScreen({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`${s.handset} ${dark ? s.handsetDark : ''}`}>
      <div className={s.dStatus} aria-hidden="true">
        <span className={s.dClock}>9:41</span>
        <span className={`${s.dIsland} ${iosIsland}`}>
          <IosIslandSensors scale={LANDING_PT} />
        </span>
        <span className={s.dIcons}>
          <IosStatusIcons scale={LANDING_PT} dark={dark} />
        </span>
      </div>
      {children}
      <span className={s.dHome} aria-hidden="true" />
    </div>
  );
}
