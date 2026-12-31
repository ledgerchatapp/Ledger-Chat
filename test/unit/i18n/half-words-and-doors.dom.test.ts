// @vitest-environment jsdom
/**
 * 30 December 2026: agents used the app in five languages. They read English in the middle of a translated sentence, and they were told
 * to do things with no way to do them. The real components, with the real dictionaries.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDictionary } from '@/lib/i18n/fragments';
import { translateWith } from '@/lib/i18n/runtime';

const lang = vi.hoisted(() => ({ d: {} as Record<string, string>, l: 'en' }));
vi.mock('@/lib/i18n/client', () => {
  const t = (k: unknown, v?: Record<string, unknown>) => translateWith(lang.d, k, v);
  return { t, useT: () => t, useLocale: () => lang.l };
});
vi.mock('@/lib/chat/useUsername', async (real) => ({ ...(await real<object>()), useUsername: () => ({ username: null, loaded: true }) }));

import { PaymentsAvailability } from '@/components/beta/PaymentsAvailability';
import { PrivateNotesRow } from '@/components/chat/PrivateNotesView';
import { ChatListFilterEmpty } from '@/components/chat/list/ChatListChrome';
import { barNames, ChatListMobileBar } from '@/components/chat/list/ChatListHeader';
import { NewChatSheet } from '@/components/chat/list/NewChatSheet';
import { LedgerUpdatesTab } from '@/components/chat/LedgerUpdatesTab';
import { MyNewDeviceSheet } from '@/components/chat/same-person/SamePersonSheets';
import { HistoryBackupSheet } from '@/components/chat/settings/HistoryBackupSheet';
import { ProfileHeaderCard } from '@/components/chat/profile/ProfileShare';
import { PaymentRequestCard } from '@/components/chat/PaymentRequestCard';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { buildPaymentRequest } from '@/lib/payments/payment-message';
import { betaSummary, type GateStatus } from '@/lib/beta/gate';
import { NEW_DEVICE_CARRY } from '@/lib/link/new-device-carry';
import { PRIVATE_NOTES_NAME } from '@/lib/chat/private-notes';
import { PRIVATE_ASSET } from '@/lib/payments/private-asset';
import { previewWords } from '@/lib/i18n/preview';

const LANGS = ['es', 'de', 'ru', 'zh'] as const;
const speak = (l: (typeof LANGS)[number] | 'en') => { lang.l = l; lang.d = l === 'en' ? {} : readDictionary(l); };
const ME = `0x${'a'.repeat(40)}`, no = () => {};
let root: Root, box: HTMLElement;
const show = async <P,>(c: React.FC<P>, p: P) => { await act(async () => { root.render(React.createElement(c as React.FC<object>, p as object)); }); return document.body.textContent ?? ''; };
const press = async (name: string) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === name); if (!b) throw new Error(`no «${name}» in: ${document.body.textContent}`); await act(async () => { b.click(); }); };
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ stories: [] }), { status: 200 })));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: no, removeEventListener: no }));
  speak('en'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.unstubAllGlobals(); });

describe('whole sentences in one language', () => {
  it.each(LANGS)('%s: the state of the private payments, and the token inside a sentence', async (l) => {
    speak(l);
    expect(await show(PaymentsAvailability, {})).not.toMatch(/Not open|dollar token/);
    for (const phrase of ['cUSDC, a dollar token issued by human.tech', PRIVATE_ASSET.phrase]) expect(lang.d[phrase], phrase).toMatch(/^cUSDC.*human\.tech/);
    const left = betaSummary({ open: true, reasons: [], remaining: 5, capacity: 100 } as unknown as GateStatus, { applies: true });
    expect(translateWith(lang.d, left.sub, left.vars)).toMatch(/^(?!.*places left).*5.*100/);
  });
  it('no screen puts the English phrase in a translated sentence', () => {
    for (const f of ['beta/PaymentsAvailability', 'chat/LedgerSettingsFull', 'zk/AlphaNetworkBanner']) expect(readFileSync(`components/${f}.tsx`, 'utf8'), f).not.toMatch(/(?:phrase|asset): PRIVATE_ASSET|\$\{PRIVATE_ASSET\.phrase\}`? \}/);
  });
  it.each(LANGS)('%s: the notes to yourself have one name in the list and in what a new device gets, and it is not the one of the wallet', async (l) => {
    speak(l);
    const name = lang.d[PRIVATE_NOTES_NAME]!;
    const row = await show(PrivateNotesRow, { active: false, onOpen: no });
    expect(row).toContain(name); expect(row).not.toContain('Private Notes');
    expect(document.querySelector('[data-private-notes-row]')!.getAttribute('aria-label')!.toLowerCase()).toContain(name.toLowerCase());
    expect(NEW_DEVICE_CARRY.find((r) => r.id === 'notes')!.title).toBe(PRIVATE_NOTES_NAME);
    if (l !== 'es') expect(name).not.toBe(lang.d['Private notes']);
  });
  it('a group without a name, the wallet of the test network, and the tab of the communities', () => {
    speak('es');
    expect(previewWords('Group Chat', ((k: string) => lang.d[k] ?? k) as never)).toBe('Chat de grupo');
    expect(lang.d['Private wallet (testnet)']).toBe('Cartera privada (red de pruebas)');
    expect(lang.d['Find one']).toBe('Buscar una');
  });
});

describe('what a screen asks for has a way to do it', () => {
  it('no groups: to a new community, or to the ones there are; and New chat says what a community is for', async () => {
    const go = vi.fn();
    await show(ChatListFilterEmpty, { filter: 'groups', onCommunities: go });
    await press('New community'); await press('See communities');
    expect(go.mock.calls).toEqual([[true], [false]]);
    await show(NewChatSheet, { contacts: [], onOpenContact: no, onStart: no, onSearchNetwork: no, onNewCommunity: no, onScan: no, onClose: no });
    expect(document.querySelector('[data-testid="new-chat-new-community"]')!.textContent).toContain('To talk with several people');
  });
  it('a status with nobody to see it says so before it is posted, and Status says how to save somebody', async () => {
    const tab = { myAddress: ME, myName: '', onOpenChat: no, startComposer: true };
    const how = 'Open a chat and choose Save contact from its menu.', nobody = 'Nobody sees this status until you save someone and they save you.';
    const alone = await show(LedgerUpdatesTab, { ...tab, contacts: [] });
    expect(alone).toContain(nobody);
    expect(alone.split(how)).toHaveLength(3);
    const known = await show(LedgerUpdatesTab, { ...tab, contacts: [{ peerAddress: `0x${'b'.repeat(40)}` }] });
    expect(known).not.toContain(nobody);
    expect(known).toContain(how);
  });
  it('«It is not mine» says where to see who can use the passkey', async () => {
    await show(MyNewDeviceSheet, { at: 1, busy: false, onYes: no, onNo: no, onClose: no });
    await press('It is not mine');
    expect(document.body.textContent).toMatch(/iCloud Keychain or Google Password Manager.*check the list of devices of that account/);
  });
  it('your @username is your name in the list; without one, the list and Settings ask for it with the same words', async () => {
    const me = { name: '', address: '0x12…34', username: null, known: true }, tr = ((k: string) => k) as never;
    expect(barNames({ ...me, username: 'ana' }, tr)).toEqual({ name: '@ana', subtitle: '0x12…34' });
    expect(barNames({ ...me, name: 'Ana', username: 'ana' }, tr).name).toBe('Ana');
    expect(barNames({ ...me, known: false }, tr).subtitle).toBe(' ');
    const bar = await show(ChatListMobileBar, { avatar: null, verified: false, pendingRequestCount: 0, moreOpen: false, menu: null, onProfile: no, onRequests: no, onToggleMore: no, ...barNames(me, tr) });
    expect(bar).toContain('Choose a username');
    expect(await show(ProfileHeaderCard, { address: ME, name: 'x', onOpenProfile: no, onOpenShare: no })).toContain('Choose a username');
  });
  it('the backup is in the list of Settings, and says what to do on the new phone', async () => {
    const settings = readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
    expect(settings).toMatch(/id: 'backup', label: 'Chat history backup', .*modal: 'history_backup' \}/);
    expect(settings).toContain('item.modal ? setModal(item.modal) : setActiveTab(item.id)');
    for (const l of LANGS) expect(readDictionary(l)['Keep your messages, or bring them to a new phone'], l).toBeTruthy();
    expect(await show(HistoryBackupSheet, { onClose: no })).toMatch(/On a new phone, first sign in to this same account/);
  });
});

describe('a payment request you sent', () => {
  it('says its state, not an order, and who was asked', async () => {
    speak('ru');
    const raw = buildPaymentRequest({ network: AZTEC_WALLET_CONFIG.network, token: { symbol: 'cUSDC', address: `0x${'3'.repeat(64)}` }, amount: 1_200_000n, validForMs: 86_400_000 });
    const card = await show(PaymentRequestCard as unknown as React.FC<object>, { raw, isMe: true, sentAtMs: Date.now(), peerName: 'Alice' });
    expect(card).toContain('Не оплачено'); expect(card).not.toContain('Открыть');
    expect(card).toContain('Кто платитAlice');
    expect(await show(PaymentRequestCard as unknown as React.FC<object>, { raw, isMe: false, sentAtMs: Date.now(), peerName: 'Alice' })).not.toContain('Alice');
  });
});
