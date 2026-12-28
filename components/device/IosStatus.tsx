/**
 * The iPhone itself, as iOS draws it: the right side of the status bar (cellular, Wi-Fi, battery) and
 * what can be seen inside the Dynamic Island (the front camera).
 * Used by every phone the site draws: the photos and the render of the landing (PhotoMockup) and the
 * vector iPhone of /connect and the showcase (DeviceFrame, phoneScreens).
 *
 * Measured in iOS points and scaled by `scale` (CSS px per point): 1 on the vector iPhone, whose
 * display is laid out at 430 pt; 300 / 402 on the landing, whose display is a 402 pt screen at 300 px.
 *
 * The colours are Apple's, not the brand's (docs/design/BRAND.md §1, decision of the operator,
 * 27-12-2026): the battery charges in iOS green with its bolt, the island is black, and the lens shows
 * the blue and the violet of its coating. That is why this folder is in NOT_OURS (scripts/brand/files.mjs).
 *
 * No hooks: it renders the same on the server and in the browser.
 */
import React from 'react';
import s from './ios.module.css';

/** Points to CSS px on the landing's display: an iPhone 16 Pro screen (402 pt) laid out at 300 px. */
export const LANDING_PT = 300 / 402;

/** Cellular bars, as in the iOS status bar: four bars 3 pt wide, rising to 10.67 pt. */
const BARS = [
  { x: 0.667, y: 7.333, h: 4 },
  { x: 5.333, y: 5.333, h: 6 },
  { x: 10, y: 3, h: 8.333 },
  { x: 14.667, y: 0.667, h: 10.667 },
] as const;

/** Wi-Fi: three sectors of one fan, the smallest a wedge. */
const WIFI =
  'M8.33 3.364C10.554 3.364 12.693 4.218 14.305 5.749C14.426 5.867 14.62 5.866 14.74 5.746L15.9 4.575C15.96 4.514 15.994 4.431 15.994 4.345C15.993 4.259 15.959 4.177 15.897 4.117C11.667 0.06 4.994 0.06 0.763 4.117C0.702 4.177 0.667 4.259 0.666 4.345C0.666 4.431 0.7 4.514 0.76 4.575L1.921 5.746C2.04 5.866 2.234 5.868 2.356 5.749C3.968 4.218 6.107 3.364 8.33 3.364Z' +
  'M8.33 7.174C9.552 7.174 10.73 7.628 11.636 8.448C11.758 8.564 11.951 8.562 12.071 8.442L13.23 7.271C13.291 7.21 13.325 7.126 13.324 7.04C13.323 6.953 13.287 6.871 13.225 6.81C10.467 4.245 6.196 4.245 3.438 6.81C3.376 6.871 3.34 6.953 3.34 7.04C3.339 7.127 3.373 7.21 3.434 7.271L4.593 8.442C4.712 8.562 4.905 8.564 5.027 8.448C5.932 7.628 7.11 7.174 8.33 7.174Z' +
  'M10.652 9.737C10.654 9.824 10.62 9.908 10.559 9.968L8.554 11.991C8.495 12.051 8.415 12.084 8.332 12.084C8.248 12.084 8.168 12.051 8.109 11.991L6.104 9.968C6.043 9.908 6.009 9.824 6.011 9.737C6.012 9.65 6.05 9.568 6.113 9.51C7.393 8.427 9.27 8.427 10.55 9.51C10.614 9.568 10.651 9.65 10.652 9.737Z';

/** The charging bolt, centred on the body of the battery. */
const BOLT = 'M13.31 1.82 9.57 7.18h2.64l-.51 3.99 3.74-5.61H12.8Z';

export function IosStatusIcons({
  scale = 1,
  dark = false,
  charging = true,
  className,
}: {
  scale?: number;
  /** Light symbols on a dark screen. */
  dark?: boolean;
  /** iOS turns the battery green and puts its bolt in it while the phone charges. */
  charging?: boolean;
  className?: string;
}) {
  const px = (pt: number) => +(pt * scale).toFixed(2);
  return (
    <span
      className={`${s.icons} ${dark ? s.dark : ''} ${className ?? ''}`}
      style={{ gap: px(5.6) }}
      data-ios-status=""
      aria-hidden="true"
    >
      <svg className={s.cellular} width={px(18)} height={px(12)} viewBox="0 0 18 12">
        {BARS.map((b) => (
          <rect key={b.x} x={b.x} y={b.y} width="3" height={b.h} rx="1" />
        ))}
      </svg>
      <svg className={s.wifi} width={px(17)} height={px(12)} viewBox="0 0 17 12">
        <path d={WIFI} />
      </svg>
      <svg className={s.battery} width={px(28)} height={px(13)} viewBox="0 0 28 13" data-charging={charging ? '' : undefined}>
        <rect className={s.batteryCase} x="0.5" y="0.5" width="24" height="12" rx="3.8" />
        <path className={s.batteryCap} d="M26 4.78v4.07c.8-.34 1.33-1.14 1.33-2.03 0-.9-.53-1.7-1.33-2.04Z" />
        <rect className={charging ? s.batteryCharging : s.batteryLevel} x="2" y="2" width="21" height="9" rx="2.5" />
        {charging && <path className={s.bolt} d={BOLT} />}
      </svg>
    </span>
  );
}

/**
 * The Dynamic Island of iPhone 18 Pro, in points. Measured on Apple's picture of it that the operator gave on 28 December 2026:
 * 224 x 81 pixels on a display 914 wide, which is 402 points. The render of the landing agrees within a point.
 */
export const ISLAND_PT = { width: 98.5, height: 35.5, top: 14.3, lens: 10.9, lensX: 31.9 } as const;

/**
 * What can be seen inside the island: the front camera, a small dark lens with a blue light above and a violet one below. The
 * Face ID sensor is on the left and cannot be seen: black on black. The lens is placed from the centre of the island at rest,
 * whatever width it takes, because the glass does not move when a Live Activity widens it. Put it inside an element with the
 * `iosIsland` class.
 */
export function IosIslandSensors({ scale = 1 }: { scale?: number }) {
  const px = (pt: number) => +(pt * scale).toFixed(2);
  const { lens, lensX } = ISLAND_PT;
  // One em is one point: the halo and the rim of ios.module.css grow with it.
  return <span className={s.lens} data-ios-lens="" style={{ fontSize: px(1), width: px(lens), height: px(lens), marginLeft: px(lensX - lens / 2), marginTop: px(-lens / 2) }} />;
}

/** The black of the island (the display is off there: no tint of the brand). */
export const iosIsland = s.island;
