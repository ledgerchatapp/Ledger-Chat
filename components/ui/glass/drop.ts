/**
 * components/ui/glass/drop.ts: the drop of every tab bar, drawn by the glass kit while it moves (26 Dec 2026).
 *
 * components/ui/GlassTabs.tsx keeps what it did: where the drop is, its springs, the drag, the keyboard. At rest
 * the drop is the stylesheet's. When it travels or is held, this draws it instead: a lens of clear glass that
 * swells out of the bar, bends the bar and the page round itself and enlarges the labels, as the lens of the kit's
 * own tab bar does (GlassTabBar, MIT: the shape and the numbers of the lens are taken from there).
 */
import { clamp, getGlassEngine, lerp, rgbCss, surfaceColorOf, type GlassView, type Rgb } from '@/components/liquid-glass/engine';
import { drawDom } from '@/components/liquid-glass/dom-snapshot';
import { paintOptions } from '@/components/liquid-glass/glass-lens';
import { faceOf } from '@/components/liquid-glass/glass-surface';
import type { DropShape, GlassDrop } from '@/lib/ui/glass-kit';

/** The kit's lifted lens (GlassTabBar, after the iOS 26 tab bar): shaded as over an option 80 units tall. */
const UNITS = 80;
const OPTICS = (UNITS * 1.35) / 120;
/** Up, the lens is this much wider and taller than the drop at rest (px, for a bar 52 px tall inside), and enlarges by this much. */
const LIFT_PX = 15;
const MAGNIFY = 0.15;
const INK: Rgb = [20 / 255, 25 / 255, 0];
const PAPER: Rgb = [1, 249 / 255, 242 / 255];

