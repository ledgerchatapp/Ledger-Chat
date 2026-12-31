// @vitest-environment jsdom
/**
 * The lock of one chat (31 Dec 2026, reported by the operator: «al activar el pin en un chat ya no se puede entrar»).
 *
 * It could be put on by an account with no PIN, and there was nowhere to create one. A wrong PIN read as an ended session. Now the
 * lock goes on after a PIN that works, and a chat that was closed without one opens.
 */
import fs from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PinPrompt } from '@/components/chat/pin/PinPrompt';
import { PinCreate } from '@/components/chat/pin/PinCreate';
import { ContactInfoSections } from '@/components/chat/ContactInfoPanel';
import { chatIsLocked, setChatLock } from '@/lib/chat/chat-lock';
import { createPin, pinState, removePin } from '@/lib/auth/pin-client';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const PEER = `0x${'b2'.repeat(20)}`, ME = `0x${'a1'.repeat(20)}`;
type Server = { pin: string | null; down?: boolean; session?: boolean; seen: string[] };
let server: Server, root: Root, box: HTMLElement;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

beforeEach(() => {
  localStorage.clear();
  server = { pin: null, session: true, seen: [] };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (!String(url).includes('enclave-pin')) return json({}, 404);
    server.seen.push(method);
    if (server.down) return json({ code: 'STORE_UNAVAILABLE' }, 503);
    if (!server.session) return json({ noSession: true }, 401);
    const b = init.body ? JSON.parse(String(init.body)) : {};
    if (method === 'GET') return json({ hasPin: !!server.pin });
    if (method === 'PUT') { if (server.pin) return json({}, 403); server.pin = b.newPin; return json({ success: true }); }
    if (!server.pin) return json({ needsPinSetup: true }, 404);
    return b.pin === server.pin ? json({ success: true }) : json({ attemptsRemaining: 4 }, 401);
  }));
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.unstubAllGlobals(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
const draw = async (el: React.ReactElement) => { await act(async () => root.render(el)); await settle(); };
const type = async (pin: string) => { for (const key of pin) await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key })); }); await settle(); };
const press = async (text: string) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === text); expect(b, text).toBeTruthy(); await act(async () => b!.click()); await settle(); };
const said = () => document.body.textContent ?? '';

describe('opening a locked chat', () => {
  const lock = (p: Partial<React.ComponentProps<typeof PinPrompt>> = {}) => { const on = { onUnlock: vi.fn(), onNeedsSetup: vi.fn(), onCancel: vi.fn() }; return { on, el: React.createElement(PinPrompt, { ...on, ...p }) }; };

  it('with no PIN on the account it says so at once, with no digits typed', async () => {
    const { on, el } = lock();
    await draw(el);
    expect(on.onNeedsSetup).toHaveBeenCalledTimes(1);
    expect(on.onUnlock).not.toHaveBeenCalled();
    expect(server.seen).toEqual(['GET']);
  });
  it('a wrong PIN is a wrong PIN, not an ended session, and the right one opens', async () => {
    server.pin = '246810';
    const { on, el } = lock();
    await draw(el);
    await type('111111');
    expect(said()).toContain('Incorrect PIN. 4 attempts left.');
    expect(said()).not.toContain('Sign in again');
    await type('246810');
    expect(on.onUnlock).toHaveBeenCalledTimes(1);
    expect(on.onNeedsSetup).not.toHaveBeenCalled();
  });
  it('a server that cannot look opens nothing and blames nobody', async () => {
    server.pin = '246810'; server.down = true;
    const { on, el } = lock();
    await draw(el);
    await type('246810');
    expect(said()).toContain('Your PIN could not be checked.');
    expect(on.onUnlock).not.toHaveBeenCalled();
    expect(on.onNeedsSetup).not.toHaveBeenCalled();
  });
  it('an ended session still asks to sign in again', async () => {
    server.session = false;
    await draw(lock().el);
    expect(said()).toContain('Sign in again');
  });
  it('a forgotten PIN is taken away by the passkey, and only by it', async () => {
    server.pin = '246810';
    vi.mocked(fetch).mockImplementation(async (url) => (String(url).includes('nonce') ? new Response('abcdefgh12345678') : json({ hasPin: true })));
    const recover = vi.fn(async () => 'cancelled' as 'cancelled' | 'ok');
    const { on, el } = lock({ recover });
    await draw(el);
    await press('Forgot your PIN?');
    await press('Remove my PIN');
    expect(said()).toContain('Your PIN is still there.');
    expect(on.onNeedsSetup).not.toHaveBeenCalled();
    recover.mockResolvedValue('ok');
    await press('Remove my PIN');
    expect(on.onNeedsSetup).toHaveBeenCalledTimes(1);
    expect(on.onUnlock).not.toHaveBeenCalled();
  });
  it('on a device without the passkey it says where', async () => {
    server.pin = '246810';
    await draw(lock({ recover: null }).el);
    await press('Forgot your PIN?');
    expect(said()).toContain('Open Ledger Chat on the device that has it');
    expect(document.querySelector('[data-testid="pin-remove"]')).toBeNull();
  });
});

