'use client';
/**
 * components/ui/glass/GlassRuntime.tsx: the glass kit on every control of Ledger Chat (26 Dec 2026).
 *
 * bilalgursen/liquid-glass (MIT, copied as it is in components/liquid-glass) draws glass in WebGL2: a lens with
 * refraction, light that follows the finger, springs, and buttons that melt into each other. Since that kit
 * draws everything with one shared context, the limit that kept it out on 5 Dec ("about sixteen per page") is gone.
 *
 * There are more than a thousand buttons in the app, so none of them is wrapped by hand. This component watches
 * the page, and to each control that lib/ui/glass-hosts.ts names it hangs one glass layer:
 *   - only what is on screen, at most as many as the device's level allows (lib/ui/glass-tier.ts);
 *   - never while something scrolls: the frames of a scroll belong to the scroll;
 *   - and only once React has taken the control over, so the server's page is never changed under it.
 * Take it away (no WebGL2, a lost context, less transparency asked for) and each control is what it was: the
 * stylesheet's glass, the same size, in the same place.
 *
 * It is a chunk of its own, loaded by components/ui/LiquidGlassFx.tsx when the page is idle.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COHESION, getGlassEngine } from '@/components/liquid-glass/engine';
import { GlassLayer, type GlassOptics } from '@/components/liquid-glass/glass-layer';
import { onAppearance } from '@/lib/theme/appearance';
import { choose, HOSTS, isClear, kindOf, MOST_LOSSES, touches, type GlassKind } from '@/lib/ui/glass-hosts';
import { setGlassKit } from '@/lib/ui/glass-kit';
import { watchStart } from '@/lib/ui/glass-support';
import type { GlassTier } from '@/lib/ui/glass-tier';
import { createDrop } from './drop';
import { pour } from './milk';
import { watchSwitches } from './switches';

/** A scroll is over this long after its last event. */
const SCROLL_END_MS = 140;
/**
 * A control that has just come in waits this long for its glass: a sheet comes in for a third of a second, and those frames are
 * its own. Hung on the way in, six buttons took 100 to 150 ms of one frame on a slow processor; until then the stylesheet's glass shows.
 */
const SETTLE_MS = 420;

/** `born` is 0 for a control that was here and is now made of something else: it changes at once. */
interface Host { el: HTMLElement; kind: GlassKind; key: string; visible: boolean; born: number }

/** When nothing else is asked of the page, and soon in any case. */
const whenIdle = (f: () => void): (() => void) => {
  if (typeof requestIdleCallback === 'function') { const id = requestIdleCallback(f, { timeout: 250 }); return () => cancelIdleCallback(id); }
  const id = window.setTimeout(f, 32);
  return () => window.clearTimeout(id);
};

/** What clear glass is pictured against: the viewer it stands in, not the whole chat that lies under it. */
const SCENE = 'lgScene';
const SCENE_ROOT = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/**
 * Coloured glass, for ink, lime and red. The kit's own shading is made for a white page and turns this brand's warm paper
 * grey: here it is a thin bright rim and a soft light from above. The shadow is the stylesheet's
 * (app/liquid-glass-kit.css): the canvas is smaller, and a sheet does not grow by it.
 */
const COLOURED: GlassOptics = { shadow: 0, inner: 0, fresnel: 0, caustic: 0, reflection: 0.35, bevel: 0.22, rim: 0.8, rimWidth: 0.6 };
const LENS: GlassOptics = { shadow: 0, tintColor: '#141900', saturation: 1.25 };

/**
 * A control that is put in its place by a `transform` (centred by half its own height) keeps it; from any other, the kit takes
 * away what the stylesheet does under the finger, so that it is not pressed twice (app/liquid-glass-kit.css).
 */
function claim(el: HTMLElement, kind: GlassKind): () => void {
  if (getComputedStyle(el).transform !== 'none') el.dataset.glassPlaced = '';
  el.dataset.glassHost = kind;
  return () => { delete el.dataset.glassHost; delete el.dataset.glassPlaced; };
}

/** Glass that stands on plain paper (components/ui/glass/milk.ts): it never pictures the page. */
const Milk = memo(function Milk({ el, kind }: { el: HTMLElement; kind: GlassKind }) {
  useLayoutEffect(() => {
    const leave = claim(el, kind);
    const end = pour(el, kind !== 'pearl');
    return () => { end(); leave(); };
  }, [el, kind]);
  return null;
});

