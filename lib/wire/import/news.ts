/** lib/wire/import/news.ts: what the person has to know of the last collection (./collect.ts). The chat shows it (components/chat/OldMessagesBanner.tsx). */

/** `missing`: it did not end well, and it is tried again. `late`: the old network has closed, and there is no other try. */
export type OldNews = { what: 'missing'; again: () => void } | { what: 'late' };

let now: OldNews | null = null;
let whenRead: () => void = () => {};
const listeners = new Set<() => void>();
export function tellOld(n: OldNews | null, read: () => void = () => {}): void { now = n; whenRead = read; listeners.forEach((l) => l()); }
export const oldNews = {
  get: () => now,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  read: () => { whenRead(); tellOld(null); },
};
