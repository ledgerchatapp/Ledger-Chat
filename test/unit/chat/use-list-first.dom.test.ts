// @vitest-environment jsdom
/** The list before the messages, as the chat uses it (lib/chat/useListFirst.ts): what it reads, when it gives way, and what a tap does. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kept: Record<string, string> = {}, said = vi.fn(), opened = vi.fn();
let pinLock = false, passkeyHere = true;
vi.mock('sonner', () => ({ toast: { message: (t: string) => said(t) } }));
vi.mock('@/lib/i18n/client', () => { const tr = (t: string) => t; return { useT: () => tr }; });
vi.mock('@/lib/auth/pin-lock', () => ({ pinLockEnabled: () => pinLock }));
vi.mock('@/lib/chat/blockList', () => ({ loadBlockList: async () => ['0xBAD'] }));
vi.mock('@/lib/core/SecureVault', () => ({ vault: { getItem: async (k: string) => kept[k] ?? null } }));
vi.mock('@/lib/security/app-lock', () => ({ passkeyLockAvailable: () => passkeyHere, passkeyLockOn: (on: unknown, can: boolean) => on === true && can }));
import { useListFirst } from '@/lib/chat/useListFirst';

type Now = Parameters<typeof useListFirst>[0];
const start: Now = { client: null, account: '0xMe', chats: 2, onboarded: true, settings: null, failed: false, signing: false, busy: false, inCall: false, open: opened };
let root: Root, host: HTMLElement, now: Now, got: ReturnType<typeof useListFirst>;
function Chat() {
  got = useListFirst(now);
  return React.createElement('div', { id: 'out', onClick: got.onTap }, React.createElement('div', { className: 'lg-canvas', inert: !now.client }, React.createElement('button', { 'data-chat-row': '', 'data-peer': '0xana' })));
}
const draw = (more: Partial<Now>) => act(async () => { now = { ...now, ...more }; root.render(React.createElement(Chat)); });
const tap = (on: Element | null) => act(async () => { document.elementFromPoint = () => on; document.getElementById('out')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; vi.useFakeTimers();
  for (const k of Object.keys(kept)) delete kept[k]; kept['pxe_settings_0xme'] = '{}'; pinLock = false; passkeyHere = true; said.mockReset(); opened.mockReset();
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host); now = start; await draw({});
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });
const readHere = () => act(async () => { await got.readHere(); });

describe('before the messages', () => {
  it('shows nothing until this device has been read, and says who is blocked', async () => {
    expect(got.show).toBe(false); let blocked = new Set<string>(); await act(async () => { blocked = await got.readHere(); });
    expect(got.show).toBe(true); expect([...blocked]).toEqual(['0xbad']);
  });
  it('waits for the settings when there is no copy of them here, and does not believe the ones that could not be read', async () => {
    delete kept['pxe_settings_0xme']; await readHere(); expect(got.show).toBe(false);
    await draw({ settings: { passkey_lock: false, last_synced_at: 0 } }); expect(got.show).toBe(false);
    await draw({ settings: { passkey_lock: false, last_synced_at: 5 } }); expect(got.show).toBe(true);
  });
  it('knows both locks', async () => {
    kept['pxe_settings_0xme'] = '{"passkey_lock":true}'; await readHere(); expect(got.show).toBe(false);
    kept['pxe_settings_0xme'] = '{"biometric_lock":true}'; await readHere(); expect(got.show).toBe(true); // the PIN pad is off in this build
    pinLock = true; await readHere(); expect(got.show).toBe(false);
  });
  it('is not the list of whoever was here before', async () => { await readHere(); await draw({ account: '0xOther' }); expect(got.show).toBe(false); });

  it('gives way to an error once, and does not come and go', async () => {
    await readHere(); await draw({ failed: true }); expect(got.show).toBe(false); await draw({ failed: false }); expect(got.show).toBe(false);
  });
  it('gives way after twelve seconds, and not in the middle of a call', async () => {
    await readHere(); await draw({ inCall: true }); await act(async () => { vi.advanceTimersByTime(20_000); }); expect(got.show).toBe(true);
    await draw({ inCall: false }); await act(async () => { vi.advanceTimersByTime(12_100); }); expect(got.show).toBe(false);
  });
});

describe('a tap', () => {
  it('on a chat waits, and opens it once when the messages come', async () => {
    await readHere(); await tap(document.querySelector('[data-chat-row]')); expect(got.tapped).toBe('0xana'); expect(opened).not.toHaveBeenCalled(); expect(said).not.toHaveBeenCalled();
    await draw({ client: {} }); expect(opened.mock.calls).toEqual([['0xana']]); expect(got.tapped).toBeNull();
  });
  it('is forgotten when the account changes', async () => {
    await readHere(); await tap(document.querySelector('[data-chat-row]')); await draw({ account: '0xOther' }); await draw({ client: {} }); expect(opened).not.toHaveBeenCalled();
  });
  it('on anything else says that it is still connecting, and with the messages open it says nothing', async () => {
    await readHere(); await tap(null); expect(said).toHaveBeenCalledTimes(1); expect(got.stillOpening()).toBe(true);
    said.mockReset(); await draw({ client: {} }); await tap(null); expect(got.stillOpening()).toBe(false); expect(said).not.toHaveBeenCalled();
  });
});
