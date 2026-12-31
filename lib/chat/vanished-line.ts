/**
 * The line of the chat list when a disappearing message goes. It used to say «Disappearing message» for good, with nothing like
 * it in the chat any more (30 Dec 2026).
 */
import { useEffect, useRef } from 'react';
import { toMs } from '@/lib/chat/cleared-chats';
import { waitsToBeRead } from '@/lib/chat/burn';
import { DISAPPEARING_PREVIEW, disappears } from '@/lib/chat/unwrap-message';

export interface StoredLine { content: string; sentAtNs: number; burnAtNs?: number }

/** Something that disappears has just been read, here or on another device: its time is known now. */
export const BURN_READ_EVENT = 'hl:burn-read';

/** What has just come in is stored by then: before, a message that is not in the store yet would pass for one that went. */
export const FIRST_LOOK_MS = 5_000;
const LONGEST_WAIT_MS = 6 * 3_600_000;

/** `stored`: what this device keeps of a chat and the person may see. `over`: the last message left, or null when none is. */
export function useVanishedLines(lines: readonly { peerAddress: string; lastMessage?: string; lastAt?: unknown }[], stored: (peer: string) => Promise<StoredLine[]>, over: (peer: string, lineAt: number, last: StoredLine | null) => void): void {
  const io = useRef({ stored, over });
  io.current = { stored, over };
  const waiting = JSON.stringify(lines.filter((c) => c.lastMessage === DISAPPEARING_PREVIEW).map((c) => [c.peerAddress.toLowerCase(), toMs(c.lastAt)]));
  useEffect(() => {
    const chats = JSON.parse(waiting) as [string, number][];
    let stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let next = Infinity;
      for (const [peer, lineAt] of chats) {
        const rows = await io.current.stored(peer).catch(() => null);
        if (stop) return;
        const now = Date.now(), end = (m: StoredLine) => m.burnAtNs || 0;
        const last = rows?.filter((m) => !end(m) || end(m) > now).sort((a, b) => a.sentAtNs - b.sentAtNs).at(-1) ?? null;
        // A second of margin: the line and the message may have been written a moment apart.
        // One that nobody has read has no end yet: BURN_READ_EVENT brings us here again.
        if (last && disappears(last.content, last.burnAtNs) && last.sentAtNs >= lineAt - 1000) next = Math.min(next, waitsToBeRead(end(last)) ? Infinity : end(last) || Infinity);
        else if (rows) io.current.over(peer, lineAt, last);
      }
      if (next < Infinity) timer = setTimeout(look, Math.min(Math.max(next - Date.now(), 0) + 50, LONGEST_WAIT_MS));
    };
    if (!chats.length) return;
    timer = setTimeout(look, FIRST_LOOK_MS);
    const read = () => { clearTimeout(timer); timer = setTimeout(look, 300); }; // once it is stored with its end
    window.addEventListener(BURN_READ_EVENT, read);
    return () => { stop = true; clearTimeout(timer); window.removeEventListener(BURN_READ_EVENT, read); };
  }, [waiting]);
}
