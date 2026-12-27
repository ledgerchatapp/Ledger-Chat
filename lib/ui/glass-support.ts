/**
 * lib/ui/glass-support.ts: whether this device gets the glass kit, and when (26 Dec 2026).
 *
 * It does if it has WebGL2 on a real GPU, and nobody asked for less: reduced transparency, forced colours, data
 * saver, or Settings › Accessibility › Less glass. The answer is given when the page is idle, never on its way in, and
 * again when one of those changes.
 */
/** On <html> while Settings › Accessibility › Less glass is on (setting `reduce_glass`, lib/wallet/SettingsEnginePXE.ts). */
export const LESS_ATTR = 'data-lg-less';
/** Only a real `true` turns it on. */
export function applyLessGlass(el: { toggleAttribute(name: string, force?: boolean): boolean } | null | undefined, value: unknown): void {
  el?.toggleAttribute(LESS_ATTR, value === true);
}

/** For the tests, whose browser has no GPU: 'on' skips the question. */
const FORCE_KEY = 'hl.lg.kit';

let gpu: boolean | null = null;
/** WebGL2 drawn by a GPU. A browser that would draw it with the processor says so, and the kit would only be slow there. */
export function hasGpu(): boolean {
  if (gpu !== null) return gpu;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    gpu = !!gl;
    // One context is all the page needs: this one is given back.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { gpu = false; }
  return gpu;
}

const forced = () => { try { return sessionStorage.getItem(FORCE_KEY); } catch { return null; } };

/** Tells `answer` whether the kit is wanted, once the page is idle and whenever that changes. Returns the clean-up. */
export function wantsKit(answer: (yes: boolean) => void): () => void {
  const less = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)');
  const root = document.documentElement;
  const say = () => {
    const f = forced();
    if (less.matches || f === 'off' || root.hasAttribute(LESS_ATTR)) return answer(false);
    if (f === 'on') return answer(true);
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return answer(false);
    answer(hasGpu());
  };
  let idle = 0;
  let timer = 0;
  // Safari has no requestIdleCallback.
  const start = () => { if ('requestIdleCallback' in window) idle = window.requestIdleCallback(say, { timeout: 2500 }); else timer = globalThis.setTimeout(say, 600) as unknown as number; };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  less.addEventListener('change', say);
  const mo = new MutationObserver(say);
  mo.observe(root, { attributes: true, attributeFilter: [LESS_ATTR] });
  return () => {
    window.removeEventListener('load', start);
    if (idle) window.cancelIdleCallback(idle);
    if (timer) window.clearTimeout(timer);
    less.removeEventListener('change', say);
    mo.disconnect();
  };
}
