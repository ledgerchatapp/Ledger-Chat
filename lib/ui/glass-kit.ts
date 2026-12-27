/**
 * lib/ui/glass-kit.ts: whether the glass kit is running, for the pieces that ask it for something (the tab bars, the
 * switches). The kit is its own chunk, downloaded once the page is idle; until then, and on devices that do not
 * get it, `glassKit()` is null and each piece draws itself with the stylesheet.
 */
export interface DropShape { x: number; y: number; w: number; h: number; along: number; across: number; lift: number; radius: number }
export interface GlassDrop {
  /** Asks for a frame: the springs are stepped by the kit, so the glass and the bar are drawn on the same one. */
  wake(): void;
  dispose(): void;
}
export interface GlassKit {
  /** The drop of a tab bar. `step` moves its springs and says whether they still move; `shape` is null while it is at rest. */
  drop(bar: HTMLElement, tone: 'pearl' | 'ink', step: (dt: number) => boolean, shape: () => DropShape | null): GlassDrop | null;
}

let kit: GlassKit | null = null;
const heard = new Set<() => void>();
export const glassKit = (): GlassKit | null => kit;
export function setGlassKit(next: GlassKit | null): void {
  if (next === kit) return;
  kit = next;
  for (const f of [...heard]) f();
}
/** Called when the kit starts or stops. Returns how to stop listening. */
export function onGlassKit(f: () => void): () => void {
  heard.add(f);
  return () => { heard.delete(f); };
}
