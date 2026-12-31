/**
 * lib/chat/compose-box.ts: the text being written in the open chat, outside of the state of the chat (31 Dec 2026).
 *
 * It was a state of the whole screen, and each letter drew all of it again: 23 times for 20 letters, and 56 ms a letter on a slow phone with
 * two messages in sight. Now only the field draws each letter (components/chat/ComposerField.tsx). The screen hears of it when what it shows
 * changes: that there is something written, that it takes more than one line, or which «/» command it is.
 */
import { useMemo, useState, useSyncExternalStore } from 'react';

export interface ComposeBox {
  get(): string;
  set(next: string | ((now: string) => string)): void;
  /** Where the cursor was, or the end. Whoever adds something from outside of the keyboard needs it: the field is not in use then. */
  insert(piece: string): number;
  /** The field says where its cursor stays when the person leaves it. */
  left(at: number): void;
  subscribe(heard: () => void): () => void;
}

export function makeComposeBox(): ComposeBox {
  let text = '', at: number | null = null;
  const listeners = new Set<() => void>();
  const put = (next: string, cursor: number | null) => { at = cursor; if (next === text) return; text = next; for (const f of [...listeners]) f(); };
  return {
    get: () => text,
    set: (next) => put(typeof next === 'function' ? next(text) : next, null),
    insert: (piece) => { const i = Math.min(at ?? text.length, text.length), end = i + piece.length; put(text.slice(0, i) + piece + text.slice(i), end); return end; },
    left: (cursor) => { at = cursor; },
    subscribe: (heard) => { listeners.add(heard); return () => { listeners.delete(heard); }; },
  };
}

/** What the rest of the screen shows of the text, in one word: it is drawn again when this changes, and only then. */
export const lookOf = (text: string): string => `${text.trim() ? 1 : 0}${text.includes('\n') || text.length > 42 ? 1 : 0}${/^\/[a-z]*$/i.test(text) ? text : ''}`;

export interface BoxLook { has: boolean; tall: boolean; command: string }
export function useComposeBox(): [ComposeBox, BoxLook] {
  const [box] = useState(makeComposeBox);
  const look = useSyncExternalStore(box.subscribe, () => lookOf(box.get()), () => '00');
  return [box, useMemo(() => ({ has: look[0] === '1', tall: look[1] === '1', command: look.slice(2) }), [look])];
}
