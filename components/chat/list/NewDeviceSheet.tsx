'use client';

/**
 * Design 015, form B (27 Dec 2026, docs/plan/fichas/015-recuperacion-completada.md): once, on a new
 * device, after its first run. The rules are in lib/sync/new-device-sheet.ts.
 *
 * The board's structure with what the code knows: a title, where things are decrypted, a card with the
 * chats (icon and word) and the earlier messages, a note and «Review my devices», which opens Linked
 * devices in the same sheet, and «Not now». Not from the board: «Account recovered» (the device cannot
 * tell), «Communities 3 of 5» and «Wallet ready» (nothing measures them; the wallet is protected) and
 * «disconnect it now» for a phone (only a linked computer can be unlinked).
 */
import React, { useEffect, useRef, useState } from 'react';
import { LdCard, LdNote, LdRow, LdSheet, LdStatus } from '@/components/ledger-ds';
import { LinkedDevicesPanel } from '@/components/link/LinkedDevicesPanel';
import { OnPage } from '@/components/ui/OnPage';
import { useT } from '@/lib/i18n/client';
import { getDeviceSetup, onDeviceSetup, type DeviceSetup } from '@/lib/sync/device-setup';
import { FIRST_SYNC_BODY } from '@/lib/sync/first-sync';
import { NEW_DEVICE_SHEET_NOTE, markNewDeviceSheetShown, newDeviceSheetDue, newDeviceSheetShown, newDeviceSheetView } from '@/lib/sync/new-device-sheet';

export function NewDeviceSheet({ address, fixed }: { address?: string | null; /** Harness only: a fixed state, always shown. */ fixed?: DeviceSetup }) {
  const tr = useT();
  const [setup, setSetup] = useState<DeviceSetup>(() => fixed ?? getDeviceSetup());
  const sawOpening = useRef(setup.phase === 'opening');
  const [open, setOpen] = useState(!!fixed);
  const [devices, setDevices] = useState(false);

  useEffect(() => {
    if (fixed) return;
    return onDeviceSetup((s) => {
      if (s.phase === 'opening') sawOpening.current = true;
      setSetup(s);
    });
  }, [fixed]);

  useEffect(() => {
    if (fixed || open) return;
    if (!newDeviceSheetDue(setup, sawOpening.current, newDeviceSheetShown(address))) return;
    markNewDeviceSheetShown(address);
    setOpen(true);
  }, [fixed, open, setup, address]);

  // Escape closes Linked devices too, as LdSheet does for the first step.
  useEffect(() => {
    if (!devices) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setDevices(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [devices]);

  const view = newDeviceSheetView(setup);
  if (!open || !view) return null;
  const close = () => { setOpen(false); setDevices(false); };

  // «Review my devices»: Linked devices, as Settings opens it, in the same place (it has its own
  // title and Close, so it is not wrapped in a second titled sheet).
  if (devices) {
    return (
      <OnPage>
        <button type="button" className="ld-scrim" aria-label={tr('Close')} onClick={close} />
        <div className="ld-sheet" role="dialog" aria-modal="true" aria-label={tr('Linked devices')} style={{ maxHeight: '90dvh', overflowY: 'auto' }} data-testid="new-device-sheet-devices">
          <LinkedDevicesPanel address={address} onClose={close} />
        </div>
      </OnPage>
    );
  }

  return (
    <LdSheet open title={tr('New device on your account')} onClose={close}>
      <div className="flex flex-col gap-4" data-testid="new-device-sheet" data-phase={setup.phase}>
        <p className="ld-meta">{tr(FIRST_SYNC_BODY)}</p>
        <LdCard>
          <LdRow title={tr('Chats')} trailing={<LdStatus kind={view.chatsStatus}>{tr(view.chatsWord)}</LdStatus>} />
          <LdRow title={tr('Earlier messages')} subtitle={tr(view.earlier)} />
        </LdCard>
        <LdNote icon="alert">{tr(NEW_DEVICE_SHEET_NOTE)}</LdNote>
        <div className="flex flex-col gap-2">
          <button type="button" className="ld-btn ld-btn--primary" onClick={() => setDevices(true)}>{tr('Review my devices')}</button>
          <button type="button" className="ld-btn ld-btn--text" style={{ minHeight: 44 }} onClick={close}>{tr('Not now')}</button>
        </div>
      </div>
    </LdSheet>
  );
}

export default NewDeviceSheet;
