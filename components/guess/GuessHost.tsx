'use client';
/** The sheet of Guess me in the chat. LedgerChatV2 mounts it once; whoever wants it open says so with openGuess (lib/guess/open.ts). */
import React, { useCallback, useEffect, useState } from 'react';
import { Sheet } from '@/components/chat/ui/kit';
import { ForwardSheet, type ForwardTarget } from '@/components/chat/ForwardSheet';
import { useT } from '@/lib/i18n/client';
import { GUESS_OPEN_EVENT, type GuessOpen } from '@/lib/guess/open';
import { GuessGame } from './GuessGame';
import { People } from './parts';

export function GuessHost({ to, send, targets, sendTo }: {
  /** The open chat, as it is called there. */
  to?: string;
  send: (text: string) => Promise<boolean>;
  /** The chats it can go to when none is open. */
  targets: () => ForwardTarget[];
  sendTo: (text: string, ids: string[]) => void | Promise<void>;
}) {
  const t = useT();
  const [open, setOpen] = useState<(GuessOpen & { n: number }) | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setOpen((x) => ({ ...((e as CustomEvent<GuessOpen>).detail ?? {}), n: (x?.n ?? 0) + 1 }));
    window.addEventListener(GUESS_OPEN_EVENT, on);
    return () => window.removeEventListener(GUESS_OPEN_EVENT, on);
  }, []);
  const close = useCallback(() => setOpen(null), []);
  const choose = useCallback((text: string) => { setOpen(null); setChoosing(text); }, []);
  const inChat = !!open && !open.home && !!to;
  return (
    <>
      <Sheet open={!!open} onClose={close} title={t('Guess me')}>
        {open ? (
          <div className="px-3 pb-4 flex flex-col gap-5">
            <GuessGame
              key={open.n}
              start={open.code ? { code: open.code, who: open.who ?? null } : undefined}
              chat={inChat ? { to, send } : { choose, home: true }}
              onClose={close}
            />
            {open.home ? <section className="px-2 text-[14.5px] text-[#4b4f3b]"><h3 className="ld-title !mb-3">{t('Who knows you best')}</h3><People /></section> : null}
          </div>
        ) : null}
      </Sheet>
      <ForwardSheet
        open={choosing !== null}
        preview={t('Guess me')}
        targets={choosing !== null ? targets() : []}
        onClose={() => setChoosing(null)}
        onSend={(ids) => { const text = choosing; setChoosing(null); if (text) void sendTo(text, ids); }}
      />
    </>
  );
}
