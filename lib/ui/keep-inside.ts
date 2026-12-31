/**
 * Puts a menu where the person pressed, and wholly inside the screen. Its real size is measured: with a number written by hand the menu of a
 * message was wider and taller than the number, and on a phone «Delete for me» and «Report» were below the edge, where nothing reaches (31 Dec 2026).
 */
export function insideOf(at: { x: number; y: number }, size: { width: number; height: number }, view: { width: number; height: number }, gap = 12): { left: number; top: number } {
  const fit = (want: number, long: number, room: number) => Math.max(gap, Math.min(want, room - long - gap));
  return { left: fit(at.x, size.width, view.width), top: fit(at.y, size.height, view.height) };
}

/** For the `ref` of the menu: again at each drawing, since what it holds can change while it is open. */
export function keepInside(el: HTMLElement | null, at: { x: number; y: number }): void {
  if (!el) return;
  // offsetWidth and not the rectangle: it opens with a small animation of its size.
  const view = window.visualViewport, { left, top } = insideOf(at, { width: el.offsetWidth, height: el.offsetHeight }, { width: view?.width ?? window.innerWidth, height: view?.height ?? window.innerHeight });
  el.style.left = `${left}px`; el.style.top = `${top}px`;
}
