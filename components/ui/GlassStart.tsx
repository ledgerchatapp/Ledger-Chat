'use client';
/**
 * components/ui/GlassStart.tsx: the live glass on the pages that do not draw the app's shell (the phone landing, /play,
 * /lab). Nothing of it is in what those pages download to appear (scripts/ui/mobile-budget.mjs), and nothing of it runs
 * for who only looks: it comes after the first touch, key or scroll, when the browser has nothing else to do. Loaded with
 * the page idle, it still held the first visit for 760 ms on the phone of Lighthouse.
 */
import { useEffect, useState, type ComponentType } from 'react';

const FIRST = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;

export function GlassStart() {
  const [Fx, setFx] = useState<ComponentType | null>(null);
  useEffect(() => {
    let here = true;
    const go = () => { import('@/components/ui/LiquidGlassFx').then((m) => { if (here) setFx(() => m.default); }, () => { /* offline: the stylesheet's glass */ }); };
    let idle = 0;
    let timer = 0;
    const deaf = () => { for (const e of FIRST) window.removeEventListener(e, soon, { capture: true }); };
    const soon = (e: Event) => {
      // The phone of the landing scrolls by itself, inside: that is nobody's hand.
      if (e.type === 'scroll' && (e.target !== document || window.scrollY < 1)) return;
      deaf();
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(go, { timeout: 4000 }); else timer = globalThis.setTimeout(go, 600) as unknown as number;
    };
    for (const e of FIRST) window.addEventListener(e, soon, { capture: true, passive: true });
    return () => { here = false; deaf(); if (idle) window.cancelIdleCallback(idle); window.clearTimeout(timer); };
  }, []);
  return Fx ? <Fx /> : null;
}
