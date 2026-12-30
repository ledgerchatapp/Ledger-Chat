'use client';
/**
 * Test-only: Settings mounted alone inside the same containers as /chat (components/chat/surface/
 * ChatSurface.tsx: edge to edge, no card), so Playwright can open every section in WebKit and Chromium without a
 * wallet session. Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1, at /chat?e2e=settings.
 */
import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { LedgerSettingsFull } from '@/components/chat/LedgerSettingsFull';
import { LinkedDeviceApprover } from '@/components/link/LinkedDeviceApprover';

export default function SettingsHarness() {
  return (
    <div data-chat-page="true" className="relative flex flex-col w-full h-full flex-1 min-h-0 overflow-hidden bg-white" style={{ height: '100%', minHeight: '100%', flex: '1 1 0%' }}>
      <div data-glyph-anchor className="relative z-[1] flex flex-col w-full h-full flex-1 min-h-0">
        <div className="flex flex-col h-full w-full min-h-0 overflow-hidden">
          {/* As in the chat: its question has to come up over Settings. */}
          <LinkedDeviceApprover wallet="0x00000000000000000000000000000000000000e2" />
          <AnimatePresence>
            <LedgerSettingsFull key="ledger-settings-full" myAddress="0x00000000000000000000000000000000000000e2" myName="Harness" onClose={() => undefined} />
          </AnimatePresence>
          <div className="relative flex flex-row flex-1 min-h-0 w-full h-full overflow-hidden bg-white" />
        </div>
      </div>
    </div>
  );
}
