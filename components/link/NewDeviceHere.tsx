'use client';

/**
 * Design 015, form B (27 Dec 2026, docs/plan/fichas/015-recuperacion-completada.md): «This device is new on your account».
 *
 * Once per installation, when a new installation's first run has finished here (lib/sync/new-device-here.ts), a sheet says
 * only what the device knows: where things are decrypted (FIRST_SYNC_BODY), the chats as an icon and a word, and the earlier
 * messages, all from lib/sync/first-sync.ts. Then a note that is true today: a linked computer is unlinked in Settings ›
 * Linked devices; a phone with its own passkey cannot be signed out from there. «Review my devices» opens that same screen.
 *
 * Left out of the board, because the code does not know or does not measure it: «Account recovered» (the device cannot
 * tell a recovery from another device), «Communities 3 of 5» and the wallet row (protected surface).
 * One sheet at every width: the desktop panel of 030 leaves 12 s after `ready` and has no way to Linked devices.
 */
import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { LdCard, LdNote, LdRow, LdSheet, LdStatus } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { getDeviceSetup, onDeviceSetup, type DeviceSetup } from '@/lib/sync/device-setup';
import { FIRST_SYNC_BODY, firstSyncView } from '@/lib/sync/first-sync';
import { browserStore, markNewDeviceHereShown, newDeviceHereDue } from '@/lib/sync/new-device-here';

// Loaded only when «Review my devices» is pressed, as Settings itself is (LedgerChatV2 loads it apart).
const LinkedDevicesPanel = dynamic(() => import('@/components/link/LinkedDevicesPanel').then((m) => m.LinkedDevicesPanel), { ssr: false });

export const NEW_DEVICE_HERE_NOTE = 'Lost another device? A linked computer is unlinked in Settings › Linked devices. A phone with its own passkey cannot be signed out from here.';

export function NewDeviceHereSheet({ setup, onDevices, onClose }: { setup: DeviceSetup; onDevices: () => void; onClose: () => void }) {
  const t = useT();
  // The words of the first run as they were when it finished (the 030 panel's own, without its 12 s window).
  const view = firstSyncView(setup, setup.at);
  return (
    <LdSheet open title={t('This device is new on your account')} onClose={onClose}>
      <div data-testid="new-device-here" data-phase={setup.phase}>
        <p className="ld-meta" style={{ margin: '0 0 12px' }}>{t(FIRST_SYNC_BODY)}</p>
        {view ? (
          <div style={{ margin: '0 0 12px' }}>
            <LdCard>
              <LdRow
                title={t('Chats')}
                subtitle={view.total !== null ? t('{total} on your contact list', { total: view.total }) : undefined}
                trailing={<LdStatus kind={view.chatsStatus}>{t(view.chatsWord)}</LdStatus>}
              />
              <LdRow title={t('Earlier messages')} subtitle={t(view.earlier)} />
            </LdCard>
          </div>
        ) : null}
        <LdNote icon="alert">{t(NEW_DEVICE_HERE_NOTE)}</LdNote>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
          <button type="button" className="ld-btn ld-btn--primary" onClick={onDevices}>{t('Review my devices')}</button>
          <button type="button" className="ld-btn ld-btn--text" onClick={onClose}>{t('Not now')}</button>
        </div>
      </div>
    </LdSheet>
  );
}

/** Settings › Linked devices, the same panel, in the same kind of sheet as Settings opens it. */
function DevicesSheet({ wallet, onClose }: { wallet?: string | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="lg-scrim fixed inset-0 z-[500] flex items-end justify-center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className="w-full max-w-lg lg-sheet rounded-t-[28px] overflow-hidden flex flex-col" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))', maxHeight: 'calc(100dvh - max(12px, env(safe-area-inset-top)))' }}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-3">
          <LinkedDevicesPanel address={wallet} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}

export function NewDeviceHere({ wallet }: { wallet?: string | null }) {
  const [shown, setShown] = useState<DeviceSetup | null>(null);
  const [devices, setDevices] = useState(false);
  useEffect(() => {
    const look = (s: DeviceSetup) => {
      const store = browserStore();
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (!newDeviceHereDue(s, store, online)) return;
      // Kept first, so a reload or a second tab never shows it again.
      if (markNewDeviceHereShown(String(s.installation), store)) setShown(s);
    };
    look(getDeviceSetup());
    return onDeviceSetup(look);
  }, []);
  if (devices) return <DevicesSheet wallet={wallet} onClose={() => setDevices(false)} />;
  if (!shown) return null;
  return <NewDeviceHereSheet setup={shown} onDevices={() => { setShown(null); setDevices(true); }} onClose={() => setShown(null)} />;
}

export default NewDeviceHere;
