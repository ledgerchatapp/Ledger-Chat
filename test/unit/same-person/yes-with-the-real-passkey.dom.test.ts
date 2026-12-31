// @vitest-environment jsdom
/**
 * 31 December 2026, a photo from an iPhone on ledgerchat.org: «Yes, it is mine», «It could not be confirmed. Try again.», and the same
 * question again at each press. The tests of the sheet gave it a Face ID that always worked. Here it is the real one, over a keychain
 * that is made up, with what can go wrong around it: our server, the connection, a passkey with no secret, another person's passkey.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const s = vi.hoisted(() => ({ devices: vi.fn(), answer: vi.fn(), toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() } }));
vi.mock('sonner', () => ({ toast: s.toast }));
vi.mock('@/lib/same-person/service', () => ({
  SAME_PERSON_EVENT: 'hl:same-person', samePersonOn: () => true, setCurrent: () => {}, askDocument: async () => {}, checkPeer: async () => null, confirmPeer: async () => null,
  lastStatus: () => null, shareWith: async () => {}, finishTelling: async () => {}, refusedHere: () => false, myDevices: s.devices, myDevicesNow: () => null, answerFor: s.answer,
}));
// The piece of the app that a deploy takes away from a page that was open.
vi.mock('@/lib/aztec/wallet/passkey', () => { throw Object.assign(new Error('Loading chunk 4521 failed.'), { name: 'ChunkLoadError' }); });
import { useSamePerson } from '@/hooks/useSamePerson';
import { SamePersonLayer } from '@/components/chat/same-person/SamePersonSheets';
import { accountFromPrf, markPasskeySession, passkeyCredentialsFor, rememberPasskeyCredential, unlockPasskeyFor } from '@/lib/g8/passkeyAccount';
import { b64u } from '@/lib/g8/deviceKey';
import { confirmOwner } from '@/lib/same-person/its-me';
import { BETWEEN_MS } from '@/lib/chat/sheet-turn';

const client = { id: 'client' };
const mine = { id: new Uint8Array(20).fill(1), secret: new Uint8Array(32).fill(7) }, theirs = { id: new Uint8Array(20).fill(2), secret: new Uint8Array(32).fill(9) };
type Key = { id: Uint8Array; secret?: Uint8Array };
const answers = (k: Key) => ({ rawId: k.id.slice().buffer, getClientExtensionResults: () => ({ prf: k.secret ? { results: { first: k.secret.slice().buffer } } : {} }) });
const fails = (name: string, message = name) => () => { throw Object.assign(new Error(message), { name }); };
let ME = '', root: Root, box: HTMLElement, face: () => unknown;
const get = vi.fn(async (_o: CredentialRequestOptions) => face());
const server = (f: () => unknown) => { const m = vi.fn(async () => f()); vi.stubGlobal('fetch', m); return m; };
const offered = (n: number) => (get.mock.calls[n][0].publicKey!.allowCredentials ?? []).map((c) => b64u(c.id as ArrayBuffer));
const known = () => rememberPasskeyCredential(ME, b64u(mine.id.slice().buffer));

function Phone() {
  const person = useSamePerson(client, ME, null, (a) => a);
  return React.createElement(SamePersonLayer, { person, nameOf: (a: string) => a, asking: null, onAsked: () => {}, onCompare: () => {}, unlock: () => confirmOwner(ME) });
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
const open = async () => { await act(async () => { root.render(React.createElement(Phone)); }); await settle(); };
const asked = () => document.body.querySelectorAll('[data-testid="same-person-mine"]').length;
const yes = async () => { await act(async () => { document.body.querySelector<HTMLButtonElement>('[data-testid="same-person-yes"]')!.click(); }); await settle(); };
const said = () => s.toast.error.mock.calls.at(-1)?.[0];

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); get.mockClear(); Object.values(s.toast).forEach((f) => f.mockReset());
  s.devices.mockReset().mockResolvedValue({ asks: [{ id: 'one', at: Date.now() }], self: null, passport: false }); s.answer.mockReset().mockResolvedValue(undefined);
  ME = (await accountFromPrf(mine.secret)).address.toLowerCase(); markPasskeySession(ME);
  face = () => answers(mine); server(() => new Response('{}', { status: 404 }));
  Object.defineProperty(navigator, 'credentials', { configurable: true, value: { create: vi.fn(), get } });
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); await new Promise((r) => setTimeout(r, BETWEEN_MS)); box.remove(); vi.unstubAllGlobals(); });
const answered = () => { expect(s.answer).toHaveBeenCalledExactlyOnceWith(client, ME, 'one', true); expect(s.toast.error).not.toHaveBeenCalled(); expect(asked()).toBe(0); };

describe('«Yes, it is mine», with the real Face ID', () => {
  it('needs only the face, with the passkey of the account known here: no server, no secret, nothing to download', async () => {
    known();
    const f = server(() => { throw new TypeError('Load failed'); });
    face = () => answers({ id: mine.id });
    await open(); await yes();
    answered();
    expect(f).not.toHaveBeenCalled();
    expect(offered(0)).toEqual([b64u(mine.id.slice().buffer)]);
    expect(get.mock.calls[0][0].publicKey).toMatchObject({ userVerification: 'required' });
    expect(get.mock.calls[0][0].publicKey!.extensions).toBeUndefined();
  });
  it.each([['answers 503', () => new Response('{}', { status: 503 })], ['answers 429', () => new Response('{}', { status: 429 })], ['is not there', () => { throw new TypeError('Load failed'); }]])(
    'with no passkey known, the one that opens the account is enough even if our server %s', async (_, f) => {
      server(f);
      await open(); await yes();
      answered();
      expect(passkeyCredentialsFor(ME)).toEqual([b64u(mine.id.slice().buffer)]);
    });
  it("another person's passkey does not answer for you, and it says so", async () => {
    face = () => answers(theirs);
    await open(); await yes();
    expect(s.answer).not.toHaveBeenCalled();
    expect(said()).toBe('That passkey belongs to a different Ledger Chat account.');
    expect(asked()).toBe(1);
    face = () => answers(mine);
    await yes();
    expect(s.answer).toHaveBeenCalledOnce();
    expect(asked()).toBe(0);
  });
  it('closed is not a yes, and the next press offers every passkey, in case that one was deleted', async () => {
    known(); face = fails('NotAllowedError');
    await open(); await yes();
    expect(s.answer).not.toHaveBeenCalled();
    expect(said()).toBe('Not confirmed.');
    face = () => answers(mine);
    await yes();
    expect(offered(1)).toEqual([]);
    expect(s.answer).toHaveBeenCalledOnce();
  });
  it('a passkey we cannot tell whose it is, with no server to ask, says that it is the connection', async () => {
    face = () => answers(theirs); server(() => new Response('{}', { status: 503 }));
    await open(); await yes();
    expect(s.answer).not.toHaveBeenCalled();
    expect(said()).toMatch(/could not be reached/);
  });
  it('an account opened with a wallet has no passkey to ask for', async () => {
    markPasskeySession(null);
    await open(); await yes();
    answered();
    expect(get).not.toHaveBeenCalled();
  });
});

describe('the passkey of the account, for all that asks for it (unlockPasskeyFor)', () => {
  const api = { create: vi.fn(), get } as never;
  it('is not forgotten because our server does not answer', async () => {
    known(); face = () => answers(theirs); server(() => new Response('{}', { status: 503 }));
    await expect(unlockPasskeyFor(api, 'ledgerchat.org', ME)).rejects.toThrow('DEVICE_RECORD_UNAVAILABLE');
    expect(passkeyCredentialsFor(ME)).toHaveLength(1);
  });
  it('is forgotten when it does not answer', async () => {
    known(); face = fails('NotAllowedError');
    await expect(unlockPasskeyFor(api, 'ledgerchat.org', ME)).rejects.toThrow();
    expect(passkeyCredentialsFor(ME)).toEqual([]);
  });
  it('gives the same root as before', async () => {
    expect(await unlockPasskeyFor(api, 'ledgerchat.org', ME)).toEqual(mine.secret);
  });
});
