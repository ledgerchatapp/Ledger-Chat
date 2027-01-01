// @vitest-environment jsdom
/** 31 December 2026: windows that did not close, waits that said nothing and loose words, met by people using the app. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wagmi', () => ({
  useAccount: () => ({ address: `0x${'11'.repeat(20)}`, isConnected: true }), useChainId: () => 1, useSwitchChain: () => ({ switchChainAsync: vi.fn(), isPending: false }), usePublicClient: () => null,
  useSendTransaction: () => ({ sendTransactionAsync: vi.fn() }), useWriteContract: () => ({ writeContractAsync: vi.fn() }), useBalance: () => ({ data: { value: 10n ** 18n }, refetch: vi.fn() }), useReadContract: () => ({ data: 1n, refetch: vi.fn() }),
}));
import { chatsUnknown } from '@/components/chat/list/ChatListChrome';
import { NativeCryptoSendModal } from '@/components/chat/NativeCryptoSendModal';
import { RecordCard } from '@/components/chat/RecordCard';
import { CommunityManage } from '@/components/communities/CommunityManage';
import { openBlocked } from '@/components/zk/ZkWalletPanel';
import { describeCountdown, describeMeetingTime, type MeetingInvite } from '@/lib/chat/meeting';
import { I18nProvider } from '@/lib/i18n/client';
import { FRAGMENT_LOCALES, readDictionary } from '@/lib/i18n/fragments';
import { setActiveLanguage } from '@/lib/i18n/runtime';
import { watchSkipLink } from '@/lib/ui/skip-link';

const read = (f: string) => readFileSync(f, 'utf8'), ME = `0x${'11'.repeat(20)}`, YOU = `0x${'22'.repeat(20)}`;
const chat = read('components/terminal/LedgerChatV2.tsx');
let root: Root, box: HTMLElement;
const show = (el: React.ReactElement) => act(async () => { root.render(el); await new Promise((r) => setTimeout(r, 5)); });
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); vi.unstubAllGlobals(); });

describe('the sheet that sends crypto', () => {
  const onClose = vi.fn();
  beforeEach(async () => { onClose.mockClear(); await show(React.createElement(NativeCryptoSendModal, { isOpen: true, recipientAddress: YOU, onSent: vi.fn(), onClose })); });
  it('closes with Escape', async () => {
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('closes with Back', async () => {
    expect(history.state).toMatchObject({ hlDepth: 1 });
    await act(async () => { history.back(); await new Promise((r) => setTimeout(r, 30)); });
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('and its X does not leave with what scrolls', () => {
    const moves = box.querySelector('.overflow-y-auto')!, x = box.querySelector<HTMLElement>('[aria-label="Close"]')!;
    expect(moves.querySelector('input')).toBeTruthy(); expect(moves.contains(x)).toBe(false);
    act(() => x.click()); expect(onClose).toHaveBeenCalledOnce();
  });
});

it('every window that covers the rest says so, and the ones that live with the chat do not', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });
  const without = files('components').flatMap((f) => [...read(f).matchAll(/role="dialog"/g)].filter((m) => !read(f).slice(m.index, m.index! + 90).includes('aria-modal="true"')).map(() => path.basename(f)));
  expect(without.sort()).toEqual(['ExpressionPicker.tsx', 'StickerPicker.tsx']);
});

describe('"Skip to main content"', () => {
  let stop: () => void;
  const press = () => { const e = new MouseEvent('click', { bubbles: true, cancelable: true }); document.getElementById('skip')!.dispatchEvent(e); return e.defaultPrevented; };
  beforeEach(() => { stop = watchSkipLink(document, (el) => !el.hasAttribute('data-hidden')); });
  afterEach(() => stop());
  const page = (inside: string) => { box.innerHTML = `<a id="skip" href="#main-content">skip</a><div id="main-content"><nav>rail</nav>${inside}</div>`; };
  it('gives the focus to the content, which could not hold it', () => {
    page('<p>text</p>'); expect(press()).toBe(true); expect(document.activeElement!.id).toBe('main-content');
    document.getElementById('skip')!.focus(); expect(document.getElementById('main-content')!.hasAttribute('tabindex')).toBe(false);
  });
  it('in the chat, past the rail: to the open conversation, or to the list', () => {
    page('<div id="list" data-skip-to=""></div><div id="talk" data-skip-to=""></div>'); press(); expect(document.activeElement!.id).toBe('talk');
    page('<div id="list" data-skip-to=""></div><div id="talk" data-skip-to="" data-hidden=""></div>'); press(); expect(document.activeElement!.id).toBe('list');
    expect(chat).toMatch(/data-hl-list-col="" data-skip-to="">/); expect(chat).toContain("data-skip-to={activePeer || activeCommunity || privateNotesOpen ? '' : undefined}");
  });
});

describe('waits', () => {
  it('"no chats" is said only when somebody has looked', () => {
    const client = {}, p = { opening: false, client: null as object | null, lookedFor: null as object | null };
    expect(chatsUnknown({ ...p, opening: true })).toBe(true); expect(chatsUnknown(p)).toBe(true); expect(chatsUnknown({ ...p, client })).toBe(true);
    expect(chatsUnknown({ ...p, client, lookedFor: {} })).toBe(true); // that was the account of before
    expect(chatsUnknown({ ...p, client, lookedFor: client })).toBe(false); expect(chatsUnknown({ ...p, client, lookedFor: client, opening: true })).toBe(true);
    expect(chat).toMatch(/conversations\.length === 0 && chatsUnknown\(/); expect(chat).toContain('if (!cancelled) setLookedFor(client);');
  });
  it('sealing a note empties the field before it goes out, and gives the text back when it does not', () => {
    const seal = chat.slice(chat.indexOf('const sealDraftAsRecord'), chat.indexOf('const handleRecordFile'));
    expect(seal.indexOf("setInputText('')")).toBeGreaterThan(0); expect(seal.indexOf("setInputText('')")).toBeLessThan(seal.indexOf('executeSend('));
    expect(seal.match(/giveBack\(\)/g)).toHaveLength(2);
    expect(chat).not.toContain('disabled={app.disabled}'); // in grey, a tap says "Write the note, then seal it."
  });
});

describe('words', () => {
  const es = readDictionary('es');
  afterEach(() => setActiveLanguage('en', {}));
  it('a call on the calendar, whole in the language of the app', () => {
    const now = new Date(2026, 11, 30, 10).getTime(), call = (ms: number) => ({ startsAt: now + ms, durationMin: 30 } as MeetingInvite);
    setActiveLanguage('es', es);
    expect(describeMeetingTime(call(0))).toMatch(/, de \S+.* a /);
    expect([25 * 60_000, 32 * 3_600_000, 4 * 86_400_000].map((ms) => describeCountdown(call(ms), now))).toEqual(['En 25 min', 'En 32 h', 'En 4 días']);
  });
  it('a sealed note has its name in the language of the app', async () => {
    await show(React.createElement(I18nProvider, { locale: 'es', messages: es } as never, React.createElement(RecordCard, { message: '', members: [ME, YOU] })));
    expect(box.textContent).toContain('Nota sellada'); expect(box.textContent).not.toContain('Sealed note');
  });
  it('why the private wallet does not open, in every language', () => {
    const ok = { configured: true, hasAddress: true, walletConnected: true, sameAccount: true };
    const why = (Object.keys(ok) as (keyof typeof ok)[]).map((k) => openBlocked({ ...ok, [k]: false })!);
    for (const l of FRAGMENT_LOCALES) { const d = readDictionary(l); for (const w of [...why, 'Use your phone']) expect(d[w], `${l}: ${w}`).toBeTruthy(); }
    expect(read('components/connect/ConnectView.tsx')).not.toMatch(/name="[A-Z]/);
  });
  it('in Spanish the private wallet has one name', () => {
    expect(Object.entries(es).filter(([, v]) => /billeteras? privada/i.test(v))).toEqual([]); expect(es['Open your private wallet']).toBe('Abrir tu cartera privada');
  });
  it('a name is not cut at the top of its sheet, nor by the buttons beside it', () => {
    expect(read('components/communities/CreateCommunitySheet.tsx')).toMatch(/lg-bar sticky top-0 [^"]*min-h-14/);
    expect(read('components/communities/CommunityReader.tsx')).toMatch(/<MoreButton label=\{tr\("More options"\)\} className="sm:!hidden"/); // on a phone two buttons beside the name, and not five
  });
  it('who may invite, for a member who gets no link', async () => {
    const community = { id: 'c1', name: 'Club', ownerAddress: YOU, members: [{ walletAddress: YOU, role: 'OWNER' }, { walletAddress: ME, role: 'MEMBER' }], channels: [] };
    const fetchImpl = (async () => new Response(JSON.stringify({ community }), { status: 200 })) as unknown as typeof fetch; vi.stubGlobal('fetch', fetchImpl);
    await show(React.createElement(CommunityManage, { communityId: 'c1', myAddress: ME, onBack: vi.fn(), onGone: vi.fn(), onOpenChannel: vi.fn(), fetchImpl } as never));
    await act(async () => { [...box.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Invite'))!.click(); });
    expect(box.textContent).toContain('Ask one of them for the link.'); expect(box.textContent).not.toContain('no invite link yet');
  });
});
