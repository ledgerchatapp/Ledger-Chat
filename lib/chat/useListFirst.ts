'use client';
/** What the chat needs to paint its list before there is a message client. The rule, and why it does not answer yet: ./list-first.ts. */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { toast } from 'sonner';
import { pinLockEnabled } from '@/lib/auth/pin-lock';
import { loadBlockList } from '@/lib/chat/blockList';
import { chatUnder, LIST_ALONE_MS, mayShowTheListFirst } from '@/lib/chat/list-first';
import { useT } from '@/lib/i18n/client';
import { passkeyLockAvailable, passkeyLockOn } from '@/lib/security/app-lock';
import { vault } from '@/lib/core/SecureVault';

type Locks = { passkey_lock?: unknown; biometric_lock?: unknown; last_synced_at?: unknown };
/** The lock of the app, with the passkey or with the PIN, as some settings say it. */
export const lockedBy = (settings: Locks, account: string | null | undefined): boolean =>
  passkeyLockOn(settings.passkey_lock, passkeyLockAvailable(account)) || (!!settings.biometric_lock && pinLockEnabled());

export function useListFirst(now: {
  client: unknown;
  account: string | null | undefined;
  chats: number;
  onboarded: boolean;
  /** The settings of the account, once they have been read. */
  settings: Locks | null;
  failed: boolean;
  signing: boolean;
  busy: boolean;
  inCall: boolean;
  /** Opens a chat, or asks for its PIN. */
  open: (peer: string) => void;
}) {
  const tr = useT();
  const { client, account, failed, signing, inCall } = now;
  const clientRef = useRef(client); clientRef.current = client;
  const openRef = useRef(now.open); openRef.current = now.open;
  /** Whose list has been read on this device, and whether the lock is on in the copy of the settings that is here. */
  const [read, setRead] = useState<{ of: string; locked: boolean | null } | null>(null);
  const [gaveWay, setGaveWay] = useState(false);
  const [tapped, setTapped] = useState<{ peer: string; of: string } | null>(null);
  const peer = tapped && tapped.of === account ? tapped.peer : null;

  useEffect(() => {
    if (client) { setGaveWay(false); return; }
    if (inCall) return; // the screen of a call that somebody answered is not taken away
    if (failed || signing) { setGaveWay(true); return; }
    const t = setTimeout(() => setGaveWay(true), LIST_ALONE_MS);
    return () => clearTimeout(t);
  }, [client, inCall, failed, signing]);

  useEffect(() => {
    if (!client || !peer) return;
    setTapped(null); openRef.current(peer);
  }, [client, peer]);

  /** The messages are not open yet: says so, and is true. For what can be pressed outside the list. */
  const stillOpening = useCallback((): boolean => {
    if (clientRef.current) return false;
    toast.message(tr("Ledger Chat is still connecting. Try again in a moment."));
    return true;
  }, [tr]);

  /**
   * Before the list of this device is painted: who is blocked, so that they are not on the screen for a moment, and the lock. Both from the
   * device itself, and not from the state of the chat, which may not have them yet.
   */
  const readHere = useCallback(async (): Promise<Set<string>> => {
    const [blocked, saved] = await Promise.all([loadBlockList().catch(() => [] as string[]), vault.getItem(`pxe_settings_${String(account).toLowerCase()}`).catch(() => null)]);
    let locked: boolean | null = null;
    try { if (saved) locked = lockedBy(JSON.parse(saved) as Locks, account); } catch { /* not known */ }
    setRead({ of: String(account), locked });
    return new Set(blocked.map((p) => p.toLowerCase()));
  }, [account]);

  const onTap = (e: MouseEvent<HTMLElement>): void => {
    if (client || e.target !== e.currentTarget) return;
    const under = chatUnder(e.currentTarget.querySelector<HTMLElement>('.lg-canvas[inert]'), e.clientX, e.clientY);
    if (under) setTapped({ peer: under, of: String(account) }); else stillOpening();
  };

  const show = !client && mayShowTheListFirst({
    listOf: read?.of ?? null, account, chats: now.chats, onboarded: now.onboarded, lockedHere: read?.locked ?? null,
    // Settings without a date are the ones of nobody: the account's could not be read (lib/wallet/SettingsEnginePXE.ts).
    lockedThere: now.settings?.last_synced_at ? lockedBy(now.settings, account) : null,
    gaveWay, failed, signing, busy: now.busy, inCall,
  });
  return { show, tapped: peer, onTap, stillOpening, readHere };
}
