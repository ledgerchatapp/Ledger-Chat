// @vitest-environment jsdom
/**
 * Design 099 (wave 106, 27 Dec 2026): share a contact. Ficha docs/plan/fichas/099-compartir-un-contacto.md,
 * approved by the operator's delegation (docs/plan/DECISIONES_2026-12-27.md) in its narrowest form: only
 * the public username goes in the message, the card shows no verified mark, no new setting.
 *
 * What is proved here: the message carries a canonical username and nothing else, and nothing else in it
 * reaches the screen; the name on the card is the reader's own lookup, never the message's; each state
 * of the card (looking, found, yours, a chat you have, you, gone, failed, offline); one lookup per name
 * for a while and failures not kept; sharing says «Nothing was sent» on every failure and sends only the
 * username; the chat sends it as built and opens it by the @username path (054); every text is in the
 * four dictionaries; the harness and the screenshots take it; the map row ends in «Integrado».
 */
import fs from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTACT_LOOKUP_TTL_MS,
  CONTACT_OPEN_EVENT,
  CONTACT_PREFIX,
  clearContactLookups,
  contactCardPreview,
  contactCardState,
  contactInitials,
  encodeContactCard,
  lookupContactOnce,
  parseContactCard,
  type FoundContact,
} from '@/lib/chat/contact-card';
import { previewWords } from '@/lib/i18n/preview';
import { readDictionary } from '@/lib/i18n/fragments';
import { ContactCard } from '@/components/chat/ContactCard';
import { ShareContactSheet, shareContact } from '@/components/chat/ShareContactSheet';

