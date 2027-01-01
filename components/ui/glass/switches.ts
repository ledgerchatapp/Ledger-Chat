/**
 * components/ui/glass/switches.ts: the knob of every switch, drawn by the glass kit (26 Dec 2026).
 *
 * A switch keeps its own button, its role, its label and its keyboard. The kit draws the track and the knob over the
 * stylesheet's: at rest the knob is a pearl (lit in lime when it is on, docs/design/BRAND.md); held, or while it
 * crosses, it swells into clear glass that bends the track. The motion and the optics are those of the kit's own
 * Switch (components/liquid-glass, controls/Switch.tsx, MIT), with this app's measures and colours.
 */
import { drawTrack, scaleOptics } from '@/components/liquid-glass/controls/glass/draw';
import { PRESS, pressedLens, saturate, sliderOptics, stepSpring, type Spring } from '@/components/liquid-glass/controls/glass/physics';
import { getGlassRuntime, type GlassViewHandle, type GlassViewSpec } from '@/components/liquid-glass/controls/glass/runtime';
import { darkHere } from '@/lib/theme/appearance';

export const SWITCHES = '.ld-switch, [role="switch"]:is(.lg-ink, .lg-recessed)';
const KNOB = '.ld-switch__knob, .brand-knob';
/** Sixty units is the height of a track, whatever it is on screen. */
const H = 60;
const ROOM = { x: 46, top: 40, bottom: 84 };
const COLOURS = { knob: ['#fff9f2', '#f2ede4'], lit: ['#c8fa00', '#c8fa00'] } as const;
/** In dark, as in app/theme-dark.css: deep lime under the lit knob, where light has ink. */
const TRACK = { light: { off: '#d3d4ce', on: '#292e17' }, dark: { off: '#4b4f3b', on: '#3f4d00' } } as const;
const PRESS_BOUNCE = 0.3;

const mix = (a: string, b: string, t: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** Draws one switch until the function it returns is called. */
function draw(button: HTMLElement, knob: HTMLElement): () => void {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const w = button.clientWidth;
  const h = button.clientHeight;
  const unit = h / H;
  const track = w / unit;
  const size = knob.offsetWidth / unit;
  const pad = (H - size) / 2;
  const travel = track - size - pad * 2;
  const width = (track + ROOM.x * 2) * unit;
  const height = (H + ROOM.top + ROOM.bottom) * unit;
  canvas.style.cssText = `position:absolute;left:${-ROOM.x * unit}px;top:${-ROOM.top * unit}px;width:${width}px;height:${height}px;max-width:none;pointer-events:none;z-index:1`;
  const on = () => button.getAttribute('aria-checked') === 'true';
  const colours = TRACK[darkHere(button) ? 'dark' : 'light']; // GlassRuntime draws it again when the mode changes
  const pos: Spring = { x: on() ? 1 : 0, v: 0 };
  let sim = { pos, press: { x: 0, v: 0 } as Spring };
  let held = false;
  let view: GlassViewHandle | null = null;
  let gone = false;

  const spec: GlassViewSpec = {
    width,
    height,
    unit,
    cursorLight: true,
    step: (dt, reduced) => {
      const to = on() ? 1 : 0;
      if (reduced) { sim = { pos: { x: to, v: 0 }, press: { x: 0, v: 0 } }; return false; }
      const crossing = Math.abs(sim.pos.x - to) > 0.08;
      const a = stepSpring(sim.pos, to, 15, 1 - PRESS_BOUNCE, dt);
      const b = stepSpring(sim.press, held || crossing ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
      return a || b;
    },
    draw: (_bg, _fg, _tokens, _theme, paint) => {
      const at = saturate(sim.pos.x);
      paint(drawTrack, { x: ROOM.x * unit, y: (ROOM.top + H / 2) * unit, length: w, height: h, fillEnd: (ROOM.x + track) * unit, track: colours.off, accent: colours.on, fillOpacity: at });
      const open = { w: size * 1.95, h: size * 1.5 };
      const lens = pressedLens(sim.press.x, { w: size, h: size }, open, 1, { ...scaleOptics(sliderOptics, open.h / 120), refraction: 24, cornerRadius: 999 });
      return {
        ...lens,
        x: ROOM.x + pad + size / 2 + sim.pos.x * travel,
        y: ROOM.top + H / 2,
        stretchX: 1,
        stretchY: 1,
        shiftX: 0,
        frostCenter: mix(COLOURS.knob[0], COLOURS.lit[0], at),
        frostEdge: mix(COLOURS.knob[1], COLOURS.lit[1], at),
      };
    },
  };

  const wake = () => view?.invalidate();
  const down = () => { if (!(button as HTMLButtonElement).disabled) { held = true; wake(); } };
  const up = () => { if (held) { held = false; wake(); } };
  const checked = new MutationObserver(wake);
  checked.observe(button, { attributes: true, attributeFilter: ['aria-checked'] });
  button.addEventListener('pointerdown', down);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.addEventListener(type, up);
  button.append(canvas);
  void Promise.resolve(getGlassRuntime(spec))
    .then((runtime) => runtime.createView(canvas, () => spec, (lost) => { button.toggleAttribute('data-lg-switch', !lost && !gone); }))
    .then((v) => {
      if (gone) { v.dispose(); return; }
      view = v;
      v.invalidate();
      // The stylesheet's knob goes once the kit's is there.
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!gone) button.setAttribute('data-lg-switch', ''); }));
    })
    .catch(() => { canvas.remove(); });

  return () => {
    gone = true;
    checked.disconnect();
    button.removeEventListener('pointerdown', down);
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.removeEventListener(type, up);
    button.removeAttribute('data-lg-switch');
    view?.dispose();
    canvas.remove();
  };
}

/** Draws the switches that are on screen. `scan` looks for new ones; `again` draws them anew, in the colours of the mode; `stop` gives them all back. */
export function watchSwitches(): { scan: (root: ParentNode) => void; tidy: () => void; again: () => void; stop: () => void } {
  const live = new Map<HTMLElement, (() => void) | null>();
  const io = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const el = target as HTMLElement;
      if (!live.has(el)) continue;
      const end = live.get(el);
      if (isIntersecting && !end) {
        const knob = el.querySelector<HTMLElement>(KNOB);
        if (knob && el.clientHeight > 8) live.set(el, draw(el, knob));
      } else if (!isIntersecting && end) { end(); live.set(el, null); }
    }
  });
  const add = (el: Element) => { if (el instanceof HTMLElement && !live.has(el)) { live.set(el, null); io.observe(el); } };
  return {
    scan: (root) => { if (root instanceof Element && root.matches(SWITCHES)) add(root); for (const el of root.querySelectorAll(SWITCHES)) add(el); },
    tidy: () => { for (const [el, end] of [...live]) if (!el.isConnected) { end?.(); io.unobserve(el); live.delete(el); } },
    again: () => { for (const [el, end] of [...live]) if (end) { end(); live.set(el, null); io.unobserve(el); io.observe(el); } },
    stop: () => { io.disconnect(); for (const end of live.values()) end?.(); live.clear(); },
  };
}
