'use client';
/** lib/push/wake in the chat: this device lets itself be woken, and gives its tokens to the chats of this person. */
import { useCallback, useEffect, useRef } from 'react';
import { WAKE_BEGINS, alertsSay, canWake, give, refresh, turnOn, untold, wakeIsOn } from '@/lib/push/wake/mine';
import { closeWakeAlerts } from '@/lib/push/local-alert';

const START_MS = 6_000, OPEN_AT_FIRST = 60;
const CHAT = /^(?:0x[0-9a-f]{40}|[0-9a-f]{32})$/i;
const isGroup = (chat: string) => !chat.toLowerCase().startsWith('0x');

export interface WakeChat {
  account: string | null | undefined;
  client: { inboxId?: string } | null | undefined;
  /** The chats of the list, the newest first. */
  chats: () => string[];
  /** Muted or blocked: true. No alerts of messages now («Do not disturb»): 'messages', and its calls still ring. */
  quiet: (chat: string) => boolean | 'messages';
  open: string | null;
  /** What an alert may call a chat; null when the person keeps the names out of the alerts. */
  nameOf: ((chat: string) => string) | null;
}
/** Whether this person has written in that chat. Whoever only wrote to them is given nothing: a stranger could ring their phone. */
async function wroteIn(chat: string, account: string): Promise<boolean> {
  const { chatDB } = await import('@/lib/chat/indexeddb');
  const me = account.toLowerCase();
  return (await chatDB.getMessagesForConversation(`dm-${chat.toLowerCase()}`, 100)).some((m: { senderAddress?: string }) => String(m.senderAddress || '').toLowerCase() === me);
}

export function useWake(o: WakeChat): { wrote: (chat: string) => void } {
  const latest = useRef(o);
  latest.current = o;
  const quiet = useCallback((chat: string) => latest.current.quiet(chat), []);
  const giveTo = useCallback((chats: string[]) => {
    const { account, client } = latest.current;
    const to = chats.filter((c) => CHAT.test(c) && c.toLowerCase() !== account?.toLowerCase()).map((chat) => ({ chat, group: isGroup(chat) }));
    if (!account || !client || !to.length || !wakeIsOn()) return;
    void give(account, to, quiet, async (chat, text) => (await import('@/lib/xmtp/client')).sendMessage(client as never, chat, text, account));
  }, [quiet]);

  const { account, client, open } = o;
  useEffect(() => { alertsSay(() => latest.current.nameOf); return () => alertsSay(() => null); }, []);
  useEffect(() => {
    if (!account || !client || !canWake()) return;
    let alive = true;
    const begin = () => {
      void turnOn(account, quiet).then(async (on) => {
        if (!on) return;
        void (await import('@/lib/push/wake/words')).keepWakeWords();
        const written: string[] = [];
        // Those that have none yet, the newest first: some each time it opens, until all of them do.
        for (const chat of untold(account, latest.current.chats().filter((c) => CHAT.test(c))).slice(0, 300)) if (alive && await wroteIn(chat, account).catch(() => false)) { if (written.push(chat) >= OPEN_AT_FIRST) break; }
        if (alive) giveTo(written);
      }).catch(() => undefined);
    };
    const start = setTimeout(begin, START_MS);
    window.addEventListener(WAKE_BEGINS, begin);
    // Muting, blocking and «Do not disturb» count from the moment the app is left: until then it is the app that decides.
    const seen = () => { if (document.visibilityState === 'visible') void closeWakeAlerts(); else void refresh(account, quiet, true); };
    seen();
    document.addEventListener('visibilitychange', seen);
    return () => { alive = false; clearTimeout(start); window.removeEventListener(WAKE_BEGINS, begin); document.removeEventListener('visibilitychange', seen); };
  }, [account, client, quiet, giveTo]);

  // A group is asked about as soon as it is opened: people read in groups where they never write.
  useEffect(() => { if (open && isGroup(open)) giveTo([open]); }, [open, giveTo]);
  return { wrote: useCallback((chat: string) => giveTo([chat]), [giveTo]) };
}