// The real lookup talks to the server (and to the log of names); every card here gets its own.
vi.mock('@/lib/chat/useUsername', () => ({ lookupUsername: vi.fn(async () => null) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = (f: string) => fs.readFileSync(f, 'utf8');
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const ADDR = `0x${'e'.repeat(40)}`;
const found = (over: Partial<FoundContact> = {}): FoundContact => ({ address: ADDR, username: 'estudio_arce', name: 'Estudio Arce', moved: false, ...over });

beforeEach(() => clearContactLookups());
afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('099: the message', () => {
  it('is the prefix and the canonical username, and nothing else', () => {
    expect(encodeContactCard('estudio_arce')).toBe(`${CONTACT_PREFIX}{"u":"estudio_arce"}`);
    expect(encodeContactCard('  @Marina.01 ')).toBe(`${CONTACT_PREFIX}{"u":"marina.01"}`);
    for (const bad of ['', '@', 'ab', 'admin', 'support', '0xabc', '9lives', 'marina.c', 'a'.repeat(40), 'ma rina']) expect(encodeContactCard(bad), bad).toBeNull();
  });

  it('reads back only a username that could be saved, in its canonical form', () => {
    expect(parseContactCard(encodeContactCard('marina_c'))).toEqual({ u: 'marina_c' });
    for (const bad of [
      `${CONTACT_PREFIX}{"u":"Marina"}`, `${CONTACT_PREFIX}{"u":"admin"}`, `${CONTACT_PREFIX}{"u":"0x${'a'.repeat(40)}"}`,
      `${CONTACT_PREFIX}{"u":12}`, `${CONTACT_PREFIX}["marina"]`, `${CONTACT_PREFIX}null`, `${CONTACT_PREFIX}{u:marina}`,
      `${CONTACT_PREFIX}{"u":"marina","x":"${'y'.repeat(80)}"}`, '{"u":"marina"}', `__REPLY__1__::${CONTACT_PREFIX}{"u":"marina"}`,
    ]) expect(parseContactCard(bad), bad).toBeNull();
    expect(parseContactCard(42)).toBeNull();
  });

  it('a name, an address or a verified mark written into it never comes out', () => {
    const forged = `${CONTACT_PREFIX}{"u":"marina","name":"Banco","v":1}`;
    expect(parseContactCard(forged)).toEqual({ u: 'marina' });
    expect(Object.keys(parseContactCard(forged)!)).toEqual(['u']);
  });

  it('stands as «Contact: @username» in the list, translated there', () => {
    expect(contactCardPreview({ u: 'marina' })).toBe('Contact: @marina');
    expect(contactCardPreview(null)).toBe('Contact');
    const es = readDictionary('es');
    const t = ((k: string, v?: Record<string, string>) => (es[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(v?.[n] ?? ''))) as never;
    expect(previewWords('Contact: @marina', t)).toBe('Contacto: @marina');
    expect(previewWords('Contact', t)).toBe('Contacto');
  });

  it('the chat previews it, stores its preview as the last line, and sends it as built', () => {
    const src = read('components/terminal/LedgerChatV2.tsx');
    const fn = src.slice(src.indexOf('export const formatMessagePreview'), src.indexOf('export const parseMessageText'));
    expect(fn).toContain('if (cleanContent.startsWith(CONTACT_PREFIX)) return contactCardPreview(parseContactCard(cleanContent));');
    expect(src).toMatch(/const lastMessageOf = [^\n]*content\.includes\(CONTACT_PREFIX\)/);
    expect(src).toContain('const isContactMsg = parseContactCard(content) !== null;');
    expect(src).toContain('const isOpaqueMsg = isAgreementMsg || isAttachmentMsg || isMeetingMsg || isRecordMsg || isContactMsg;');
  });
});

describe('099: what the card shows', () => {
  const card = { u: 'estudio_arce' };
  it('looking while the lookup runs; offline says so instead', () => {
    expect(contactCardState(card, undefined, undefined, true)).toEqual({ kind: 'looking' });
    expect(contactCardState(card, undefined, undefined, false)).toEqual({ kind: 'offline' });
  });
  it('the name is the server answer, or the username; and who it is to you', () => {
    expect(contactCardState(card, found(), undefined, true)).toEqual({ kind: 'found', name: 'Estudio Arce', address: ADDR, relation: 'new', moved: false });
    expect(contactCardState(card, found({ name: null }), undefined, true, () => 'contact')).toMatchObject({ name: '@estudio_arce', relation: 'contact' });
    expect(contactCardState(card, found({ name: '   ', address: ADDR.toUpperCase().replace('0X', '0x') }), undefined, true, (a) => (a === ADDR ? 'self' : 'new'))).toMatchObject({ name: '@estudio_arce', relation: 'self', address: ADDR });
    expect(contactCardState(card, found({ moved: true }), undefined, true)).toMatchObject({ moved: true });
  });
  it('nobody has it: gone; a lookup that failed: error, or offline when the connection went', () => {
    expect(contactCardState(card, null, undefined, true)).toEqual({ kind: 'gone' });
    expect(contactCardState(card, undefined, new Error('x'), true)).toEqual({ kind: 'error' });
    expect(contactCardState(card, undefined, new Error('x'), false)).toEqual({ kind: 'offline' });
  });
  it('initials for the avatar', () => {
    expect(contactInitials('Estudio Arce')).toBe('EA');
    expect(contactInitials('@marina_c')).toBe('MC');
    expect(contactInitials('@ana')).toBe('AN');
    expect(contactInitials('')).toBe('·');
  });
});

describe('099: one lookup per username', () => {
  it('cards with the same name share one answer for a while, then ask again', async () => {
    const lookup = vi.fn(async () => found());
    const now = 1_000_000;
    await Promise.all([lookupContactOnce('estudio_arce', lookup, now), lookupContactOnce('@Estudio_Arce', lookup, now + 1)]);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith('estudio_arce');
    await lookupContactOnce('estudio_arce', lookup, now + CONTACT_LOOKUP_TTL_MS + 1);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
  it('nobody-has-it is kept too; a failure is not', async () => {
    const none = vi.fn(async () => null);
    await lookupContactOnce('nombre_libre', none, 0);
    await lookupContactOnce('nombre_libre', none, 10);
    expect(none).toHaveBeenCalledTimes(1);
    const failing = vi.fn(async () => { throw new Error('Search is unavailable right now.'); });
    await expect(lookupContactOnce('sin_servicio', failing, 0)).rejects.toThrow();
    await Promise.resolve();
    await expect(lookupContactOnce('sin_servicio', failing, 1)).rejects.toThrow();
    expect(failing).toHaveBeenCalledTimes(2);
  });
});

describe('099: sharing', () => {
  const deps = (over: Partial<Parameters<typeof shareContact>[1]> = {}) => ({ online: true, lookup: vi.fn(async () => found()), send: vi.fn(async () => true), ...over });

  it('sends only the username, after finding it', async () => {
    const d = deps();
    expect(await shareContact(' @Estudio_Arce ', d)).toBeNull();
    expect(d.lookup).toHaveBeenCalledWith('estudio_arce');
    expect(d.send).toHaveBeenCalledWith(`${CONTACT_PREFIX}{"u":"estudio_arce"}`);
    expect(String(vi.mocked(d.send).mock.calls[0][0])).not.toContain(ADDR);
  });

  it('every failure says nothing was sent, and sends nothing', async () => {
    const cases: Array<[string, ReturnType<typeof deps>, string]> = [
      ['', deps(), 'Write the username.'],
      ['admin', deps(), 'That is not a username. Usernames look like @marina or @marina.01.'],
      ['marina', deps({ online: false }), 'You are offline. Nothing was sent.'],
      ['marina', deps({ lookup: vi.fn(async () => null) }), 'Nobody has the username @{username}. Nothing was sent.'],
      ['marina', deps({ lookup: vi.fn(async () => { throw new Error('Too many searches. Wait a minute.'); }) }), '{why} Nothing was sent.'],
      ['marina', deps({ lookup: vi.fn(async () => { throw new Error('Search is unavailable right now.'); }) }), '{why} Nothing was sent.'],
      ['marina', deps({ send: vi.fn(async () => false) }), 'Nothing was sent.'],
      ['marina', deps({ send: vi.fn(async () => { throw new Error('x'); }) }), 'Nothing was sent.'],
    ];
    for (const [input, d, key] of cases) {
      const r = await shareContact(input, d);
      expect(r?.[0], input || '(empty)').toBe(key);
      if (key !== 'Nothing was sent.') expect(d.send).not.toHaveBeenCalled();
    }
    expect((await shareContact('marina', deps({ lookup: vi.fn(async () => null) })))?.[1]).toEqual({ username: 'marina' });
    expect((await shareContact('marina', deps({ lookup: vi.fn(async () => { throw new Error('<b>odd</b>'); }) })))?.[1]).toEqual({ why: 'Search is unavailable right now.' });
    // Offline: the server is not asked either.
    const off = deps({ online: false });
    await shareContact('marina', off);
    expect(off.lookup).not.toHaveBeenCalled();
  });
});

async function mount(el: React.ReactElement) {
  const box = document.createElement('div');
  document.body.appendChild(box);
  const root = createRoot(box);
  await act(async () => { root.render(el); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { box, unmount: () => act(async () => root.unmount()) };
}

describe('099: the card on screen', () => {
  it('new person: the server name, the username, «Send a request», which asks the chat to open @username', async () => {
    const heard: unknown[] = [];
    const on = (e: Event) => heard.push((e as CustomEvent).detail);
    window.addEventListener(CONTACT_OPEN_EVENT, on);
    const { box, unmount } = await mount(React.createElement(ContactCard, { card: { u: 'estudio_arce' }, isMe: false, lookup: async () => found() }));
    expect(box.querySelector('[data-testid="contact-card"]')?.getAttribute('data-state')).toBe('found');
    expect(box.textContent).toContain('Estudio Arce');
    expect(box.textContent).toContain('@estudio_arce');
    expect(box.textContent).not.toMatch(/verified|Verified|verificad/);
    const btn = box.querySelector('[data-testid="contact-card-open"]') as HTMLButtonElement;
    expect(btn.textContent).toBe('Send a request');
    await act(async () => { btn.click(); });
    expect(heard).toEqual([{ username: 'estudio_arce' }]);
    window.removeEventListener(CONTACT_OPEN_EVENT, on);
    await unmount();
  });

  it('yours: the note under it names who you sent it to; a chat you have says «Message»; you have no button', async () => {
    const mine = await mount(React.createElement(ContactCard, { card: { u: 'a_one' }, isMe: true, peerName: 'Sara Ruiz', lookup: async () => found(), relationOf: () => 'contact' as const }));
    expect(mine.box.textContent).toContain('Only the username is shared. Sara Ruiz will have to send a request.');
    expect(mine.box.querySelector('[data-testid="contact-card-open"]')?.textContent).toBe('Message');
    await mine.unmount();
    const me = await mount(React.createElement(ContactCard, { card: { u: 'a_two' }, isMe: false, lookup: async () => found(), relationOf: () => 'self' as const }));
    expect(me.box.querySelector('[data-testid="contact-card-open"]')).toBeNull();
    expect(me.box.textContent).toContain('This is you');
    expect(me.box.textContent).not.toContain('Only the username is shared');
    await me.unmount();
  });

  it('gone and failed say it with an icon and a word; Try again asks again', async () => {
    const gone = await mount(React.createElement(ContactCard, { card: { u: 'b_one' }, isMe: false, lookup: async () => null }));
    expect(gone.box.querySelector('.ld-status--danger')?.textContent).toContain('This username no longer exists');
    expect(gone.box.querySelector('.ld-status--danger svg')).toBeTruthy();
    await gone.unmount();
    let calls = 0;
    const failing = async () => { calls += 1; throw new Error('Search is unavailable right now.'); };
    const err = await mount(React.createElement(ContactCard, { card: { u: 'b_two' }, isMe: false, lookup: failing }));
    expect(err.box.querySelector('.ld-status--warn')?.textContent).toContain('Could not look it up right now');
    const retry = [...err.box.querySelectorAll('button')].find((b) => b.textContent?.includes('Try again'))!;
    await act(async () => { retry.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(calls).toBe(2);
    await err.unmount();
  });

  it('offline: no lookup, «No connection»; looking: a still grey block', async () => {
    const spy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    let asked = 0;
    const off = await mount(React.createElement(ContactCard, { card: { u: 'c_one' }, isMe: false, lookup: async () => { asked += 1; return found(); } }));
    expect(asked).toBe(0);
    expect(off.box.querySelector('[data-testid="contact-card"]')?.getAttribute('data-state')).toBe('offline');
    expect(off.box.textContent).toContain('No connection');
    await off.unmount();
    spy.mockRestore();
    const html = renderToStaticMarkup(React.createElement(ContactCard, { card: { u: 'c_two' }, isMe: false, lookup: () => new Promise<FoundContact | null>(() => undefined) }));
    expect(html).toContain('data-state="looking"');
    expect(html).toContain('Looking up @c_two');
    expect(html).not.toMatch(/animate-|shimmer|pulse/);
  });
});

describe('099: built from ld pieces, nothing on hover, nothing pulsing', () => {
  it('the card and the sheet', () => {
    for (const f of ['components/chat/ContactCard.tsx', 'components/chat/ShareContactSheet.tsx']) {
      const src = code(f);
      expect(src, f).toMatch(/ld-card|LdSheet/);
      expect(src, f).not.toMatch(/hover:|onMouseEnter|animate-|pulse|#25D366/i);
      expect(src, f).not.toMatch(/window\.confirm/);
    }
    // The card never reads a name or a mark from the message: only card.u.
    expect(code('components/chat/ContactCard.tsx')).not.toMatch(/card\.(name|v|verified)/);
  });

  it('the sheet: a labelled field, the note before the button, one primary action', () => {
    const html = renderToStaticMarkup(React.createElement(ShareContactSheet, { open: true, peerName: 'Sara Ruiz', onSend: async () => false, onClose: () => undefined }));
    expect(html).toContain('for="ld-share-contact-username"');
    expect(html).toContain('Only the username is shared, not their address or the name you gave them. Sara Ruiz will have to send a request.');
    expect(html.indexOf('ld-note')).toBeLessThan(html.indexOf('ld-btn--primary'));
    expect(html.match(/ld-btn--primary/g)?.length).toBe(1);
    expect(html).toContain('disabled=""');
  });

  it('the chat: «Contact» in the attach sheet, the sheet behind the back layer, the card in the bubble, and the @username path', () => {
    const src = read('components/terminal/LedgerChatV2.tsx');
    expect(src).toMatch(/\{ id: 'contact', group: 'Share', icon: <UserPlus .*label: tr\("Contact"\), sublabel: tr\("Share a username"\), onClick: \(\) => \{ setShowShareContact\(true\); setShowAppDrawer\(false\); \} \}/);
    expect(src).toContain('useBackLayer(showShareContact, () => setShowShareContact(false), compactLayout);');
    expect(src).toContain('void handleStartConversationWithPeerRef.current?.(`@${username}`);');
    expect(src).toContain('window.addEventListener(CONTACT_OPEN_EVENT, onOpen);');
    expect(src).toContain('if (ok) toast.success(tr("Contact shared"));');
    const bubble = read('components/chat/MessageBubble.tsx');
    expect(bubble).toContain('<ContactCard card={contactCard} isMe={isMe} peerName={dmPeerName} relationOf={contactRelation} />');
    expect(bubble).toContain('!(isAgreement || meeting || contactCard ||');
  });
});

describe('099: texts, harness, map', () => {
  it('every visible text goes through t() and is in the four dictionaries', () => {
    const keys = new Set<string>();
    for (const f of ['components/chat/ContactCard.tsx', 'components/chat/ShareContactSheet.tsx']) {
      for (const m of code(f).matchAll(/\bt\((['"])((?:(?!\1).)+)\1/g)) keys.add(m[2]);
      for (const m of code(f).matchAll(/return \["((?:[^"\\]|\\.)+)"/g)) keys.add(m[1]);
    }
    for (const k of ['Contact: {text}', 'Share a username', 'Contact shared', 'You are offline. Nothing was sent.', 'Too many searches. Wait a minute.', 'Search is unavailable right now.']) keys.add(k);
    expect(keys.size).toBeGreaterThan(24);
    for (const lang of ['es', 'de', 'ru', 'zh'] as const) {
      const dict = readDictionary(lang);
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
    }
  });

  it('the harness shows the card in its states and the sheet, and the screenshots take them', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(h).toMatch(/HARNESS_SHEETS = \[[^\]]*'contact-card', 'share-contact'/);
    expect(h).toContain("case 'contact-card':");
    expect(h).toContain("case 'share-contact':");
    expect(h).not.toMatch(/fetch\(/);
    const shots = read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1] ?? '';
    expect(shots).toContain("'contact-card'");
    expect(shots).toContain("'share-contact'");
  });

  it('the board no longer promises a verified mark', () => {
    const gen = read('docs/design/canvas/gen/s2.py');
    expect(gen).toContain('<p class="t3">@estudio_arce</p>');
    expect(gen).not.toContain('@estudio.arce · verificado');
  });

  it('the map row ends in «Integrado»', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 099 |'));
    expect(row).toBeTruthy();
    expect(row!.endsWith(' | Integrado |')).toBe(true);
  });
});
