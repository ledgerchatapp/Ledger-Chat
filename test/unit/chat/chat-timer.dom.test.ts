/** @vitest-environment jsdom */
/**
 * The time of a chat (lib/chat/chat-timer.ts). Until 31 Dec 2026 «Messages will disappear after 10 seconds» was true of one
 * text: the next one, and any photo or voice message, stayed on both sides, and the time went along to the next chat opened.
 */
import fs from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const told = vi.hoisted(() => [] as Array<[string, Record<string, unknown>]>);
vi.mock('@/lib/sync/runtime', () => ({ DEVICE_SYNC_EVENT: 'hl:device-sync', setSynced: (account: string, changes: Record<string, unknown>) => { told.push([account, changes]); } }));

import { TIMER_OPTIONS } from '@/components/chat/BurnTimerSheet';
import { chatTimer, chatTimerSeconds, setChatTimer, timerWords, useChatTimer } from '@/lib/chat/chat-timer';
import { readDictionary } from '@/lib/i18n/fragments';
import { isValidOp } from '@/lib/sync/lww';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ME = '0x' + '1'.repeat(40), ANA = '0x' + 'Aa'.repeat(20), BEN = '0x' + 'b'.repeat(40), GROUP = 'c'.repeat(32);
const EVERY = [...TIMER_OPTIONS.map((o) => o.value).filter((v): v is number => v !== null), 604_800, 7_776_000];

beforeEach(() => { localStorage.clear(); told.length = 0; });

describe('the time that the messages of a chat last', () => {
  it('stays on for the chat until it is turned off, and only for that chat', () => {
    expect(chatTimerSeconds(ANA)).toBe(0);
    expect(setChatTimer(ME, ANA, 10)).toBe(true);
    expect(chatTimerSeconds(ANA)).toBe(10);
    expect(chatTimerSeconds(ANA.toLowerCase())).toBe(10); // the same chat, however its address is written
    expect(chatTimerSeconds(BEN)).toBe(0);
    setChatTimer(ME, ANA, null);
    expect(chatTimer(ANA)).toBe('off');
    expect(chatTimerSeconds(null)).toBe(0);
  });

  it('every time offered can be kept, is told to the other devices, and they accept it', () => {
    for (const peer of [ANA, GROUP]) for (const s of EVERY) {
      told.length = 0;
      expect(setChatTimer(ME, peer, s), String(s)).toBe(true);
      expect(chatTimerSeconds(peer)).toBe(s);
      const [account, changes] = told[0];
      expect(account).toBe(ME);
      for (const [k, v] of Object.entries(changes)) expect(isValidOp([k, v, 1, 'phone1']), `${k} ${v}`).toBe(true);
    }
    told.length = 0;
    setChatTimer(ME, ANA, null);
    expect(told[0][1]).toEqual({ [`disappearing:${ANA.toLowerCase()}`]: null });
  });

  it('every time has its words, in every language', () => {
    for (const lang of ['es', 'de', 'ru', 'zh'] as const) {
      const words = readDictionary(lang);
      for (const s of EVERY) expect(words[timerWords(s)], `${lang} ${s}`).toBeTruthy();
    }
  });

  it('says that it is not on when this device could not keep it', () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    try { expect(setChatTimer(ME, ANA, 10)).toBe(false); } finally { full.mockRestore(); }
    expect(told).toEqual([]);
    expect(setChatTimer(ME, ANA, 11)).toBe(false); // not one of those offered
  });

  it('the screen follows it: changed here, or on another device, or another chat opened', () => {
    const seen: number[] = [];
    const Shown = ({ peer }: { peer: string }) => { seen.push(useChatTimer(peer)); return null; };
    const root = createRoot(document.createElement('div'));
    act(() => root.render(React.createElement(Shown, { peer: ANA })));
    act(() => { setChatTimer(ME, ANA, 30); });
    expect(seen.at(-1)).toBe(30);
    act(() => { localStorage.setItem(`ledger_disappearing_${ANA.toLowerCase()}`, '7d'); window.dispatchEvent(new Event('hl:device-sync')); });
    expect(seen.at(-1)).toBe(604_800);
    act(() => root.render(React.createElement(Shown, { peer: BEN })));
    expect(seen.at(-1)).toBe(0);
    act(() => root.unmount());
  });

  it('what sends reads it for everything, and nothing keeps a time of its own that ends with one message', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain('own = sendBurnSeconds(chatTimer(activePeer), ledgerSettings?.auto_delete_timer)');
    expect(chat).not.toMatch(/setBurnTimer|useState<[^>]*>\([^)]*\);? *\/\/.*TTL/);
    expect(chat).toContain('paid && own ? Math.max(own, PAYMENT_AT_LEAST_S) : own'); // a payment notice does not go in seconds
  });
});
