// @vitest-environment jsdom
/**
 * Guess me inside Ledger Chat: the card says the name of the chat and not the one of the link, it does not give the picks away, a
 * post made from a chat carries nobody else's five, and every door that the app has to it is there.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuessCard } from '@/components/guess/GuessCard';
import { GuessGame } from '@/components/guess/GuessGame';
import { GuessRow } from '@/components/guess/GuessRow';
import { GUESS_OPEN_EVENT, guessOn } from '@/lib/guess/open';
import { availableCommands } from '@/lib/chat/composerCommands';
import { linkOf, readCode, readMessage, roundsOf, today, writeCode, type Code } from '@/lib/guess/game';
import { answered, guessData, hideFromList, pickFive } from '@/lib/guess/store';
import { previewWords } from '@/lib/i18n/preview';
import { GUESS_PREVIEW } from '@/lib/guess/game';
import { pageInMessaging } from '@/lib/edition/pages';
import { isPublicPath } from '@/middleware';
import { isPublicContentPage } from '@/lib/routing/publicPages';
import { geoClosed } from '@/lib/security/geoPolicy';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = (p: string) => readFileSync(p, 'utf8');
let root: Root | null = null;
const show = (el: React.ReactElement): void => { act(() => root?.unmount()); document.body.innerHTML = ''; const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(el)); };
const text = (): string => document.body.textContent ?? '';
const button = (name: string): HTMLButtonElement => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === name); if (!b) throw new Error(`no «${name}» in: ${text()}`); return b; };
const click = (b: Element): void => act(() => { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
const pieces = (id: string): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>(`[data-testid="${id}"] button`)];

const DAY = today(), FIVE = [0, 1, 2, 3, 0], ana = { key: '0xana', name: 'Ana' };
const code = (o: Partial<Parameters<typeof writeCode>[0]>): Code => readCode(writeCode({ day: DAY, id: 70, ...o }))!;
const card = (c: Code, isMe = false, who = ana) => React.createElement(GuessCard, { code: c, isMe, who });

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); guessData(); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the card', () => {
  it('says who sent it as the chat knows them, and nothing of what they picked', () => {
    show(card(code({ picks: FIVE, name: 'Bank of Spain' })));
    expect(text()).toContain('Can you guess Ana?'); expect(text()).not.toContain('Bank');
    for (const r of roundsOf(DAY)) for (const p of r.pictures) expect(document.body.innerHTML).not.toContain(p);
    const asked = vi.fn(); window.addEventListener(GUESS_OPEN_EVENT, asked);
    click(button('Guess'));
    expect((asked.mock.calls[0][0] as CustomEvent).detail).toMatchObject({ code: { id: 70, guess: null, to: 0 }, who: ana });
    window.removeEventListener(GUESS_OPEN_EVENT, asked);
  });
  it('mine shows me my five; an answer to me says how it went and is counted once', () => {
    pickFive(DAY, FIVE);
    const id = guessData().days[DAY].id;
    show(card(code({ id, picks: FIVE }), true));
    expect(text()).toContain('Your five are out'); expect(text()).toContain(roundsOf(DAY)[0].pictures[0]);
    const answer = code({ id: 71, to: id, guess: [0, 1, 2, 0, 0], picks: [1, 1, 1, 1, 1] });
    show(card(answer)); show(card(answer));
    expect(text()).toContain('Ana guessed 4 of 5'); expect(button('Guess theirs')).toBeTruthy();
    expect(guessData().people['0xana'].me).toEqual([4, 5]);
  });
  it('in a group, an answer to somebody else says right or wrong and never what it was', () => {
    show(React.createElement('div', null, React.createElement(GuessCard, { key: 1, code: code({ picks: FIVE }), isMe: false, who: ana }), React.createElement(GuessCard, { key: 2, code: code({ id: 72, to: 70, guess: [0, 1, 2, 0, 1] }), isMe: false, who: { key: '0xluis', name: 'Luis' } })));
    expect(text()).toContain('Luis guessed 3 of 5');
    for (const r of roundsOf(DAY)) for (const p of r.pictures) expect(document.body.innerHTML).not.toContain(p);
  });
});

describe('the sheet of a chat', () => {
  it('from the card to the answer: what is sent is a link that the other card reads', async () => {
    const send = vi.fn(async () => true), onClose = vi.fn();
    show(React.createElement(GuessGame, { start: { code: code({ picks: FIVE }), who: ana }, chat: { to: 'Ana', send }, onClose }));
    for (const n of [0, 1, 2, 3, 1]) { click(pieces('guess-board')[n]); act(() => { vi.advanceTimersByTime(1100); }); }
    expect(text()).toContain('4 of 5'); expect(text()).toContain('You know how Ana thinks');
    // The post for X: without her name, and without her five.
    const post = new URL(document.querySelector<HTMLAnchorElement>('a[href^="https://x.com/"]')!.href).searchParams.get('text')!;
    expect(post).toContain('a friend'); expect(post).not.toContain('Ana'); expect(post).not.toContain('#');
    await act(async () => { button('Send your result').click(); });
    const sent = readMessage(send.mock.calls[0]?.[0 as never]);
    expect(sent).toMatchObject({ day: DAY, to: 70, guess: [0, 1, 2, 3, 1], picks: null, name: '' });
    expect(onClose).toHaveBeenCalled();
  });
  it('a message that did not go leaves the sheet open, and my own five carry no name', async () => {
    pickFive(DAY, FIVE); localStorage.setItem('ledger_guess_v1', JSON.stringify({ ...guessData(), name: 'Marta' }));
    const send = vi.fn(async () => false), onClose = vi.fn();
    show(React.createElement(GuessGame, { chat: { to: 'Ana', send }, onClose }));
    await act(async () => { button('Send to Ana').click(); });
    expect(readMessage(send.mock.calls[0]?.[0 as never])).toMatchObject({ picks: FIVE, name: '' });
    expect(onClose).not.toHaveBeenCalled(); expect(text()).toContain('Who can guess you?');
  });
});

describe('the line in the list of chats', () => {
  it('waits for the five of today, then says how many tried, and goes away when asked', () => {
    show(React.createElement(GuessRow));
    expect(text()).toContain('Your five of today are waiting'); expect(document.querySelector('[data-picked="0"] .brand-here')).toBeTruthy();
    act(() => pickFive(DAY, FIVE));
    expect(text()).toContain('See who can guess your five'); expect(document.querySelector('.brand-here')).toBeNull();
    act(() => { answered(code({ id: 71, to: guessData().days[DAY].id, guess: FIVE }), ana); });
    expect(text()).toContain('1 person tried to guess you today');
    act(() => hideFromList(true));
    expect(document.querySelector('[data-testid="guess-row"]')).toBeNull();
  });
});

describe('its doors', () => {
  it('the chat has it in the list, in the + menu, as /guess and as a card, and its preview is words', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx'), bubble = read('components/chat/MessageBubble.tsx');
    for (const s of ['<GuessRow />', '<GuessHost', "{ id: 'guess', group: 'Share'", "case 'guess': openGuess(); return;", 'if (readGuess(cleanContent)) return GUESS_PREVIEW;']) expect(chat).toContain(s);
    // The list keeps the first 30 characters of a last line, which would cut the link.
    expect(chat).toMatch(/const lastMessageOf = [^\n]*readGuess\(unwrapMessage\(content\)\.text\) !== null/);
    expect(bubble).toContain('<GuessCard code={guessCode} isMe={isMe} who={guessWho} />');
    expect(previewWords(GUESS_PREVIEW, ((k: string) => `[${k}]`) as never, linkOf(writeCode({ day: 1, id: 1, picks: FIVE })))).toBe('[Guess me]');
  });
  it('the page is open to whoever has no account, in the Android app and in every country, as /play is; the chat is not', () => {
    expect(isPublicContentPage('/guess')).toBe(true); expect(pageInMessaging('/guess')).toBe(true);
    for (const p of ['/guess', '/guess/opengraph-image', '/play']) expect(geoClosed('US', p), p).toBe(false);
    for (const p of ['/chat', '/guess/x', '/guessing', '/connect']) expect(geoClosed('US', p), p).toBe(true);
    // Without the second one, X got the sign-in page instead of a picture.
    for (const p of ['/guess', '/guess/opengraph-image']) expect(isPublicPath(p), p).toBe(true);
    expect(read('middleware.ts')).toMatch(/pathname === '\/play' \|\| pathname === '\/guess' \|\| pathname === '\/lab' \? 'bare'/);
  });
  it('the switch takes its doors away, and only "0" does', () => {
    for (const on of [undefined, '', '1', 'on', '100%']) expect(guessOn(on), String(on)).toBe(true);
    expect(guessOn(' 0 ')).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_GUESS', '0');
    show(React.createElement(GuessRow)); expect(document.querySelector('[data-testid="guess-row"]')).toBeNull();
    expect(availableCommands({ paymentsEnabled: true, isDm: true }).map((c) => c.id)).not.toContain('guess');
    show(card(code({ picks: FIVE }))); expect(button('Guess')).toBeTruthy(); // what was already sent still opens
    vi.unstubAllEnvs();
    expect(read('components/chat/LedgerSettingsFull.tsx')).toContain('{guessOn() && <Row');
    expect(read('Dockerfile')).toContain('ARG NEXT_PUBLIC_GUESS'); expect(read('.env.example')).toContain('NEXT_PUBLIC_GUESS=');
  });
  it('the service worker keeps the page when the page asks', () => {
    const sw = read('public/sw.js');
    expect(sw).toContain("GUESS = '/guess'"); expect(sw).toContain('event.data.page === GUESS ? GUESS : event.data.page === DIRECT ? DIRECT : NEARBY');
  });
});
