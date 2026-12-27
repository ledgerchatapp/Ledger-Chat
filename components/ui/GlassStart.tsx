'use client';
/**
 * components/ui/GlassStart.tsx: the live glass on the pages that do not draw the app's shell (the phone landing, /play,
 * /lab). Nothing of it is in what those pages download to appear (scripts/ui/mobile-budget.mjs): it comes when the
 * page has loaded and the browser has nothing else to do.
 */
import { useEffect, useState, type ComponentType } from 'react';

export function GlassStart() {
  const [Fx, setFx] = useState<ComponentType | null>(null);
  useEffect(() => {
    let here = true;
    const go = () => { import('@/components/ui/LiquidGlassFx').then((m) => { if (here) setFx(() => m.default); }, () => { /* offline: the stylesheet's glass */ }); };
    const soon = () => { if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 4000 }); else globalThis.setTimeout(go, 1200); };
    if (document.readyState === 'complete') soon();
    else window.addEventListener('load', soon, { once: true });
    return () => { here = false; window.removeEventListener('load', soon); };
  }, []);
  return Fx ? <Fx /> : null;
}
