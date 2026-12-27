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
/** What draws WebGL with the processor: Chrome's SwiftShader, Mesa's, and the one of Windows without a driver. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
export const drawnBySoftware = (renderer: unknown): boolean => SOFTWARE.test(String(renderer ?? ''));

/**
 * WebGL2 drawn by a GPU. Drawn by the processor the kit is only slow: its first picture alone held the page for 700 ms. A
 * browser asked not to give such a context gives it all the same now and then, so its name is read too. It stays here.
 */
export function hasGpu(): boolean {
  if (gpu !== null) return gpu;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    // Chrome and Safari say only "WebKit WebGL" until they are asked for the real name.
    const said = gl ? String(gl.getParameter(gl.RENDERER)) : '';
    const more = gl && /^webkit/i.test(said) ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    gpu = !!gl && !drawnBySoftware(more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : said);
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
