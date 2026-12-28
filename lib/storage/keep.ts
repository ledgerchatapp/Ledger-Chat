/**
 * Asks the browser to keep what Ledger Chat stores on this device: the messages, their keys and the lists.
 *
 * Without asking, all of it is "best effort": the browser may clear it when space runs low, and Safari clears what a site
 * stored after seven days of use without opening it, unless it was added to the Home Screen
 * (https://web.dev/articles/storage-for-the-web, https://webkit.org/blog/14403/updates-to-storage-policy/). The keys of the
 * messages are only on the device, so that is losing the history. Until 28 December 2026 only the assistant asked.
 *
 * Chrome and Safari answer by themselves. Firefox asks the person, so there it waits until they press the button in
 * Settings › Storage and data.
 */
export type Kept = 'kept' | 'may-clear' | 'unknown';

type Browser = Pick<Navigator, 'userAgent'> & { storage?: Partial<Pick<StorageManager, 'persist' | 'persisted'>> };
const here = (): Browser | undefined => (typeof navigator === 'undefined' ? undefined : navigator);

/** What the browser says now, without asking for anything. */
export async function isKept(nav: Browser | undefined = here()): Promise<Kept> {
  if (typeof nav?.storage?.persisted !== 'function') return 'unknown';
  try { return (await nav.storage.persisted()) ? 'kept' : 'may-clear'; } catch { return 'unknown'; }
}

/** `pressed`: the person asked for it, so the browser may show its own question. */
export async function askToKeep(pressed = false, nav: Browser | undefined = here()): Promise<Kept> {
  const now = await isKept(nav);
  if (now === 'kept' || typeof nav?.storage?.persist !== 'function') return now;
  if (!pressed && /Firefox\//.test(nav.userAgent)) return now;
  try { return (await nav.storage.persist()) ? 'kept' : 'may-clear'; } catch { return now; }
}
