/**
 * "Skip to main content" (app/layout.tsx) takes the focus there. A box cannot hold it by itself, so Enter left it nowhere. In the chat
 * the main box starts at the rail: what says `data-skip-to` (the list, and the open conversation after it) goes first.
 */
import { drawn } from './dialog-focus';

export function watchSkipLink(doc: Document = document, shown: (el: Element) => boolean = drawn): () => void {
  const onClick = (e: MouseEvent) => {
    const main = (e.target as Element | null)?.closest?.('a[href="#main-content"]') ? doc.getElementById('main-content') : null;
    if (!main) return;
    e.preventDefault();
    const to = [...main.querySelectorAll<HTMLElement>('[data-skip-to]')].filter(shown).at(-1) ?? main;
    if (!to.hasAttribute('tabindex')) {
      to.tabIndex = -1; to.style.outline = 'none';
      // Only while it has it: a click inside must not bring the focus back here.
      to.addEventListener('blur', () => to.removeAttribute('tabindex'), { once: true });
    }
    to.focus();
  };
  doc.addEventListener('click', onClick);
  return () => doc.removeEventListener('click', onClick);
}
