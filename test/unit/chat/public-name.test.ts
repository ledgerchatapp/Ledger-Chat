/**
 * The one rule for a person's name (29 Dec 2026, lib/chat/public-name.ts), and what a device keeps of it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { cleanProfileName, isPlaceholderName, ownNameToAdopt, ownNameToPublish, PROFILE_NAME_MAX, profileNameOrNull, publicName } from '@/lib/chat/public-name';
import { profileNameOrNull as fromChatList } from '@/lib/chat/chat-list';

vi.mock('@/lib/sync/syncBridge', () => ({ syncLocal: vi.fn() }));

const ME = '0x' + '1'.repeat(40), ANA = '0x' + 'a'.repeat(40);

describe('who names whom', () => {
  it('document, then the name of Settings, then the @username, then the old handle', () => {
    const all = { verified: 'Ana G.', displayName: 'Ana Ruiz', username: 'ana', chatName: 'anita' };
    expect(publicName(all)).toBe('Ana G.');
    expect(publicName({ ...all, verified: null })).toBe('Ana Ruiz');
    expect(publicName({ ...all, verified: null, displayName: '' })).toBe('@ana');
    expect(publicName({ chatName: 'anita' })).toBe('anita');
    expect(publicName({ chatName: 'Ledger User', displayName: null })).toBeNull();
    expect(publicName({ chatName: 'Ledger User', displayName: 'Ana' })).toBe('Ana');
  });
  it('the default, a wallet, whole or shortened, and invisible text are nobody', () => {
    for (const t of ['', '  ', null, undefined, 7, 'Ledger User', 'ledger user ', ANA, '0x1234…abcd', '0x1234...abcd', 'Chat 0xaaaa', '\u200b\u2060', '\u3164', '\u200d', '\u2800 ']) expect(isPlaceholderName(t), JSON.stringify(t)).toBe(true);
    for (const t of ['0xMaki', 'Juan…', 'Ledger', 'O', '王', 'محمد', '👩‍👩‍👧']) expect(isPlaceholderName(t), t).toBe(false);
  });
  it('what is saved is what is shown: cleaning twice changes nothing', () => {
    for (const t of ['  Ana\u202e \n Ruiz\u0007 ', 'x'.repeat(90), '👩‍👩‍👧'.repeat(60), 'e\u0301lodie', 'a'.repeat(39) + '👍🏽', 'Ana \ud83d']) {
      const saved = cleanProfileName(t);
      expect(cleanProfileName(saved)).toBe(saved);
      expect(profileNameOrNull(saved)).toBe(saved);
      expect(saved).not.toMatch(/[\u0000-\u001f\u202a-\u202e]/);
      expect(Array.from(saved).every((c) => !(c.length === 1 && c >= '\ud800' && c <= '\udfff'))).toBe(true);
    }
    expect(cleanProfileName('  Ana\u202e \n Ruiz\u0007 ')).toBe('Ana Ruiz');
    expect(cleanProfileName('x'.repeat(90))).toHaveLength(PROFILE_NAME_MAX);
    expect(cleanProfileName('👍🏽'.repeat(50)).endsWith('👍🏽')).toBe(true);
    expect(cleanProfileName('Ana \ud83d')).toBe('Ana');
  });
  it('the chat list uses the same function, and no regular expression that an iPhone with iOS 16.3 cannot read', () => {
    expect(fromChatList).toBe(profileNameOrNull);
    expect(fs.readFileSync('lib/chat/public-name.ts', 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
});

describe('your own name on a device', () => {
  it('is taken from your profile only when there is none here', () => {
    expect(ownNameToAdopt('Ana', { displayName: 'Otra' })).toBeUndefined();
    expect(ownNameToAdopt('', { displayName: 'Ana' })).toBe('Ana');
    expect(ownNameToAdopt('', { displayName: null, chatName: 'anita' })).toBe('anita');
  });
  it('"Ledger User" is never yours, and one kept by an older version is cleaned', () => {
    expect(ownNameToAdopt('', { displayName: null, chatName: 'Ledger User' })).toBeUndefined();
    expect(ownNameToAdopt('Ledger User', { displayName: null, chatName: 'Ledger User' })).toBe('');
    expect(ownNameToAdopt('0x1234…abcd', { displayName: 'Ana' })).toBe('Ana');
  });
  it('one you removed does not come back as the old handle', () => {
    expect(ownNameToAdopt('', { displayName: '', chatName: 'anita' })).toBeUndefined();
  });
  it('one the server never got is sent, and nothing is sent over a name or a removal', () => {
    expect(ownNameToPublish('Ana', { displayName: null })).toBe('Ana');
    expect(ownNameToPublish('Ana', { displayName: 'Ledger User' })).toBe('Ana');
    expect(ownNameToPublish('Ana', { displayName: 'Bea' })).toBeNull();
    expect(ownNameToPublish('Ana', { displayName: '' })).toBeNull();
    expect(ownNameToPublish('Ledger User', { displayName: null })).toBeNull();
    expect(ownNameToPublish('Ana', null)).toBeNull();
  });
});

describe('the name of a contact', () => {
  const g = globalThis as any;
  const before = { window: g.window, localStorage: g.localStorage };
  let m: Map<string, string>;
  beforeEach(() => {
    m = new Map();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
    g.localStorage = s; g.window = { localStorage: s, dispatchEvent: () => true };
    vi.resetModules();
  });
  afterEach(() => { Object.assign(g, before); });
  const book = () => import('@/lib/wallet/localAddressBook');

  it('one you wrote never moves: not when they change theirs, not when you search or accept them again', async () => {
    const b = await book();
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Mamá', auto: false });
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Ana Ruiz', auto: true });
    expect(b.followProfileName(ME, ANA, 'Ana R.', ['Mamá'])).toBe(false);
    expect(b.resolveContactName(ME, ANA)).toBe('Mamá');
  });
  it('one that came from their profile follows them', async () => {
    const b = await book();
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Ana', auto: true });
    expect(b.followProfileName(ME, ANA, 'Ana Ruiz')).toBe(true);
    expect(b.resolveContactName(ME, ANA)).toBe('Ana Ruiz');
    expect(b.followProfileName(ME, ANA, 'Ledger User')).toBe(false);
    expect(b.resolveContactName(ME, ANA)).toBe('Ana Ruiz');
  });
  it('one saved before today follows only if it is the name their profile had', async () => {
    m.set(`ledger_contacts_${ME}`, JSON.stringify([{ id: '1', peerAddress: ANA, name: 'Ana', createdAt: 1 }]));
    const b = await book();
    expect(b.followProfileName(ME, ANA, 'Ana Ruiz', ['Otra', null])).toBe(false);
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Ana Ruiz', auto: true });
    expect(b.resolveContactName(ME, ANA)).toBe('Ana');
    expect(b.followProfileName(ME, ANA, 'Ana Ruiz', ['Ana'])).toBe(true);
    expect(b.resolveContactName(ME, ANA)).toBe('Ana Ruiz');
  });
  it('"Ledger User" and "Chat 0x1234" kept by older versions read as no name, and are filled in', async () => {
    const BEA = '0x' + 'b'.repeat(40);
    m.set(`ledger_contacts_${ME}`, JSON.stringify([{ id: '1', peerAddress: ANA, name: 'Ledger User', createdAt: 1 }, { id: '2', peerAddress: BEA, name: 'Chat 0xbbbb', createdAt: 1 }]));
    const b = await book();
    expect(b.resolveContactName(ME, ANA)).toBeNull();
    expect(b.getLocalContacts(ME).map((c) => c.name)).toEqual(['', '']);
    expect(b.followProfileName(ME, ANA, 'Ana')).toBe(true);
    expect(b.resolveContactName(ME, ANA)).toBe('Ana');
    expect(b.resolveContactName(ME, BEA)).toBeNull();
  });
  it('a contact keeps its photo when only the name is saved', async () => {
    const b = await book();
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Ana', avatar: '/a.png', auto: true });
    b.saveLocalContact(ME, { peerAddress: ANA, name: 'Anita', auto: false });
    expect(b.getLocalContacts(ME)[0]).toMatchObject({ name: 'Anita', avatar: '/a.png', auto: false });
  });
});

describe('every screen and every route asks the same rule', () => {
  const read = (p: string) => fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  it('no route puts together a name on its own, and no code writes "Ledger User"', () => {
    for (const f of ['app/api/chat/contacts/request/route.ts', 'app/api/chat/contacts/request/[action]/route.ts', 'app/api/user/profiles/route.ts', 'app/api/chat/users/search/route.ts', 'app/api/chat/username/lookup/route.ts', 'lib/communities/member-names.ts', 'components/chat/ContactInfoPanel.tsx']) {
      expect(read(f), f).not.toMatch(/chatName\s*(\|\||\?\?)|displayName\s*(\|\||\?\?)\s*\w+\.chatName|'Ledger User'/);
      expect(read(f), f).toMatch(/publicNames?\(|usernamesOf\(|notifyAccepted\(/);
    }
  });
  it('the chat names people with one function, also in notices that outlive a render', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain('const getDisplayName = (peer: string) => getDisplayNameRef.current(peer);');
    expect(chat).toContain('const displayLabel = getDisplayName(conv.peerAddress);');
    expect(chat).not.toMatch(/resolveContactName\([^)]*\)\s*\|\|\s*(shortAddr|formatAddress)/);
    expect(chat).not.toMatch(/`Chat \$\{/);
  });
});
