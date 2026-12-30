/**
 * lib/gifts/forget.ts: signing out with a gift whose message has not gone out yet (outbox.ts). The gift stays on the list, so that nobody
 * pays for it twice; what was written with it does not stay on the device. Apart from outbox.ts because the sign-in page loads this.
 */
export function forgetGiftNotes(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage): void {
  const KEY = 'hl.gifts.outbox';
  try {
    const text = storage.getItem(KEY);
    if (text === null) return;
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) throw new Error('not a list');
    storage.setItem(KEY, JSON.stringify(list.map((o: { note?: string }) => ({ ...o, note: undefined }))));
  } catch {
    try { storage.removeItem(KEY); } catch { /* nothing can be written or removed here */ }
  }
}
