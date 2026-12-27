/**
 * lib/ui/glass-hosts.ts: which elements of Ledger Chat are drawn by the glass kit, and as what (26 Dec 2026).
 *
 * The kit (components/liquid-glass, WebGL2, one context for the whole page) draws a control when it is told
 * which one. Every control of the app already says what it is made of with a class (app/glassmorphism.css),
 * so the class is the switch: a new button with `lg-ink` or `ld-btn` is glass without another line.
 * components/ui/glass/GlassRuntime.tsx watches the page and applies this list. Pure, so it is unit-tested
 * (test/unit/ui/glass-hosts.test.ts).
 *
 *   ink     the primary action: the control's own colour (obsidian, lime under the finger, red), lit as glass
 *   pearl   secondary actions, chips, tiles, round buttons and a row of them in one body: milky glass
 *   field   where one writes: the same milky glass, which holds still
 *   bar     the controls of a voice call, all of them one body of milky glass
 *   lens    a control over a photo, a video or a camera: clear glass that bends what is behind it
 *
 * Clear glass has to picture what is behind it, which is the one thing here that costs, so it is kept for a lens,
 * where there is something to see through it. The rest never reads the page. Over a video that is moving (a
 * video call, a camera) nothing is pictured at all: the browser's own blur follows it (GlassRuntime.tsx).
 */
import type { GlassTier } from './glass-tier';

export type GlassKind = 'ink' | 'pearl' | 'field' | 'bar' | 'lens';

/** A control: what a person presses. A `lg-pill` that is only a label stays paint. */
const PRESS = ':is(button, a, [role="button"], [role="menuitem"], label)';
/** What says which one is chosen has glass of its own: the drop of a tab bar, the knob of a switch. */
const CHOOSES = ':not([role="switch"], [role="tab"], [role="radio"], [role="checkbox"], [aria-current="page"])';

/**
 * In order: the first that matches wins. `kit-*` are classes that paint nothing: for a button with colours of its own,
 * in Tailwind or in a CSS module (`composes: kit-ink from global`).
 */
export const KINDS: ReadonlyArray<readonly [GlassKind, string]> = [
  ['bar', '.kit-bar'],
  // (A white icon stands over ink or a photo.)
  ['lens', `${PRESS}:is(.lg-smoke, .kit-lens, .ld-icon-btn.text-white)`],
  ['ink', `${PRESS}:is(.lg-ink, .lg-orb-active, .ld-btn--primary, .brand-ink, .kit-ink)${CHOOSES}`],
  ['pearl', `${PRESS}:is(.lg-orb, .lg-pill, .lg-tile, .ld-btn--secondary, .ld-icon-btn, .kit-pearl, .lg-card:is(.h-9, .h-10, .h-11, .h-12, .h-14))${CHOOSES}, .lg-cluster`],
  ['field', '.lg-composer:not(input, textarea)'],
];
export const HOSTS = KINDS.map(([, s]) => s).join(', ');

/**
 * Where the kit never draws:
 *  - rows of long lists, which come and go under the finger (they keep the static glass of the stylesheet);
 *  - what is secret (the PIN, a recovery phrase, keys, link codes): nothing there is ever pictured;
 *  - the protected surfaces: the wallet card with its motion and the ID card (test/unit/design/protected-surfaces.test.ts);
 *  - inside glass (a button of a cluster), and what floats over a list that scrolls under it (the dock): the browser's
 *    own blur follows a scroll at the screen's full speed, and a picture of the page cannot;
 *  - whoever opts out.
 */
export const NEVER = '[data-lg-plain], [data-lg-secret], .hl-row, .ledger-msg-row, .lg-tabs, [data-hl-dock], [aria-hidden="true"], [class*="WalletCard_"], [class*="IdentityCard_"], [class*="HumanIdCard_"]';
/** An icon in a row or a card is part of that row; on its own (back, close) it is a round glass button. */
const IN_A_ROW = ':is(.ld-row, .ld-card, .lg-card, .lg-recessed, .lg-composer, .lg-cluster)';

/** How many the kit draws at once. The rest of a crowded screen keeps the stylesheet's glass, which looks the same at rest. */
export const MOST: Readonly<Record<GlassTier, number>> = { full: 14, lite: 5, solid: 0 };
const RANK: Readonly<Record<GlassKind, number>> = { bar: 0, field: 1, ink: 2, lens: 3, pearl: 4 };

export function kindOf(el: Element): GlassKind | null {
  for (const [kind, selector] of KINDS) {
    if (!el.matches(selector)) continue;
    if (el.closest(NEVER) || el.parentElement?.closest('.lg-cluster, .kit-bar')) return null;
    if (el.matches('.ld-icon-btn') && el.parentElement?.closest(IN_A_ROW)) return null;
    return kind;
  }
  return null;
}

/**
 * What is seen through, and so needs a picture of what is behind it. Not the menus: opening one took up to 380 ms of one frame
 * on a slow processor, and grey glass was what came of it. They keep the browser's own blur, like the sheets.
 */
export const isClear = (kind: GlassKind): boolean => kind === 'lens';

interface Box { left: number; right: number; top: number; bottom: number }
/** Whether a control stands over one of these (the videos that are moving). Edges that only meet do not count. */
export const touches = (r: Box, others: ReadonlyArray<Box>): boolean => others.some((v) => v.left < r.right && v.right > r.left && v.top < r.bottom && v.bottom > r.top);

export interface Candidate<T> { host: T; kind: GlassKind; mounted: boolean; covered?: boolean }

/**
 * The ones to draw, at most `MOST[tier]`: the bar of a call first, then where one writes, primary actions and the rest. Among
 * equals the ones already drawn stay, so nothing changes hands while a list of buttons goes by. What a sheet covers comes
 * last: it keeps its glass while there is room, and gets none.
 */
export function choose<T>(tier: GlassTier, all: ReadonlyArray<Candidate<T>>): Array<Candidate<T>> {
  const most = MOST[tier];
  if (!most) return [];
  // On a modest device what has to picture the whole page is left to the stylesheet.
  const able = all.filter((c) => (tier === 'full' || !isClear(c.kind)) && (c.mounted || !c.covered));
  return able
    .map((c, i) => ({ c, i }))
    .sort((a, b) => Number(!!a.c.covered) - Number(!!b.c.covered) || RANK[a.c.kind] - RANK[b.c.kind] || Number(b.c.mounted) - Number(a.c.mounted) || a.i - b.i)
    .slice(0, most)
    .map(({ c }) => c);
}

/** After this many lost contexts in one visit the device does not want WebGL: the stylesheet's glass stays. */
export const MOST_LOSSES = 3;
