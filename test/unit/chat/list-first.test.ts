/** The list of chats is painted while the messages open, to be read and not to be used (lib/chat/list-first.ts, 31 Dec 2026). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { chatUnder, mayShowTheListFirst } from '@/lib/chat/list-first';

const ready = { listOf: '0xAbc', account: '0xabc', chats: 3, onboarded: true, lockedHere: false, lockedThere: null, gaveWay: false, failed: false, signing: false, busy: false, inCall: false };
const may = (now: Partial<typeof ready> | Record<string, unknown>) => mayShowTheListFirst({ ...ready, ...now } as typeof ready);

describe('the list before the messages', () => {
  it('is painted for somebody whose chats are on this device, also while the settings of the account are on their way', () => expect(may({})).toBe(true));

  it.each([
    ['the list that has been read is of another account', { listOf: '0xdef' }],
    ['no list has been read', { listOf: null }],
    ['nobody is signed in', { account: null }],
    ['this device remembers no chat', { chats: 0 }],
    ['the account is new', { onboarded: false }],
    ['the lock of the app is on', { lockedHere: true }],
    ['nobody knows yet whether it is on', { lockedHere: null }],
    ['it was turned on from another device', { lockedThere: true }],
    ['the messages did not open, and there is an error with its buttons', { failed: true }],
    ['a signature is asked for', { signing: true }],
    ['a chat is open already, with no messages in it, or the settings are', { busy: true }],
    ['it has given way once, or takes too long: it does not come and go', { gaveWay: true }],
  ])('waits when %s', (_why, now) => expect(may(now)).toBe(false));

  it('believes the account and not the copy when the lock was turned off from another device', () => expect(may({ lockedHere: true, lockedThere: false })).toBe(true));
  it('does not take away the screen of a call that somebody answered', () => expect(may({ inCall: true, failed: true })).toBe(true));
});

describe('a tap before the messages are open', () => {
  const row = { closest: (q: string) => (q === '[data-chat-row]' ? { getAttribute: (n: string) => (n === 'data-peer' ? '0xb' : null) } : null) }, bar = { closest: () => null };
  const screen = (on: unknown) => { const asked: boolean[] = []; const el = { inert: true, ownerDocument: { elementFromPoint: () => { asked.push(el.inert); return on; } } }; return { el: el as unknown as HTMLElement, asked }; };
  it('is for the chat that is seen there, and not for one behind the bar of the phone', () => {
    const list = screen(row); expect(chatUnder(list.el, 50, 200)).toBe('0xb'); expect(chatUnder(screen(bar).el, 50, 800)).toBeNull(); expect(chatUnder(screen(null).el, 5, 5)).toBeNull();
    expect(list.asked).toEqual([false]); expect(list.el.inert).toBe(true); // it answers while it is asked, and not after
  });
  it('leaves it still also when the question fails', () => {
    const el = { inert: true, ownerDocument: { elementFromPoint: () => { throw new Error('x'); } } } as unknown as HTMLElement;
    expect(() => chatUnder(el, 1, 1)).toThrow(); expect(el.inert).toBe(true); expect(chatUnder(null, 1, 1)).toBeNull();
  });
});

describe('in the chat', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8'), at = (x: string) => { const i = chat.indexOf(x); expect(i, x).toBeGreaterThan(0); return i; };

  it('nothing in it answers until there are messages: a photo chosen a second too soon was lost, and a large one said that it was sent', () => {
    expect(chat).toMatch(/<div inert=\{!client\} className=\{`lg-canvas relative flex flex-row /);
    expect(chat).toContain('if (!client && !listFirst.show) {');
  });
  it('has nobody who is blocked: they are read before it is painted', () => {
    const from = at('const loadConversations = useCallback'), first = chat.slice(from, chat.indexOf('setConversations(quick)', from));
    expect(first).toContain('await readHere()'); expect(first).toContain('!blockedHere.has(');
  });
  it('knows what is archived and pinned: it is read at once from the same device, before the chats are asked for', () => {
    for (const x of ["setArchivedPeers(new Set(store.peersWhere('archived')));", 'useEffect(() => { refreshPinMute(); }, [refreshPinMute]);']) expect(at(x)).toBeLessThan(at('      initClient();\n'));
  });
  it('a chat with its PIN asks for it, also when it was tapped too soon', () => {
    const open = at('open: (peer) => { if (askPinFirstRef.current(peer)) return;'); expect(chat.slice(open, open + 160)).toContain('setActivePeer(peer)');
  });
  it('what can be pressed outside the list says that it is still connecting: «Join» of a meeting, and a quick reply, which declined the call', () => {
    const call = at('const startCall = async'); expect(chat.slice(call, call + 700)).toContain('stillOpening()');
    const reply = at('onQuickReply={(text) => {'), body = chat.slice(reply, reply + 400);
    expect(body.indexOf('stillOpening()')).toBeGreaterThan(0); expect(body.indexOf('stillOpening()')).toBeLessThan(body.indexOf('declineCall()'));
  });
  it('a large file says that it was sent only when it was', () => {
    const file = at('const sendPickedFile = async'), body = chat.slice(file, file + 2400);
    expect(body).toMatch(/const sent = await executeSend\([\s\S]*toast\[sent \? 'success' : 'error'\]\(sent \? tr\("File sent"\) : tr\("Could not attach the file"\)/);
  });
});