/**
 * One of the kit's own layers, for coloured glass and for what is seen through. The kit finds its host by looking at its
 * canvas's parent, so the canvas is drawn by React in a place of its own, out of sight, and stands in the control only
 * while the layer lives: the control's own children stay React's alone. (Before the kit's effect, which runs after this one.)
 */
const Layer = memo(function Layer({ el, kind }: { el: HTMLElement; kind: GlassKind }) {
  const home = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const span = home.current;
    const canvas = span?.querySelector('canvas');
    if (!span || !canvas) return;
    const leave = claim(el, kind);
    const scene = kind === 'lens' ? el.closest<HTMLElement>(SCENE_ROOT) : null;
    if (scene) scene.dataset[SCENE] = '';
    el.append(canvas);
    // React writes the text of a control that holds nothing else with `textContent`, which takes the canvas out
    // with it. It goes back in before anything is painted.
    const back = new MutationObserver(() => { if (canvas.parentNode !== el && el.isConnected) el.append(canvas); });
    back.observe(el, { childList: true });
    return () => {
      back.disconnect();
      span.append(canvas);
      leave();
    };
  }, [el, kind]);
  return <span ref={home}>{layer(kind)}</span>;
});

function layer(kind: GlassKind) {
  if (kind === 'ink') return <GlassLayer material="tinted" optics={COLOURED} />;
  return <GlassLayer surface="liquid" backdrop="[data-lg-scene]" tint={0.34} blur={5} optics={LENS} />;
}

/** What stands on plain paper. */
const isMilk = (h: Host) => h.kind === 'pearl' || h.kind === 'field' || h.kind === 'bar';

/**
 * The videos that are moving on this page. Clear glass is a picture of what was behind it when it was drawn: over a camera or
 * a video it would be a frozen patch, and drawing it on every frame took the whole main thread when it was measured in a
 * call. There the stylesheet's glass stays, which is the browser's own blur: it follows the picture and costs the page nothing.
 */
const LET_GO = ['pointerup', 'pointercancel', 'blur'] as const;
const VIDEO = ['playing', 'pause', 'ended', 'emptied'] as const;
const moving = () => [...document.querySelectorAll('video')].filter((v) => !v.paused && !v.ended && v.readyState > 1).map((v) => v.getBoundingClientRect());

/** Whether something else lies over it: a sheet that opened on top. (What lets a touch through is not found, and counts as open.) */
const covered = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return [0.5, 0.2, 0.8].every((t) => {
    const top = document.elementFromPoint(r.left + r.width * t, r.top + r.height / 2);
    return !!top && !el.contains(top) && !top.contains(el);
  });
};

/** Whether React has taken this element over: before that, a child of ours would be a difference with the server's page. */
const taken = (el: Element) => Object.keys(el).some((k) => k.startsWith('__reactFiber$'));

