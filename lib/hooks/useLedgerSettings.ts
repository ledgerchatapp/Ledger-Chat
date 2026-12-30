'use client';
/**
 * Subscribes a component to the settings engine (lib/wallet/SettingsEnginePXE.ts).
 * Lives here, outside any screen, so the settings screen and the chat share it without
 * pulling each other into their bundles (the old LedgerChatSettings screen is gone, 6 Dec 2026).
 */
import { useEffect, useState } from 'react';
import { pxeEngine, DEFAULT_PXE_SETTINGS, type LedgerProtocolSettings } from '@/lib/wallet/SettingsEnginePXE';

export function useLedgerSettings(address: string) {
  // Kept with the account they belong to: when the account changes, those of the previous one (its name,
  // its photo) are not shown as the new one's while they load.
  const [loaded, setLoaded] = useState<{ of: string; settings: LedgerProtocolSettings } | null>(null);

  useEffect(() => {
    if (!address || address === '0x0') return;
    return pxeEngine.subscribe(address, (next) => {
      setLoaded({ of: address, settings: next });
    });
  }, [address]);

  // A wallet that reconnects has no address for a moment: that is not another account.
  const isLoaded = !!loaded && (!address || address === '0x0' || loaded.of.toLowerCase() === address.toLowerCase());
  const settings = isLoaded ? loaded!.settings : DEFAULT_PXE_SETTINGS;

  const updateSetting = async <K extends keyof LedgerProtocolSettings>(key: K, value: LedgerProtocolSettings[K]) => {
    await pxeEngine.mutate(address, key, value);
  };
  const updateBatch = async (mutations: Partial<LedgerProtocolSettings>) => {
    await pxeEngine.mutateBatch(address, mutations);
  };
  return { settings, updateSetting, updateBatch, isLoaded };
}