describe('locking a chat', () => {
  const details = () => React.createElement(ContactInfoSections, { peerAddress: PEER, displayName: 'Ben', myAddress: ME, messages: [], variant: 'drawer', onBlock: () => {} } as any);
  const tapLock = async () => { const row = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Lock chat with PIN')); expect(row).toBeTruthy(); await act(async () => row!.click()); await settle(); };

  it('with no PIN it creates one first, written twice', async () => {
    await draw(details());
    await tapLock();
    expect(chatIsLocked(PEER)).toBe(false);
    await type('246810'); await type('246811');
    expect(said()).toContain('The two PINs are not the same.');
    expect(chatIsLocked(PEER)).toBe(false);
    await type('246810'); await type('246810');
    expect(server.pin).toBe('246810');
    expect(chatIsLocked(PEER)).toBe(true);
  });
  it('with a PIN it asks for it, and leaving it closes nothing', async () => {
    server.pin = '246810';
    await draw(details());
    await tapLock();
    await press('Cancel');
    expect(chatIsLocked(PEER)).toBe(false);
    await tapLock();
    await type('246810');
    expect(chatIsLocked(PEER)).toBe(true);
    await tapLock();
    expect(chatIsLocked(PEER)).toBe(false);
  });
  it('without the server it stays open and says why', async () => {
    server.down = true;
    await draw(details());
    await tapLock();
    expect(chatIsLocked(PEER)).toBe(false);
    expect(said()).toContain('the chat is not locked');
  });
  it('a PIN that was not saved locks nothing', async () => {
    const created = vi.fn();
    await draw(React.createElement(PinCreate, { title: 'Choose your PIN', subtitle: '', onCreated: created, onExists: () => {}, onCancel: () => {} }));
    server.down = true;
    await type('246810'); await type('246810');
    expect(created).not.toHaveBeenCalled();
    expect(said()).toContain('Your PIN was not saved');
  });
});

describe('the pieces', () => {
  it('silence is never «there is no PIN»', async () => {
    server.down = true;
    expect(await pinState()).toBe('unknown');
    expect(await createPin('123456')).toBe('failed');
  });
  it('a cancelled passkey removes nothing', async () => {
    const no = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    expect(await removePin(ME, { nonce: 'abcdefgh12345678', issuedAt: new Date().toISOString() }, async () => { throw no; })).toBe('cancelled');
    expect(server.seen).toEqual([]);
  });
  it('the mark is of the chat, however its address is written', () => {
    setChatLock(null, PEER.toUpperCase().replace('0X', '0x'), true);
    expect(chatIsLocked(PEER)).toBe(true);
    setChatLock(null, PEER, false);
    expect(chatIsLocked(PEER)).toBe(false);
  });
  it('every way to a chat asks first, and a lock without a PIN is taken off', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).not.toContain("'ledger_locked_'");
    const lock = chat.slice(chat.indexOf('{lockedChatPeer && '), chat.indexOf('{/* FULL SCREEN MODALS */}'));
    expect(lock).toMatch(/onNeedsSetup=\{\(\) => \{\s*setChatLock\(address, lockedChatPeer, false\);/);
    // A tap that goes to a chat and does not ask. The calls are apart: they are answered without the PIN.
    const taps = chat.split('\n').filter((l) => /(?:onOpenChat|onOpenContact|onOpen|onReply|onScheduleCall|peerForIsland \?)[^\n]*setActivePeer\((?!null)/.test(l));
    expect(taps.length).toBeGreaterThanOrEqual(6);
    expect(taps.filter((l) => !/askPinFirst(?:Ref\.current)?\(/.test(l))).toEqual([]);
    // A call of a locked chat is seen and answered, and the chat that it opened behind closes with it.
    expect(chat).toContain("{lockedChatPeer && (callState === 'idle' || isCallMinimized) && (");
    expect(chat.match(/noteOpenedByCall\((?:caller|targetPeerOverride)\);/g)).toHaveLength(3);
    expect(chat).toMatch(/const openAlerted = \(peer: string\) => \{[^}]*?if \(askPinFirst\(peer\)\) return;/);
  });
});
