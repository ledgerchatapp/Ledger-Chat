'use client';
/**
 * lib/works/flag.ts: who sees Living chats (docs/design/LIVING_CHATS.md). NEXT_PUBLIC_LIVING_CHATS, fixed at build time: "1" for
 * everyone, "pilot" for the accounts of AGENT_PILOT_ACCOUNTS (the same list as Ledger Chat Agent), anything else off.
 * It decides what the app shows and guards nothing: an order only does something on a computer that the person linked.
 */
import { useEffect, useState } from 'react';
import { askAgentPilot } from '@/lib/assistant/pilot';

export type LivingMode = 'off' | 'pilot' | 'on';
export const livingMode = (v: string | undefined = process.env.NEXT_PUBLIC_LIVING_CHATS): LivingMode => (v === '1' ? 'on' : v === 'pilot' ? 'pilot' : 'off');

export function useLivingChats(account: string | null): boolean {
  const mode = livingMode();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(false);
    if (mode !== 'pilot' || !account) return;
    let gone = false;
    void askAgentPilot(account).then((yes) => { if (!gone) setAllowed(yes); });
    return () => { gone = true; };
  }, [mode, account]);
  return !!account && (mode === 'on' || (mode === 'pilot' && allowed));
}
