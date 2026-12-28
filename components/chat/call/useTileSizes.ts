'use client';
/**
 * How large each person is drawn, in real lines of the screen, and 0 for whoever is out of sight (28 Dec 2026). With it a call
 * through the server asks for each picture in the size it is shown, and for none that is not (lib/calls/sfu/layers.ts).
 */
import { useCallback, useEffect, useRef } from 'react';

const SETTLE_MS = 120;
/** A screen of three pixels for each point shows no more than with two, at the distance of a hand. */
const density = () => Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

/** Gives how to hold each tile: `ref={hold(key)}`. Null `onSizes`, or a browser without observers: nothing is measured. */
export function useTileSizes(onSizes?: (lines: Record<string, number>) => void): (key: string) => (el: HTMLElement | null) => void {
  const say = useRef(onSizes); say.current = onSizes;
  const els = useRef(new Map<string, HTMLElement>()); const seen = useRef(new Map<Element, boolean>()); const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const watch = useRef<{ size: ResizeObserver; sight: IntersectionObserver } | null>(null); const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const measure = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null; const out: Record<string, number> = {};
      // The picture covers its tile, so a tile wider than the picture asks for more lines than it is high.
      for (const [key, el] of els.current) out[key] = seen.current.get(el) === false ? 0 : Math.round(Math.max(el.clientHeight, (el.clientWidth * 9) / 16) * density());
      say.current?.(out);
    }, SETTLE_MS);
  }, []);
  const observers = useCallback(() => {
    if (watch.current || !say.current || typeof ResizeObserver === 'undefined' || typeof IntersectionObserver === 'undefined') return watch.current;
    watch.current = { size: new ResizeObserver(measure), sight: new IntersectionObserver((list) => { for (const e of list) seen.current.set(e.target, e.isIntersecting); measure(); }) };
    return watch.current;
  }, [measure]);
  useEffect(() => () => { watch.current?.size.disconnect(); watch.current?.sight.disconnect(); watch.current = null; if (timer.current) clearTimeout(timer.current); timer.current = null; }, []);
  return useCallback((key) => {
    let f = refs.current.get(key);
    if (!f) refs.current.set(key, (f = (el) => {
      const o = observers(); const before = els.current.get(key);
      if (before && before !== el) { o?.size.unobserve(before); o?.sight.unobserve(before); seen.current.delete(before); els.current.delete(key); }
      if (el && o) { els.current.set(key, el); o.size.observe(el); o.sight.observe(el); } else if (!el) refs.current.delete(key);
      if (o) measure();
    }));
    return f;
  }, [measure, observers]);
}
