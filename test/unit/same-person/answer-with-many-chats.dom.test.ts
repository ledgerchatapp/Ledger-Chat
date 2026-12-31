// @vitest-environment jsdom
/**
 * 30 December 2026: «Yes, it is mine» looked broken on an account with many chats. The question waited until every chat had been told,
 * the next one opened under the finger with its buttons off, each hidden message sent made the devices be read again, and «It is not
 * mine» removed nothing until the last chat had answered. Here with the real service, the real hook and the real sheet: only the
 * network is invented, and it is slow.
 */
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

const s = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() } }));
vi.mock('sonner', () => ({ toast: s.toast }));
vi.mock('@/lib/same-person/document-check', () => ({ exchangeTicket: async () => null, checkDocument: async () => false }));
import { useSamePerson } from '@/hooks/useSamePerson';
import { SamePersonLayer } from '@/components/chat/same-person/SamePersonSheets';
import { hear, SAME_PERSON_KEY } from '@/lib/same-person/service';
import { HistoryRequestSheet } from '@/components/link/HistoryRequestSheet';
import { SIGNAL } from '@/lib/same-person/core';
import { BETWEEN_MS } from '@/lib/chat/sheet-turn';

const ME = `0x${'a'.repeat(40)}`, INBOX = '1'.repeat(64), SEND_MS = 800, CHATS = 40;
const MINE = 'Is this new device yours?', NO = 'It is not mine';
const device = () => { const key = ed25519.utils.randomPrivateKey(); return { key, id: bytesToHex(ed25519.getPublicKey(key)) }; };

/** This computer, with its chats. `stuck`: a chat whose messages never finish going out. */
function computer(o: { stuck?: number } = {}) {
  const here = device(), ids = [here.id], sent: string[] = [];
  const looks = vi.fn(async () => ({ installations: ids.map((id) => ({ id, clientTimestampNs: 1n })) }));
  const client: any = {
    inboxId: INBOX, installationId: here.id,
    signWithInstallationKey: async (t: string) => ed25519.sign(utf8ToBytes(t), here.key),
    verifySignedWithPublicKey: async (t: string, sig: Uint8Array, k: Uint8Array) => { try { return ed25519.verify(sig, utf8ToBytes(t), k); } catch { return false; } },
    preferences: { inboxState: looks },
    revokeInstallations: vi.fn(async (gone: Uint8Array[]) => { for (const g of gone) ids.splice(ids.indexOf(bytesToHex(g)), 1); }),
  };
  const dms = Array.from({ length: CHATS }, (_, n) => ({
    id: `chat-${n}`, sync: async () => {}, messages: async () => [],
    send: (content: string) => (n === o.stuck ? new Promise(() => {}) : new Promise<void>((done) => setTimeout(() => {
      sent.push(`chat-${n}`);
      done();
      // The stream of messages brings back what this device sends too, as in the chat (LedgerChatV2).
      void hear(client, ME, INBOX, content);
    }, SEND_MS))),
  }));
  client.conversations = { listDms: async () => dms, getDmByInboxId: async () => null };
  return { client, ids, looks, sent };
}

let root: Root, box: HTMLElement;
function Screen({ client, owner = ME, unlock = async () => {} }: { client: any; owner?: string; unlock?: () => Promise<unknown> }) {
  const person = useSamePerson(client, owner, null, (a) => a);
  return React.createElement(React.Fragment, null, React.createElement(HistoryRequestSheet),
    React.createElement(SamePersonLayer, { person, nameOf: (a: string) => a, asking: null, onAsked: () => {}, onCompare: () => {}, unlock }));
}
const sheets = () => [...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.querySelector('h2')!.textContent);
const button = (name: string) => [...document.body.querySelectorAll('button')].find((x) => x.textContent === name) as HTMLButtonElement | undefined;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const press = async (name: string) => { const b = button(name); if (!b) throw new Error(`no «${name}» in: ${document.body.textContent}`); await act(async () => { b.click(); }); await wait(0); };
/** The application opens. The first time it only learns which devices there are. */
const openApp = async (client: any, props: Omit<Parameters<typeof Screen>[0], 'client'> = {}) => { root = createRoot(box); await act(async () => { root.render(React.createElement(Screen, { client, ...props })); }); await wait(50); };
const closeApp = async () => { await act(async () => root.unmount()); await wait(BETWEEN_MS); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_798_600_000_000);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  Object.values(s.toast).forEach((f) => f.mockReset());
  box = document.body.appendChild(document.createElement('div'));
});
afterEach(async () => { await closeApp(); box.remove(); vi.useRealTimers(); });

