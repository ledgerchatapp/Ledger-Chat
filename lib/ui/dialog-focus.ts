/**
 * lib/ui/dialog-focus.ts: the keyboard inside whatever is open (30 December 2026).
 *
 * The app has more than fifty boxes that cover the rest (`aria-modal="true"`), written at different times. Some took the focus when they
 * opened; many did not, and almost none kept it: Tab went on through the chat behind, dimmed and out of sight. Seven people who use the
 * keyboard, or a screen reader, met it in as many places. One piece looks after all of them, also those that will be written:
 *
 *  - when a box opens, the focus goes into it, to the box itself: a screen reader says its name, and on a phone no keyboard jumps up.
 *    A box that has already put the focus where it wants keeps it there;
 *  - Tab goes round inside the box on top;
 *  - when it closes, the focus goes back to what opened it.
 *
 * A screen that covers the rest without stopping it (Settings on a computer, next to the rail) says `data-takes-focus`: the focus goes in
 * and comes back, and Tab is free.
 */
const MODAL = '[aria-modal="true"]';
const TAKES = `${MODAL}, [data-takes-focus]`;
const CAN = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, audio[controls], video[controls], [contenteditable="true"], [tabindex]:not([tabindex^="-"])';
/** What opens over a box and lives apart from it in the page. */
const OVER = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="status"], [role="alert"]';

export const drawn = (el: Element): boolean => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]');

/** Starts looking after the page. What it returns stops it. `shown` is only changed by the tests, where nothing is drawn. */
export function watchDialogs(doc: Document = document, shown: (el: Element) => boolean = drawn): () => void {
  const win = doc.defaultView!;
  let stack: { box: HTMLElement; from: HTMLElement | null }[] = [];
  /** What had the focus, newest first: by the time a box is found, its own code may have moved it already. */
  let past: HTMLElement[] = [];
  let planned = 0;

  const now = () => doc.activeElement as HTMLElement | null;
  const nowhere = () => { const a = now(); return !a || a === doc.body || !a.isConnected; };
  const usable = (el: HTMLElement | null | undefined): el is HTMLElement => !!el && el.isConnected && shown(el);
  const top = () => stack.filter((s) => s.box.matches(MODAL)).at(-1)?.box ?? null;

  const enter = (box: HTMLElement) => {
    if (box.contains(now())) return;
    const at = box.querySelector<HTMLElement>('[data-autofocus]') ?? box;
    if (at === box && !box.hasAttribute('tabindex')) { box.tabIndex = -1; box.style.outline = 'none'; }
    at.focus({ preventScroll: true });
  };

  const look = () => {
    planned = 0;
    const open = [...doc.querySelectorAll<HTMLElement>(TAKES)].filter(shown);
    const closed = stack.filter((s) => !open.includes(s.box));
    stack = stack.filter((s) => open.includes(s.box));
    // Several can close at once (a sheet and the screen under it): what opened the first of them is the one to go back to.
    const back = closed.map((s) => s.from).find((from) => usable(from) && !closed.some((s) => s.box.contains(from)));
    const opened = open.filter((box) => !stack.some((s) => s.box === box));
    if (closed.length && !opened.length && (nowhere() || closed.some((s) => s.box.contains(now())))) (back ?? stack.at(-1)?.box)?.focus({ preventScroll: true });
    for (const box of opened) {
      stack.push({ box, from: past.find((el) => !box.contains(el) && usable(el)) ?? null });
      enter(box);
    }
  };
  // After the box's own effects, so that its choice is the one that stays.
  const plan = () => { planned ||= win.setTimeout(look, 0); };

  const onFocus = (e: FocusEvent) => { const el = e.target as HTMLElement; past = [el, ...past.filter((x) => x !== el && x.isConnected)].slice(0, 8); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    const box = top(); if (!box) return;
    const at = now();
    const over = at && !box.contains(at) ? at.closest<HTMLElement>(OVER) : null;
    if (over && !over.contains(box) && !stack.some((s) => s.box === over || s.box.contains(over))) return;
    const all = [...box.querySelectorAll<HTMLElement>(CAN)].filter(shown);
    if (!all.length) { e.preventDefault(); enter(box); return; }
    const first = all[0], last = all[all.length - 1], inside = !!at && box.contains(at);
    const goes = !inside ? (e.shiftKey ? last : first) : e.shiftKey && (at === first || at === box) ? last : !e.shiftKey && at === last ? first : null;
    if (goes) { e.preventDefault(); goes.focus(); }
  };

  const seen = new win.MutationObserver(plan);
  seen.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'data-takes-focus', 'hidden', 'inert'] });
  doc.addEventListener('focusin', onFocus, true);
  doc.addEventListener('keydown', onKey, true);
  plan();
  return () => { seen.disconnect(); if (planned) win.clearTimeout(planned); doc.removeEventListener('focusin', onFocus, true); doc.removeEventListener('keydown', onKey, true); };
}