export function createDrop(bar: HTMLElement, tone: 'pearl' | 'ink', step: (dt: number) => boolean, shape: () => DropShape | null): GlassDrop | null {
  const engine = getGlassEngine();
  if (!engine) return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;z-index:3;max-width:none;pointer-events:none;width:0;height:0';
  bar.append(canvas);

  let surface: Rgb = PAPER;
  let drawn = false;
  /** A bar that scrolls sideways cuts whatever leaves it: there the lens stays inside. */
  let tight = false;
  /** A bar that floats over the page (the dock): the page behind it, pictured once each time the drop comes out. */
  const over = bar.matches('.lg-dock');
  const page = over ? document.createElement('canvas') : null;
  let stale = true;
  const redraw = () => { view.dirty = true; engine.wake(); };
  const rest = () => {
    stale = true;
    if (!drawn) return;
    drawn = false;
    bar.removeAttribute('data-lg-glass');
  };
  const scaleNow = () => (bar.offsetWidth ? bar.getBoundingClientRect().width / bar.offsetWidth || 1 : 1);

  /**
   * What the bar's own blur leaves of the page. The picture is drawn small and back up again a few times: a soft
   * blur in every browser (Safari has no canvas filter), for a fraction of what a real one costs.
   */
  const soften = (c: CanvasRenderingContext2D, clip: Path2D, dpr: number) => {
    if (!page) return;
    const small = document.createElement('canvas');
    const k = 1 / (9 * dpr);
    small.width = Math.max(4, Math.round(page.width * k));
    small.height = Math.max(4, Math.round(page.height * k));
    const g = small.getContext('2d');
    if (!g) return;
    g.imageSmoothingQuality = 'high';
    g.drawImage(page, 0, 0, small.width, small.height);
    c.save();
    c.clip(clip);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingQuality = 'high';
    c.drawImage(small, 0, 0, page.width, page.height);
    c.globalAlpha = 0.5;
    for (const [dx, dy] of [[4.5, 4.5], [-4.5, -4.5]]) c.drawImage(small, dx * dpr, dy * dpr, page.width, page.height);
    c.restore();
  };

  const takePage = (w: number, h: number, padX: number, padTop: number, dpr: number) => {
    if (!page || !stale) return;
    stale = false;
    page.width = Math.round(w * dpr);
    page.height = Math.round(h * dpr);
    const c = page.getContext('2d');
    if (!c) return;
    const r = bar.getBoundingClientRect();
    const at = { left: r.left - padX, top: r.top - padTop };
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = rgbCss(surface);
    c.fillRect(0, 0, w, h);
    drawDom(c, document.body, {
      origin: at,
      region: { ...at, right: at.left + w, bottom: at.top + h },
      skip: (e) => e === bar || e.hasAttribute('data-glass-skip'),
      onStale: () => { stale = true; redraw(); },
    });
    const inside = new Path2D();
    inside.roundRect(padX - bar.clientLeft, padTop - bar.clientTop, r.width, r.height, r.height / 2);
    soften(c, inside, dpr);
  };

  /** The grounds inside a tab (a count on its icon): they are part of the label, and are enlarged with it. */
  const paintGrounds = (c: CanvasRenderingContext2D, o: DOMRect) => {
    for (const e of bar.querySelectorAll<HTMLElement>('.lg-badge, [data-lg-ground]')) {
      const st = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      if (r.width < 1) continue;
      c.fillStyle = st.backgroundColor;
      c.beginPath();
      c.roundRect(r.left - o.left, r.top - o.top, r.width, r.height, Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.height / 2));
      c.fill();
    }
  };

  const view: GlassView = {
    canvas,
    ctx,
    dirty: false,
    visible: true,
    step: (dt) => {
      const moving = step(dt);
      if (!shape()) { if (drawn) view.dirty = true; rest(); }
      return moving;
    },
    lens: (refresh) => {
      const s = shape();
      if (!s || s.w < 4 || s.h < 4) return null;
      if (refresh) {
        const c = engine.resolveColor(surfaceColorOf(bar.parentElement));
        surface = [c[0], c[1], c[2]];
        tight = getComputedStyle(bar).overflowX !== 'visible';
      }
      const up = clamp(s.lift);
      // Smaller bars lift a little less, so a chip does not become a balloon.
      const grow = tight ? 0 : LIFT_PX * clamp(s.lift, 0, 1.1) * clamp(s.h / 52, 0.6, 1.1);
      const padX = tight ? 0 : 20;
      const padTop = tight ? 0 : 16;
      const padBottom = tight ? 0 : Math.round(s.h * 0.55 + 14);
      const width = (tight ? bar.scrollWidth : bar.clientWidth) + 2 * padX;
      const height = bar.clientHeight + padTop + padBottom;
      const hx = ((s.w + grow) / 2) * s.along;
      const hy = ((s.h + grow) / 2) * s.across;
      const pill = s.radius >= Math.min(s.w, s.h) / 2 - 0.5;
      // Every lifted drop is a capsule, as on iOS; one with small corners rounds as it rises.
      const radius = pill ? 999 : lerp(Math.min(s.radius, hx, hy), Math.min(hx, hy), up);
      const box = bar.getBoundingClientRect();
      return {
        left: -padX,
        top: -padTop,
        width,
        height,
        unit: s.h / UNITS,
        cx: padX + s.x + s.w / 2,
        cy: padTop + s.y + s.h / 2,
        hx,
        hy,
        radius,
        bodyX: 0,
        bevel: 62 * OPTICS,
        face: faceOf('frosted', 2 * hx, 2 * hy, false),
        shadow: tight ? 0 : 0.12,
        shadowSoftness: 34 * OPTICS,
        shadowOffset: 22 * OPTICS,
        strength: Math.max(up, 1e-4),
        color: surface,
        surface,
        edgeClear: 0,
        refraction: {
          paint: (back, front) => {
            back.fillStyle = rgbCss(surface);
            back.fillRect(0, 0, width, height);
            if (page) { takePage(width, height, padX, padTop, back.getTransform().a); back.drawImage(page, 0, 0, width, height); }
            // The labels are measured on the screen, from the bar's border: the canvas lies inside it, scrolls with
            // it, and is as large as the bar was laid out (the dock draws in, a sheet arrives from 98 %).
            const k = scaleNow();
            for (const c of [back, front]) {
              c.translate(padX - bar.clientLeft + bar.scrollLeft, padTop - bar.clientTop + bar.scrollTop);
              if (Math.abs(k - 1) > 0.002) c.scale(1 / k, 1 / k);
            }
            const back0 = getComputedStyle(bar);
            back.fillStyle = back0.backgroundColor;
            back.beginPath();
            back.roundRect(0, 0, box.width, box.height, Math.min(parseFloat(back0.borderTopLeftRadius) || 0, box.height / 2));
            back.fill();
            if (up < 1) {
              back.globalAlpha = 1 - up;
              back.fillStyle = rgbCss(tone === 'ink' ? INK : PAPER);
              back.beginPath();
              back.roundRect(s.x + s.w / 2 - hx, s.y + s.h / 2 - hy, 2 * hx, 2 * hy, Math.min(radius, hx, hy));
              back.fill();
              back.globalAlpha = 1;
            }
            // The labels are bent by themselves: the lens enlarges them, and not the bar. Ink under clear glass; on the
            // ink drop, paper until it clears.
            paintGrounds(front, box);
            paintOptions(null, front, bar, rgbCss(tone === 'ink' && up < 0.45 ? PAPER : INK), (own) => own, redraw);
          },
          refract: 0,
          magnify: 0,
          dispersion: 0,
          tab: { lift: Math.max(up, 1e-4), size: clamp(s.lift), zoom: 1 + MAGNIFY * clamp(s.lift), dark: false, px: (2 * hy) / 78 },
          blurCenter: 0,
          blurEdge: 0,
          frost: 0,
        },
        cursorLight: true,
        pointerLight: true,
        screenX: box.left + s.x + s.w / 2,
        screenY: box.top + s.y + s.h / 2,
      };
    },
    drawn: () => {
      if (drawn || !shape()) return;
      drawn = true;
      bar.setAttribute('data-lg-glass', '');
    },
    lost: rest,
  };
  engine.add(view);
  return {
    wake: () => { view.dirty = true; engine.wake(); },
    dispose: () => { engine.remove(view); rest(); canvas.remove(); },
  };
}
