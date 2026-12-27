/**
 * components/ui/glass/milk.ts: the milky glass of the secondary buttons, the fields and the bars (26 Dec 2026).
 *
 * The kit's own layer (GlassLayer, `hybrid`) pictures the page behind each piece of glass, again on every frame in which
 * something scrolls near it: on a settings page with ten buttons that was a second of work per scroll on a modest phone.
 * Here these pieces always stand on plain paper, where there is nothing to see through them. So this draws the same
 * glass, by the same engine and with the same light, springs and pull (the numbers are GlassLayer's, MIT), over the
 * colour it stands on: the page is never read, and a scroll costs nothing, because the canvas moves with its control.
 */
import { SPRINGS, clamp, getGlassEngine, lerp, rgbCss, stepSpring, surfaceColorOf, type GlassView, type Rgb, type Spring } from '@/components/liquid-glass/engine';
import { faceOf } from '@/components/liquid-glass/glass-surface';

/** GlassLayer's: how much a press and a hover swell the glass, and the most they may (px). */
const PRESS_SCALE = 1.08;
const HOVER_SCALE = 1.04;
const HOVER_GROW = 0.08;
const MAX_GROW_PX = 6;
const PAPER: Rgb = [1, 249 / 255, 242 / 255];
const INK: Rgb = [28 / 255, 34 / 255, 10 / 255];
const bright = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Draws `host` as milky glass until the function it returns is called. `still`: it holds its place under the finger (a field, a bar). */
export function pour(host: HTMLElement, still: boolean): () => void {
  const engine = getGlassEngine();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!engine || !ctx) return () => {};
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;z-index:-1;max-width:none;pointer-events:none;width:0;height:0';

  let w = 0;
  let h = 0;
  let corner: number | null = null;
  let corners: [number, number, number, number] | undefined;
  let dark = false;
  let ground: Rgb = PAPER;
  let painted = '';
  let ready = false;
  let pressed = false;
  let hovered = false;
  const press: Spring = { x: 0, v: 0 };
  const growX: Spring = { x: 0, v: 0 };
  const growY: Spring = { x: 0, v: 0 };
  const scale: Spring = { x: 1, v: 0 };
  const most = () => 1 + (2 * MAX_GROW_PX) / Math.max(w, 1);
  const off = () => host.matches(":disabled, [aria-disabled='true']");

  const measure = () => {
    w = host.offsetWidth;
    h = host.offsetHeight;
    const st = getComputedStyle(host);
    const px = (v: string) => (v.endsWith('%') ? (Math.min(w, h) * parseFloat(v)) / 100 : parseFloat(v) || 0);
    const four: [number, number, number, number] = [px(st.borderTopLeftRadius), px(st.borderTopRightRadius), px(st.borderBottomRightRadius), px(st.borderBottomLeftRadius)];
    corner = four[0] >= Math.min(w, h) / 2 - 0.5 ? null : four[0];
    corners = corner !== null && four.some((r) => Math.abs(r - four[0]) > 0.01) ? four : undefined;
    // Which light is a matter of the theme, not of what the engine finds behind: a card of paper stays paper in a dark chat.
    // And a control with light words is never on paper, wherever it is. (A row of buttons has no words of its own.)
    const words = engine.resolveColor(st.color);
    dark = !!host.closest('[data-ld-tone="dark"]') || bright([words[0], words[1], words[2]]) > 0.6;
    const c = engine.resolveColor(surfaceColorOf(host.parentElement));
    const found: Rgb = [c[0], c[1], c[2]];
    ground = dark ? (bright(found) < 0.4 ? found : INK) : PAPER;
  };

  const view: GlassView = {
    canvas,
    ctx,
    dirty: true,
    visible: false,
    button: !still,
    flash: still ? 0.5 : 0,
    pull: !still,
    grow: 1,
    step: (dt, quiet) => {
      if (quiet) {
        press.x = growX.x = growY.x = press.v = growX.v = growY.v = 0;
        scale.x = 1;
        view.grow = 1;
        return false;
      }
      const hov = hovered ? 1 : 0;
      const down = pressed || (!still && view.held === true);
      const a = stepSpring(press, down ? 1 : 0, SPRINGS.press, dt);
      const b = stepSpring(growX, hov, SPRINGS.hoverX, dt);
      const c = stepSpring(growY, hov, SPRINGS.hoverY, dt);
      const d = stepSpring(scale, down ? Math.min(PRESS_SCALE, most()) : hov ? Math.min(HOVER_SCALE, most()) : 1, SPRINGS.press, dt);
      view.grow = scale.x;
      return a || b || c || d;
    },
    lens: (refresh) => {
      if (refresh) measure();
      if (w < 2 || h < 2) return null;
      const s = Math.max(0.5, scale.x);
      const p = clamp(press.x, -0.12, 1.15);
      const pc = clamp(press.x);
      const k = lerp(1, Math.min(PRESS_SCALE, most()), p) / s;
      const grow = (h * HOVER_GROW) / s;
      const px = view.pulled?.sx ?? 1;
      const py = view.pulled?.sy ?? 1;
      const hx = ((w / 2) * k + grow * growX.x) * px;
      const hy = ((h / 2) * k + grow * growY.x) * py;
      // Room for the swell and for the longest a pull makes it: one size for good, so no frame allocates a canvas.
      const padX = still ? 4 : Math.ceil(Math.max(10, w * 0.06 + 6));
      const padY = still ? 4 : 10;
      // A pull stretches the host in CSS. The canvas undoes that, and the glass draws the stretch itself: it stays round.
      const undo = px === 1 && py === 1 ? '' : `${(1 / px).toFixed(6)} ${(1 / py).toFixed(6)}`;
      if (canvas.style.scale !== undo) {
        canvas.style.transformOrigin = `${padX + w / 2}px ${padY + h / 2}px`;
        canvas.style.scale = undo;
      }
      const at = host.getBoundingClientRect();
      // (Its colours are drawn a little stronger than what it stands on, which turns warm paper yellow: here they are not.)
      const face = { ...faceOf('hybrid', w, h, dark), saturation: 0.92, frost: 0, shadow: { y: 0, sigma: 1, alpha: 0 } };
      return {
        left: -padX - host.clientLeft,
        top: -padY - host.clientTop,
        width: w + 2 * padX,
        height: h + 2 * padY,
        unit: h / 120,
        cx: padX + w / 2,
        cy: padY + h / 2,
        hx,
        hy,
        radius: corner === null ? 999 : corner * (hy / (h / 2)),
        corners,
        bodyX: 0,
        bevel: lerp(50.4, 62, pc),
        face,
        shadow: 0,
        shadowSoftness: 1,
        shadowOffset: 0,
        strength: 1,
        color: dark ? [0, 0, 0] : [1, 1, 1],
        surface: ground,
        edgeClear: 0.2,
        cursorLight: true,
        pointerLight: true,
        refraction: {
          front: false,
          paint: (back, _front, kept) => {
            const colour = rgbCss(ground);
            if (kept && colour === painted) return false;
            painted = colour;
            back.fillStyle = colour;
            back.fillRect(0, 0, w + 2 * padX, h + 2 * padY);
            return true;
          },
          refract: 0,
          magnify: 0,
          dispersion: 0,
          blurCenter: 0,
          blurEdge: 0,
          frost: 0,
          blur: 0,
        },
        screenX: at.left + at.width / 2,
        screenY: at.top + at.height / 2,
        scale: at.width / Math.max(w * px, 1e-3),
      };
    },
    drawn: () => { if (!ready) { ready = true; host.dataset.glassReady = ''; } },
    lost: () => { delete host.dataset.glassReady; view.grow = 1; },
  };

  const dirty = () => { view.dirty = true; engine.wake(); };
  const onDown = () => { if (!still && !off()) { pressed = true; engine.wake(); } };
  const onUp = () => { if (pressed) { pressed = false; engine.wake(); } };
  const onEnter = (e: PointerEvent) => { if (!still && e.pointerType === 'mouse' && !off()) { hovered = true; engine.wake(); } };
  const onLeave = () => { if (pressed || hovered) { pressed = hovered = false; engine.wake(); } };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);
  host.addEventListener('pointerenter', onEnter);
  host.addEventListener('pointerleave', onLeave);
  const io = new IntersectionObserver(([e]) => { view.visible = e.isIntersecting; if (e.isIntersecting && !ready) dirty(); else if (e.isIntersecting) engine.wake(); });
  io.observe(host);
  const ro = new ResizeObserver(() => { if (host.offsetWidth !== w || host.offsetHeight !== h) dirty(); });
  ro.observe(host);
  // React writes the text of a control that holds nothing else with `textContent`, which takes the canvas out with it.
  const back = new MutationObserver(() => { if (canvas.parentNode !== host && host.isConnected) host.append(canvas); });
  back.observe(host, { childList: true });
  host.append(canvas);
  engine.add(view);

  return () => {
    back.disconnect();
    engine.remove(view);
    io.disconnect();
    ro.disconnect();
    host.removeEventListener('pointerdown', onDown);
    host.removeEventListener('pointerup', onUp);
    host.removeEventListener('pointercancel', onUp);
    host.removeEventListener('pointerenter', onEnter);
    host.removeEventListener('pointerleave', onLeave);
    delete host.dataset.glassReady;
    canvas.remove();
  };
}
