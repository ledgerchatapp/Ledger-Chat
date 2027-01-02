/**
 * lib/theme/appearance.ts: light or dark, and the only place that says it (docs/design/DARK_MODE.md; the operator's decision,
 * docs/plan/DECISIONES_2027-01-01.md, D-2).
 *
 * Light is the default, and only the person changes it: nothing looks at what the device prefers. The choice is `data-theme` on <html>;
 * the colours follow from the stylesheets, so no component asks which mode is on to choose a colour.
 *
 * Where it is kept: on this device (APPEARANCE_KEY), so that the first paint is already right, and in the account (`appearance`,
 * lib/settings/schema.ts), so that the other devices follow. Who chooses on a page without having signed in leaves it marked
 * (CHOSEN_HERE_KEY): on opening the account that choice wins over the one the account had.
 *
 * It is not the `theme` of useSettingsStore nor the one of ui-store. Those have said 'dark' or 'system' by default for a year on
 * devices that have always been light: whoever reads them turns everybody's app dark.
 */

export type Appearance = 'light' | 'dark';
/** `ledger_`, so that "Delete all data" takes it as well (lib/settings/localWipe.ts). */
export const APPEARANCE_KEY = 'ledger_appearance';
export const CHOSEN_HERE_KEY = 'ledger_appearance_chosen_here';
/** The colour of the bars at the top of the app, so the bar of the system and ours are one piece. In capitals: the script below compares them so. */
export const THEME_COLOR: Record<Appearance, string> = { light: '#FFF9F2', dark: '#1C220A' };

/** Only the exact word turns it on: a missing or broken value is light. */
export const asAppearance = (v: unknown): Appearance => (v === 'dark' ? 'dark' : 'light');

/**
 * Runs in the <head>, before anything is painted (app/layout.tsx). It also keeps the colour of the browser's bar and the icon of the tab
 * in step: Next.js writes those tags again when the page changes, so they are looked after here and not in a component. Written as text
 * because it cannot import anything. A page with a bar of its own colour keeps it.
 */
export const BOOT_SCRIPT = `(function(){var e=document.documentElement,K='${APPEARANCE_KEY}',L='${THEME_COLOR.light}',D='${THEME_COLOR.dark}';
var read=function(){try{return localStorage.getItem(K)==='dark'}catch(_){return false}};
var I=[['/favicon.svg','/favicon-dark.svg'],['/favicon-16x16.png','/favicon-dark-32x32.png'],['/favicon.png','/favicon-dark-32x32.png']];
var head=function(){var d=e.getAttribute('data-theme')==='dark';
document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){var c=(m.getAttribute('content')||'').toUpperCase();
if(d&&c===L){m.setAttribute('data-was',L);m.setAttribute('content',D)}else if(!d&&c===D&&m.getAttribute('data-was')){m.removeAttribute('data-was');m.setAttribute('content',L)}});
document.querySelectorAll('link[rel~="icon"]').forEach(function(l){var h=(l.getAttribute('href')||'').split('?')[0],w=l.getAttribute('data-was');
if(d){for(var i=0;i<I.length;i++)if(h===I[i][0]){l.setAttribute('data-was',l.getAttribute('href'));l.setAttribute('href',I[i][1])}}else if(w){l.removeAttribute('data-was');l.setAttribute('href',w)}})};
e.setAttribute('data-theme',read()?'dark':'light');
try{new MutationObserver(head).observe(e,{attributes:true,attributeFilter:['data-theme']});new MutationObserver(head).observe(document.head,{childList:true})}catch(_){}
document.addEventListener('DOMContentLoaded',head);
addEventListener('storage',function(s){if(s.key===K)e.setAttribute('data-theme',s.newValue==='dark'?'dark':'light')});
})()`;

const root = () => (typeof document === 'undefined' ? null : document.documentElement);

/** What is on the screen now. On the server, light. */
export const currentAppearance = (): Appearance => asAppearance(root()?.getAttribute('data-theme'));

/** What this device has kept, for a page that paints before, or without, the script of the <head>. */
export const keptAppearance = (): Appearance => { try { return asAppearance(localStorage.getItem(APPEARANCE_KEY)); } catch { return 'light'; } };

/** Puts it on the screen and keeps it on this device. Says nothing to the account: that is the switch of Settings, or the account itself when it opens. */
export function applyAppearance(value: unknown): void {
  const el = root(), next = asAppearance(value);
  if (!el) return;
  try { localStorage.setItem(APPEARANCE_KEY, next); } catch { /* a private window keeps it until it is closed */ }
  if (el.getAttribute('data-theme') === next) return;
  el.setAttribute('data-theme-turning', '');
  el.setAttribute('data-theme', next);
  // Two frames: the one that paints the new colours, and the one after which the transitions may come back.
  const done = () => el.removeAttribute('data-theme-turning');
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(done)); else done();
}

/** What was chosen on a page without an account, and has not been told to one yet. */
export function chosenHere(): Appearance | null {
  try { return localStorage.getItem(CHOSEN_HERE_KEY) === '1' ? currentAppearance() : null; } catch { return null; }
}
/** The account has it now. */
export function toldToAccount(): void { try { localStorage.removeItem(CHOSEN_HERE_KEY); } catch { /* nothing was kept */ } }

/** What the account says, when it opens or when another device changes it. '' is never chosen: each device keeps its own. */
export function appearanceFromAccount(value: unknown): void {
  if ((value === 'light' || value === 'dark') && !chosenHere()) applyAppearance(value);
}

/** The person chose, on a page where no account is open. */
export function chooseHere(value: Appearance): void {
  try { localStorage.setItem(CHOSEN_HERE_KEY, '1'); } catch { /* it lasts what the page lasts */ }
  applyAppearance(value);
}

/** Whether this piece of the page is dark: the mode, unless it is one of those that stay light (data-tone="fixed"). For what paints by itself. */
export const darkHere = (el: Element): boolean => currentAppearance() === 'dark' && !el.closest('[data-tone="fixed"]');

export function onAppearance(tell: () => void): () => void {
  const el = root(); if (!el || typeof MutationObserver === 'undefined') return () => {};
  const mo = new MutationObserver(tell); mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
  return () => mo.disconnect();
}
