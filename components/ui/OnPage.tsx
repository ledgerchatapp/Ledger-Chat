'use client';
/**
 * Drawn on the page itself, whoever opens it: what covers the screen (a sheet, a photo, a story).
 *
 * 1 January 2027: on an iPhone the sheet of a new device came out under the header and under the tab bar, with its title and its two
 * buttons covered. It was drawn inside the list of chats, and there Safari gives each list that scrolls a layer of its own: no z-index
 * takes anything out of it. Chrome does not, so it was seen on no computer. (test/unit/ui/on-page.dom.test.tsx)
 */
import React, { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const never = () => () => {};
/** True in the page, false while the server draws: it has nowhere to draw it, and gives it as it is. Nothing of this is open there. */
const useInPage = () => useSyncExternalStore(never, () => true, () => false);

export function OnPage({ children }: { children: ReactNode }) {
  return useInPage() ? createPortal(children, document.body) : <>{children}</>;
}
