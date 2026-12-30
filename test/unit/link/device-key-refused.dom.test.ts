// @vitest-environment jsdom
/** «Not me» while the passkey is being asked for (30 December 2026): what opens the account does not leave this device. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ wait: Promise.resolve() as Promise<void>, sealed: [] as unknown[], root: new Uint8Array(32).fill(7) }));
vi.mock('@/lib/g8/passkeySession', async (real) => ({ ...(await real<object>()), isPasskeySession: () => true }));
vi.mock('@/lib/g8/passkeyAccount', () => ({ isPasskeySession: () => true, unlockPasskeyFor: async () => { await h.wait; return h.root; } }));
vi.mock('@/lib/aztec/wallet/passkey', () => ({ browserWebAuthn: () => ({}), passkeyRpId: () => 'localhost' }));
vi.mock('@/lib/g8/deviceKey', () => ({ pairingCode: async () => 'ABCDE-12345', fromB64u: () => new Uint8Array(32), sealRoot: async (r: Uint8Array) => { h.sealed.push([...r]); return { ct: 'x' }; } }));
import { DeviceKeyApprover } from '@/components/link/DeviceKeyApprover';

const ME = '0x' + 'a'.repeat(40);
let root: Root, host: HTMLElement, posted: Array<Record<string, unknown>> = [];
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name) as HTMLButtonElement;
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const until = async (ok: () => boolean) => { const end = Date.now() + 6_000; while (!ok()) { if (Date.now() > end) throw new Error('never: ' + document.body.textContent?.slice(0, 300)); await wait(); } };

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); posted = []; h.sealed.length = 0; h.wait = Promise.resolve(); h.root = new Uint8Array(32).fill(7);
  vi.stubGlobal('fetch', async (_: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push(JSON.parse(String(init.body))); return new Response('{"ok":true}'); }
    return new Response(JSON.stringify({ request: posted.length ? null : { id: 'q1', pub: 'AA', label: 'iPhone', at: Date.now() } }));
  });
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host);
  await act(async () => { root.render(React.createElement(DeviceKeyApprover, { wallet: ME })); });
  await until(() => !!document.querySelector('[data-testid="devkey-approve"]'));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe('a new device that asks for the key of the account', () => {
  it('gets it after the passkey', async () => {
    await act(async () => { button('Confirm with your passkey').click(); });
    await until(() => posted.length === 1);
    expect(posted[0]).toMatchObject({ id: 'q1', ct: 'x' });
  });
  it('refused with the cross while the passkey is asked for, it gets nothing, whatever the passkey says afterwards', async () => {
    let seen = () => {};
    h.wait = new Promise((r) => { seen = r; });
    await act(async () => { button('Confirm with your passkey').click(); });
    await wait();
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-testid="devkey-approve"] .ld-icon-btn')!.click(); });
    seen(); await wait(100);
    expect(posted).toEqual([{ id: 'q1', deny: true }]);
    expect(h.sealed).toEqual([]);
    expect([...h.root].every((b) => b === 0)).toBe(true); // and it is wiped from memory
    expect(document.querySelector('[data-testid="devkey-approve"]')).toBeNull();
  });
});
