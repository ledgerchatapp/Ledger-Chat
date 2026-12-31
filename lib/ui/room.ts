'use client';
/**
 * lib/ui/room.ts: how much height a pane has, written on it as `data-room` so its styles can give way.
 *
 * The screen does not say it: on an iPhone the keyboard leaves the height of the page as it was, and only the pane gets shorter
 * (components/layout/KeyboardViewport.tsx). Nothing is drawn again by React: the attribute is set on the element.
 *
 *   ample    a computer, or a phone with the keyboard closed
 *   short    a small phone, or a phone held sideways
 *   tight    a phone with the keyboard open
 *   least    a small phone, or one held sideways, with the keyboard open
 */
import { useLayoutEffect, type RefObject } from 'react';

export type Room = 'ample' | 'short' | 'tight' | 'least';
export const roomFor = (height: number): Room => (height >= 700 ? 'ample' : height >= 520 ? 'short' : height >= 340 ? 'tight' : 'least');

export function useRoom(pane: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = pane.current;
    if (!el) return;
    const say = () => {
      const h = el.clientHeight;
      if (!h) return; // not on the screen: what it had is kept
      const now = roomFor(h), wide = String(el.clientWidth >= 600);
      if (el.dataset.room !== now) el.dataset.room = now;
      if (el.dataset.wide !== wide) el.dataset.wide = wide;
    };
    say();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(say);
    watch.observe(el);
    return () => watch.disconnect();
  }, [pane]);
}
