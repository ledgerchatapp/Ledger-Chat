'use client';

/**
 * hooks/useUnsentProfile.ts: your name, bio and photo reach the server even when the save failed
 * (no signal, server busy). Tried when the chat opens, when the network or the tab comes back, and
 * once a minute while something waits (lib/chat/profileSync.ts).
 */
import { useEffect, useRef } from 'react';
import { sendUnsentProfile, unsentFields } from '@/lib/chat/profileSync';
import { pxeEngine, type LedgerProtocolSettings } from '@/lib/wallet/SettingsEnginePXE';

const EVERY_MS = 60_000;

/** `ready`: the settings of this account are read. Before that its name looks empty, and an empty name would be sent. */
export function useUnsentProfile(address: string, ready: boolean, update: (patch: Partial<LedgerProtocolSettings>) => unknown): void {
  const updateRef = useRef(update);
  updateRef.current = update;
  useEffect(() => {
    if (!ready || !/^0x[0-9a-f]{40}$/i.test(address)) return;
    let alive = true;
    const send = async () => {
      if (!alive || !unsentFields(address).length || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      const r = await sendUnsentProfile(address, () => {
        const s = pxeEngine.get(address);
        return { displayName: s.displayName, bio: s.bio, avatarUrl: s.avatar_url };
      });
      // The photo is on the server now: its address there takes the place of the whole image in the settings.
      if (alive && r?.ok && r.avatarUrl && pxeEngine.get(address).avatar_url.startsWith('data:')) updateRef.current({ avatar_url: r.avatarUrl });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void send(); };
    void send();
    const timer = setInterval(() => { void send(); }, EVERY_MS);
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; clearInterval(timer); window.removeEventListener('online', send); document.removeEventListener('visibilitychange', onVisible); };
  }, [address, ready]);
}