export default function GlassRuntime({ tier }: { tier: GlassTier }) {
  const [shown, setShown] = useState<ReadonlyArray<Host>>([]);
  const [epoch, setEpoch] = useState(0);
  const tierNow = useRef(tier);
  tierNow.current = tier;
  const replan = useRef<() => void>(() => {});
  useEffect(() => replan.current(), [tier]);

  useEffect(() => {
    let engine = getGlassEngine();
    if (!engine) return;
    // Buttons do not melt into each other here: the ones that go together are one body already (`lg-cluster`), and the engine goes
    // by where a glass stands, not by what covers it. A header melted into the header of the chat under it.
    COHESION.on = false;
    // The lens of the tab bars is not on the page yet: its part of the shader is made ready while nothing else is going on.
    engine.prepare(['tab'], true);
    setGlassKit({ drop: createDrop });
    const hosts = new Map<Element, Host>();
    let mounted = new Set<Host>();
    let ids = 0;
    let losses = 0;
    let frame = 0;
    let later = 0;
    let scrolling = 0;
    let held = false;
    let noIdle = () => {};
    let noWatch: (() => void) | null = null;

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { const h = hosts.get(e.target); if (h) h.visible = e.isIntersecting; }
      ask();
    });
    const switches = watchSwitches();
    const drop = (h: Host) => { io.unobserve(h.el); hosts.delete(h.el); };
    const look = (el: Element) => {
      if (!(el instanceof HTMLElement)) return;
      const kind = kindOf(el);
      const h = hosts.get(el);
      if (h && h.kind === kind) return;
      if (h) drop(h);
      if (!kind) return;
      hosts.set(el, { el, kind, key: `g${++ids}`, visible: !!h?.visible, born: h ? 0 : performance.now() });
      io.observe(el);
    };
    const scan = (root: ParentNode) => { for (const el of root.querySelectorAll(HOSTS)) look(el); switches.scan(root); };

    const plan = () => {
      frame = 0;
      const now = performance.now();
      if (now < scrolling) { window.clearTimeout(later); later = window.setTimeout(ask, SCROLL_END_MS); return; }
      let wait = 0;
      for (const h of [...hosts.values()]) if (!h.el.isConnected) drop(h);
      switches.tidy();
      const videos = moving();
      const able = [...hosts.values()].filter((h) => {
        if (!h.visible || (videos.length && isClear(h.kind) && touches(h.el.getBoundingClientRect(), videos))) return false;
        if (mounted.has(h)) return true;
        const left = taken(h.el) ? h.born + SETTLE_MS - now : SETTLE_MS;
        if (left <= 0) return true;
        wait = wait ? Math.min(wait, left) : left;
        return false;
      });
      if (wait) { window.clearTimeout(later); later = window.setTimeout(ask, wait + 1); }
      // Looked at only when there is one to add: not on the first frame of a sheet, when asking would lay the page out once more.
      const some = able.some((h) => !mounted.has(h));
      const next = choose(tierNow.current, able.map((h) => ({ host: h, kind: h.kind, mounted: mounted.has(h), covered: some && covered(h.el) }))).map((c) => c.host);
      // What goes, goes at once. What comes, one at a time, between frames, and never under a finger.
      const stay = next.filter((h) => mounted.has(h));
      const turned = next.filter((h) => !mounted.has(h) && !h.born);
      const come = held ? [] : next.filter((h) => !mounted.has(h) && h.born);
      if (come.length > 1) { noIdle(); noIdle = whenIdle(ask); }
      if (!come.length && !turned.length && stay.length === mounted.size) return;
      const shownNow = [...stay, ...turned, ...come.slice(0, 1)];
      mounted = new Set(shownNow);
      setShown(shownNow);
      if (shownNow.length) noWatch ??= watchStart(() => { stop(); setShown([]); });
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(plan); };
    replan.current = ask;

    const mo = new MutationObserver((list) => {
      let any = false;
      for (const m of list) {
        if (m.type === 'attributes') { look(m.target as Element); any = true; continue; }
        for (const n of m.addedNodes) {
          if (!(n instanceof Element) || n instanceof HTMLCanvasElement) continue;
          any = true;
          if (n.matches(HOSTS)) look(n);
          if (n.firstElementChild) scan(n);
        }
        if (m.removedNodes.length) any = true;
      }
      if (any) ask();
    });
    const onDown = () => { held = true; };
    const onUp = () => { if (held) { held = false; ask(); } };
    const onScroll = () => { scrolling = performance.now() + SCROLL_END_MS; };
    /** A context lost (the app came back from the background) left everything in the stylesheet's glass: start again. */
    const check = () => {
      if (document.hidden) return;
      const now = getGlassEngine();
      if (now === engine) return;
      engine = now;
      if (!now || ++losses >= MOST_LOSSES) { stop(); setShown([]); return; }
      setEpoch((n) => n + 1);
    };

    scan(document);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-hidden'] });
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    for (const e of LET_GO) window.addEventListener(e, onUp, { passive: true, capture: true });
    // A camera that turns on or a video that stops. (Media events do not bubble, but they are captured.)
    for (const e of VIDEO) document.addEventListener(e, ask, { capture: true });
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    // Light or dark: every glass has to ask for its colours again.
    const noMode = onAppearance(() => { setEpoch((n) => n + 1); switches.again(); });
    document.addEventListener('pointerdown', check, { passive: true, capture: true });
    ask();
    const stop = () => {
      setGlassKit(null);
      switches.stop();
      mo.disconnect();
      io.disconnect();
      noMode();
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(later);
      noIdle();
      noWatch?.();
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointerdown', onDown, { capture: true });
      for (const e of LET_GO) window.removeEventListener(e, onUp, { capture: true });
      for (const e of VIDEO) document.removeEventListener(e, ask, { capture: true });
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('pointerdown', check, { capture: true });
    };
    return stop;
  }, []);

  return <div hidden data-glass-skip="">{shown.map((h) => (isMilk(h) ? <Milk key={`${h.key}.${epoch}`} el={h.el} kind={h.kind} /> : <Layer key={`${h.key}.${epoch}`} el={h.el} kind={h.kind} />))}</div>;
}
