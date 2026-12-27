/**
 * The iPhone the site draws (components/device/IosStatus.tsx): the status bar and the Dynamic Island
 * as iOS shows them, on every phone (landing photos and render, the vector iPhone of /connect).
 * Asked by the operator on 27-12-2026: the battery green and charging, the lens violet, the signal
 * bars as iOS draws them, and no green dot in the island.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IosIslandSensors, IosStatusIcons, LANDING_PT } from '@/components/device/IosStatus';
import { NOT_OURS } from '@/scripts/brand/files.mjs';
import { lch } from '@/scripts/brand/palette.mjs';

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const css = read('components/device/ios.module.css');
const rule = (name: string) => css.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))?.[1] ?? '';

describe('the status bar symbols', () => {
  it('draws the four cellular bars of iOS: 3 pt wide, rising, on one baseline', () => {
    const html = renderToStaticMarkup(React.createElement(IosStatusIcons));
    const bars = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="3" height="([\d.]+)" rx="1"/g)].map((m) => m.slice(1).map(Number));
    expect(bars).toHaveLength(4);
    const heights = bars.map(([, , h]) => h);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    for (const [, y, h] of bars) expect(y + h).toBeCloseTo(11.333, 2);
  });

  it('charges by default: a green battery with its bolt', () => {
    const html = renderToStaticMarkup(React.createElement(IosStatusIcons));
    expect(html).toContain('data-charging=""');
    expect(html).toMatch(/class="[^"]*bolt[^"]*"/);
    expect(rule('icons')).toMatch(/--ios-green:\s*#34c759/i);
    expect(rule('dark')).toMatch(/--ios-green:\s*#30d158/i);
    expect(rule('batteryCharging')).toContain('var(--ios-green)');
  });

  it('can show a battery that is not charging, in the colour of the symbols', () => {
    const html = renderToStaticMarkup(React.createElement(IosStatusIcons, { charging: false }));
    expect(html).not.toContain('data-charging');
    expect(html).not.toMatch(/class="[^"]*bolt/);
    expect(rule('batteryLevel')).toContain('currentColor');
  });

  it('is measured in points: the landing display (402 pt at 300 px) gets smaller symbols than the vector one', () => {
    const big = renderToStaticMarkup(React.createElement(IosStatusIcons));
    const small = renderToStaticMarkup(React.createElement(IosStatusIcons, { scale: LANDING_PT }));
    expect(big).toContain('width="28" height="13"');
    expect(small).toContain(`width="${+(28 * LANDING_PT).toFixed(2)}"`);
  });
});

describe('the Dynamic Island', () => {
  it('is black, with a violet lens and a Face ID sensor', () => {
    expect(rule('island')).toMatch(/background:\s*#000\b/);
    const violets = [...rule('lens').matchAll(/#([0-9a-f]{6})/gi)].map((m) => lch(`#${m[1]}`)).filter(([, c]) => c > 0.08);
    expect(violets.length).toBeGreaterThan(0);
    for (const [, , h] of violets) expect(h).toBeGreaterThan(270), expect(h).toBeLessThan(310);
    expect(rule('lens')).not.toMatch(/#(6f9400|3d6b00|34c759|30d158)/i);
  });

  it('keeps the camera and the sensor where the glass has them, whatever the scale', () => {
    const html = renderToStaticMarkup(React.createElement(IosIslandSensors, { scale: 1 }));
    expect(html).toContain('margin-left:38.5px'); // lens centre 44.5 pt right of the middle
    expect(html).toContain('margin-left:-33px'); // sensor centre 29 pt left of it
  });

  it('has no green dot on the secure island of /connect: on iOS green means the camera is on', () => {
    const frame = read('components/landing/v2/DeviceFrame.tsx');
    expect(frame).not.toContain('islandDotSecure');
    expect(read('components/landing/v2/DeviceFrame.module.css')).not.toContain('.islandDotSecure');
    expect(frame).toContain('<IosIslandSensors />');
  });
});

describe('every phone uses it', () => {
  it('the landing photos and render, and the vector iPhone', () => {
    const photo = read('components/landing/site/PhotoMockup.tsx');
    expect(photo).toContain('<IosStatusIcons scale={LANDING_PT} dark={dark} />');
    expect(photo).toContain('<IosIslandSensors scale={LANDING_PT} />');
    expect(read('components/landing/v2/phoneScreens.tsx')).toContain('<IosStatusIcons className={s.statusIcons} dark={dark} />');
    // No battery of its own left anywhere else.
    for (const f of ['components/landing/site/PhotoMockup.tsx', 'components/landing/v2/phoneScreens.tsx']) expect(read(f)).not.toMatch(/viewBox="0 0 2[57] 1[23]"/);
  });

  it('keeps its colours, which are Apple\'s, out of the brand codemod', () => {
    expect(NOT_OURS.some((r: RegExp) => r.test('components/device/IosStatus.tsx'))).toBe(true);
    expect(NOT_OURS.some((r: RegExp) => r.test('components/landing/site/PhotoMockup.tsx'))).toBe(false);
  });
});