/** Knows its own devices, and then `n` new ones appear. */
async function withNew(n: number, o: Parameters<typeof computer>[0] = {}) {
  const pc = computer(o);
  await openApp(pc.client); await closeApp();
  const added = Array.from({ length: n }, () => device().id);
  pc.ids.push(...added);
  await openApp(pc.client);
  expect(sheets()).toEqual([MINE]);
  pc.looks.mockClear();
  return { ...pc, added };
}

describe('«Yes, it is mine», with forty chats and a slow network', () => {
  it('is done at once; the chats are told behind', async () => {
    const { sent } = await withNew(1);
    await press('Yes, it is mine');
    expect(s.toast.success).toHaveBeenCalledOnce();
    expect(sheets()).toEqual([]);
    expect(sent.length).toBeLessThan(CHATS);
    await wait(SEND_MS * CHATS);
    expect(new Set(sent).size).toBe(CHATS);
    expect(sent).toHaveLength(CHATS); // once each
  });

  it('a chat that never answers does not stop the others, nor the question', async () => {
    const { sent } = await withNew(1, { stuck: 0 });
    await press('Yes, it is mine');
    expect(s.toast.success).toHaveBeenCalledOnce();
    await wait(120_000);
    expect(new Set(sent).size).toBe(CHATS - 1);
  });

  it('the second device is asked about after a moment, with its buttons on: a double tap does not answer it', async () => {
    const { added } = await withNew(2);
    const answered = () => Object.keys(JSON.parse(localStorage.getItem(SAME_PERSON_KEY)!)[ME].mine.answered);
    const yes = button('Yes, it is mine')!;
    await act(async () => { yes.click(); yes.click(); });
    await wait(0);
    button('Yes, it is mine')?.click();
    await wait(0);
    expect(answered()).toHaveLength(1);
    await wait(BETWEEN_MS + 50);
    expect(sheets()).toEqual([MINE]);
    expect(button('Yes, it is mine')!.disabled).toBe(false);
    await press('Yes, it is mine');
    expect(answered()).toHaveLength(2);
    expect(s.toast.success).toHaveBeenCalledTimes(2);
    expect(added).toHaveLength(2);
    expect(sheets()).toEqual([]);
  });

  it('its own messages coming back do not make it read the devices once per chat', async () => {
    const { looks } = await withNew(2);
    await press('Yes, it is mine');
    await wait(SEND_MS * CHATS);
    expect(looks.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe('«It is not mine»', () => {
  it('removes the device without waiting for the chats, even if one never answers', async () => {
    const { client, ids, added } = await withNew(1, { stuck: 0 });
    await press(NO); await press('Remove it');
    expect(client.revokeInstallations).toHaveBeenCalledOnce();
    expect(ids).not.toContain(added[0]);
    expect(s.toast.success).toHaveBeenCalledOnce();
    expect(sheets()).toEqual([]);
  });

  it('that could not be removed is asked about again the next time, straight at «Remove it»', async () => {
    const { client, ids, added } = await withNew(1);
    client.revokeInstallations.mockRejectedValueOnce(new Error('user rejected'));
    await press(NO); await press('Remove it');
    expect(s.toast.error).toHaveBeenCalledOnce();
    await wait(SEND_MS * CHATS);
    await closeApp(); await openApp(client);
    expect(sheets()).toEqual([NO]);
    await press('Remove it');
    expect(ids).not.toContain(added[0]);
    await closeApp(); await openApp(client);
    expect(sheets()).toEqual([]);
  });

  it('with two devices, the one that failed stays on the screen: the other never takes its place', async () => {
    const { client, added } = await withNew(2);
    client.revokeInstallations.mockRejectedValueOnce(new Error('user rejected'));
    await press(NO); await press('Remove it');
    await wait(BETWEEN_MS * 3);
    expect(sheets()).toEqual([NO]);
    await press('Remove it');
    const asked = client.revokeInstallations.mock.calls.map(([x]: [Uint8Array[]]) => bytesToHex(x[0]));
    expect(asked[0]).toBe(asked[1]);
    expect(added).toContain(asked[0]);
  });
});

describe('a device that is not mine and asks for the earlier messages', () => {
  it('gets a no with the same answer, and is not asked about again; another device still is', async () => {
    const { added } = await withNew(1), other = device().id;
    const no = vi.fn(), later = vi.fn(), third = vi.fn();
    const ask = (inst: string, respond: (ok: boolean) => void) => act(async () => { window.dispatchEvent(new CustomEvent('hl:history-request', { detail: { inst, at: Date.now(), respond } })); });
    await ask(added[0], no);
    await press(NO); await press('Remove it');
    expect(no.mock.calls).toEqual([[false]]);
    await ask(`0x${added[0]}`, later);
    expect(later.mock.calls).toEqual([[false]]);
    await wait(BETWEEN_MS * 2);
    expect(document.querySelector('[data-testid="history-request"]')).toBeNull();
    await ask(other, third);
    await wait(BETWEEN_MS * 2);
    expect(document.querySelector('[data-testid="history-request"]')).not.toBeNull();
    expect(third).not.toHaveBeenCalled();
  });
});

describe('the application is closed before every chat has been told', () => {
  it('the rest are told when it opens again, and nobody twice', async () => {
    const { client, sent } = await withNew(1);
    await press('Yes, it is mine');
    await wait(SEND_MS * 2 + 100);
    const before = sent.length;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(CHATS);
    // Closed: what had not gone out never does, and the page starts again with what is on its disk.
    const disk = localStorage.getItem(SAME_PERSON_KEY)!;
    await closeApp(); await wait(SEND_MS * CHATS);
    localStorage.setItem(SAME_PERSON_KEY, disk); sent.length = 0;
    await openApp(client); await wait(SEND_MS * CHATS);
    expect(new Set(sent).size).toBe(CHATS - Object.keys(JSON.parse(disk)[ME].mine.sent).length);
    expect(new Set(sent).size).toBe(sent.length);
    expect(JSON.parse(localStorage.getItem(SAME_PERSON_KEY)!)[ME].mine.telling).toBeUndefined();
    // And once everybody knows, opening it sends nothing.
    sent.length = 0;
    await closeApp(); await openApp(client); await wait(SEND_MS * CHATS);
    expect(sent).toEqual([]);
  });
});

describe('the question on the screen', () => {
  it('has a way out while the device that is not mine waits for a signature', async () => {
    const { client } = await withNew(1);
    client.revokeInstallations.mockReturnValueOnce(new Promise(() => {}));
    await press(NO); await press('Remove it');
    expect(button('Removing…')!.disabled).toBe(true);
    await press('Not now');
    expect(sheets()).toEqual([]);
  });

  it('is of the account that is open: another one does not see it', async () => {
    const { client } = await withNew(1);
    client.preferences.inboxState = async () => { throw new Error('offline'); };
    client.revokeInstallations.mockRejectedValueOnce(new Error('user rejected'));
    await press(NO); await press('Remove it');
    expect(sheets()).toEqual([NO]);
    await act(async () => { root.render(React.createElement(Screen, { client, owner: `0x${'b'.repeat(40)}` })); });
    await wait(1_000);
    expect(sheets()).toEqual([]);
  });

  it('does not go away because the network failed for a moment', async () => {
    const { looks } = await withNew(1);
    looks.mockRejectedValueOnce(new Error('offline'));
    await act(async () => { window.dispatchEvent(new Event('hl:same-person')); });
    await wait(3_000);
    expect(looks).toHaveBeenCalled();
    expect(sheets()).toEqual([MINE]);
  });

  it('is asked again later if a look at the devices never ends', async () => {
    const { looks, ids } = await withNew(1);
    looks.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => { window.dispatchEvent(new Event('hl:same-person')); });
    await wait(60_000);
    ids.push(device().id);
    await act(async () => { window.dispatchEvent(new Event('hl:same-person')); });
    await wait(3_000);
    expect(document.body.textContent).toContain('2 new devices are waiting for your answer');
  });

  it('an answer given while the devices were being read is not written over', async () => {
    const { client, added } = await withNew(1);
    let end = () => {};
    const list = client.conversations.listDms;
    client.conversations.listDms = () => { client.conversations.listDms = list; return new Promise((r) => { end = () => r([]); }); };
    await act(async () => { window.dispatchEvent(new Event('hl:same-person')); });
    await press('Yes, it is mine');
    await act(async () => { end(); });
    await wait(50);
    const me = JSON.parse(localStorage.getItem(SAME_PERSON_KEY)!)[ME].mine.me;
    expect(me.pending).toEqual({});
    expect(me.known[added[0]]).toMatchObject({ how: 'me' });
  });
});

describe('a computer linked from the phone', () => {
  const link = () => localStorage.setItem('hl.link.self.v1', JSON.stringify({ deviceId: `dev_${'1'.repeat(24)}`, key: 'k', wallet: ME }));
  /** Two new devices appear, and then the application opens as `mark` leaves it. */
  const opened = async (mark: () => void) => {
    const pc = computer();
    await openApp(pc.client); await closeApp();
    pc.ids.push(device().id, device().id);
    mark();
    await openApp(pc.client); await wait(BETWEEN_MS * 2);
    return pc;
  };
  it('does not say which devices are yours: it has no passkey to ask for', async () => {
    const { sent } = await opened(link);
    expect(sheets()).toEqual([]);
    await wait(SEND_MS * CHATS);
    expect(sent).toEqual([]);
  });
  it('does when the passkey of the account is on it, and it is asked for', async () => {
    const unlock = vi.fn(async () => {});
    const pc = computer();
    await openApp(pc.client); await closeApp();
    pc.ids.push(device().id);
    link(); localStorage.setItem('hl.g8.passkey-session', ME);
    await openApp(pc.client, { unlock });
    expect(sheets()).toEqual([MINE]);
    await press('Yes, it is mine');
    expect(unlock).toHaveBeenCalledOnce();
    expect(sheets()).toEqual([]);
  });
  it('a link of another account changes nothing here', async () => {
    await opened(() => localStorage.setItem('hl.link.self.v1', JSON.stringify({ deviceId: `dev_${'1'.repeat(24)}`, key: 'k', wallet: `0x${'b'.repeat(40)}` })));
    expect(sheets()).toEqual([MINE]);
  });
  it('linked while the question was on the screen: the answer is not taken', async () => {
    const { client, sent } = await withNew(1);
    link();
    await press('Yes, it is mine');
    expect(s.toast.success).not.toHaveBeenCalled();
    expect(s.toast.error).toHaveBeenCalledOnce();
    await wait(SEND_MS * CHATS);
    expect(sent).toEqual([]);
    expect(client.revokeInstallations).not.toHaveBeenCalled();
    expect(sheets()).toEqual([]);
  });
  // app/connect: a link that ran out without signing out stayed, and the application went on as that account and as a linked computer.
  it('that signs in with a key of its own is no longer one', () => {
    const src = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    const own = [...src.matchAll(/source: "(siwe|passkey)"/g)];
    expect(own).toHaveLength(3);
    for (const m of own) expect(src.slice(m.index - 330, m.index)).toContain('clearSelfLink();');
  });
});

it('nothing of this is a message that people see', async () => {
  const { sent } = await withNew(1);
  await press('Yes, it is mine');
  await wait(SEND_MS * CHATS);
  expect(sent.length).toBeGreaterThan(0);
  expect(SIGNAL.startsWith('__SIGNAL_')).toBe(true);
});
