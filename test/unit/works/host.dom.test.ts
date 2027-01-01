// @vitest-environment jsdom
/**
 * Living chats from one end to the other: the real sheets and cards on one side, the real agent package on the other, and between them a
 * chat that only carries text. What is replaced is Anthropic, the network and the clock of the agent.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageAsks } from '@/components/chat/MessageAsks';
import { AskWorkItem, askWorkDrawer } from '@/components/works/AskWorkItem';
import { WorksHost } from '@/components/works/WorksHost';
import { ChatWorkLine } from '@/components/works/WorkLine';
import { WorksRow } from '@/components/works/WorksRow';
import { AskedCard, WorkMessageCard } from '@/components/works/WorkMessages';
import { ChatListRow, type ChatListRowProps } from '@/components/chat/list/ChatListRow';
import { __resetLinkedAgentsForTests } from '@/lib/agents/linked-agents';
import { livingMode } from '@/lib/works/flag';
import { isQuietNews, openWorks, setWorks, useWorks } from '@/lib/works/store';
import { parseWorkMessage, readAsked } from '@/lib/works/protocol';
import { boardOf, type AgentMsg } from '@/lib/works/board';
// @ts-expect-error plain ESM package without types
import { rig } from '../../../packages/ledgerchat-agent/test/works-fake.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ME = '0x' + '11'.repeat(20), MARTA = '0x' + '22'.repeat(20), AGENT = '0x' + 'aa'.repeat(20);
const MIN = 60_000;
let root: Root; let r: Awaited<ReturnType<typeof rig>>; let chat: AgentMsg[]; let online: boolean; let opened: string[]; let to: string[];
let n = 0; let news = 0;

const Messages = () => {
  useWorks();
  return React.createElement('div', { 'data-testid': 'agent-chat' }, chat.map((m) => { const w = m.mine ? null : parseWorkMessage(m.text), a = m.mine ? readAsked(m.text) : null; return w ? React.createElement(WorkMessageCard, { key: m.id, message: w, linkName: 'Casa', agent: AGENT }) : a ? React.createElement(AskedCard, { key: m.id, asked: a }) : React.createElement('p', { key: m.id }, m.text); }));
};
const App = () => React.createElement(React.Fragment, null,
  React.createElement(WorksRow),
  React.createElement('div', { id: 'row' }, React.createElement(ChatWorkLine, { peer: MARTA })),
  React.createElement(Messages),
  React.createElement(WorksHost, {
    account: ME, news: String(news), nameOf: (p: string) => (p === MARTA ? 'Marta' : p), onOpenChat: (p: string) => { opened.push(p); },
    read: async () => [...chat],
    send: async (agent: string, text: string) => { if (!online) throw new Error('offline'); to.push(agent); chat.push({ id: `m${++n}`, text, mine: true, at: r.now() }); r.hear(text); commands(); },
  }));

/** What the daemon does with "/stop K7Q2" and "/more K7Q2" (packages/ledgerchat-agent/src/daemon.js, tested there). */
const commands = () => { for (const c of r.bridge.takeCommands() as string[]) { const [, name, code] = c.match(/^\/(stop|more) (\w{4})$/) ?? []; if (name) r.works[name](code); } };
const settle = async () => { await act(async () => { for (let i = 0; i < 5; i++) await new Promise((ok) => setTimeout(ok, 0)); }); };
/** The agent looks, and what it says reaches the phone. */
const agent = async (ms = 0) => { await r.works.tick(); if (ms) await r.pass(ms); for (const text of r.take()) chat.push({ id: `a${++n}`, text, mine: false, at: r.now() }); news++; await act(async () => { root.render(React.createElement(App)); }); await settle(); };
const $ = (sel: string): HTMLElement => { const e = document.querySelector<HTMLElement>(sel); if (!e) throw new Error(`no ${sel} in: ${document.body.textContent}`); return e; };
const sheet = () => $('[data-sheet]');
const button = (name: string, within: ParentNode = document): HTMLButtonElement => { const b = [...within.querySelectorAll('button')].filter((x) => x.textContent?.trim() === name).at(-1); if (!b) throw new Error(`no «${name}» in: ${(within as HTMLElement).textContent ?? document.body.textContent}`); return b; };
const click = async (b: Element) => { await act(async () => { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }); await settle(); };
const type = async (sel: string, value: string) => { const e = $(sel) as HTMLTextAreaElement; await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!.call(e, value); e.dispatchEvent(new Event('input', { bubbles: true })); }); };
const open = async (d: Parameters<typeof openWorks>[0]) => { await act(async () => { openWorks(d); }); await settle(); };

beforeEach(async () => {
  localStorage.clear(); __resetLinkedAgentsForTests();
  // The agent's clock starts at the phone's: the night is asked for with the phone's own.
  r = await rig({ start: Date.now() }); chat = []; online = true; opened = []; to = [];
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', async (u: string) => (String(u).endsWith('/api/agents') ? new Response(JSON.stringify({ agents: [{ id: '1', agentAddress: AGENT, name: 'Casa', createdAt: '', lastUsedAt: null, revokedAt: null }, { id: '2', agentAddress: '0x' + 'bb'.repeat(20), name: 'Old', createdAt: '', lastUsedAt: null, revokedAt: 'x' }] })) : new Response('{}', { status: 404 })));
  document.body.innerHTML = '<div id="app"></div>';
  root = createRoot($('#app'));
  await act(async () => { root.render(React.createElement(App)); });
  await settle();
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('Living chats', () => {
  it('from a chat to an answer: asked, working, one decision, ready, read, and erased', async () => {
    await open({ view: 'ask', peer: MARTA });
    expect(sheet().textContent).toContain('Marta');
    expect(button('Ask for it').disabled).toBe(true);
    await type('#work-goal', 'Compare venues for 80 people');
    await type('#work-done', 'The price of each\nWhere it says so');
    expect($('[data-testid="work-leaves"]').textContent).toContain('Compare venues for 80 people');
    await click(button('Ask for it'));
    expect(document.querySelector('[data-sheet][aria-labelledby]')).toBeTruthy(); // leaving, with its animation
    expect($('#row [data-testid="work-line"]').dataset.state).toBe('sent');
    expect($('#row').textContent).toContain('Waiting for your agent');
    expect($('[data-testid="work-asked"]').textContent).toBe('You asked for a workCompare venues for 80 people');

    await agent();
    expect($('#row').textContent).toContain('Working');
    const s = r.cloud.only;
    expect(s.initial_events[0].rubric.content).toContain('- The price of each');
    r.cloud.says(s.id, 'PLAN 4: Looking for venues\nSTEP 1/4: Comparing prices');
    await agent(16 * MIN);
    expect($('#row').textContent).toBe('Working 1/4Comparing prices');
    expect($('#row [style]').style.width).toBe('25%');

    r.cloud.says(s.id, 'DECISION: Which day? | Tuesday | Thursday');
    r.cloud.finishes(s.id, { text: 'Half.', summary: '' });
    await agent(2 * MIN);
    expect($('[data-testid="works-row"]').textContent).toContain('1 needs you');
    await open({ view: 'list' });
    await click(button('Thursday', sheet()));
    expect(sheet().textContent).toContain('Sent. Waiting for your agent.');
    await agent();
    expect(s.heard.at(-1).content[0].text).toContain('Which day?\nThursday');
    s.cents = 42;
    r.cloud.finishes(s.id, { text: 'The mill, and two more.\n\nEND', summary: 'The mill is the best.' });
    await agent(2 * MIN);
    expect($('#row').textContent).toBe('ReadyThe mill is the best.');
    expect(sheet().textContent).toContain('$0.42 / $1.00');
    await click(button('Read all of it', sheet()));
    expect(opened).toEqual([AGENT]);
    await agent();
    expect($('[data-testid="work-part"]').textContent).toContain('END');
    await open({ view: 'list' });
    await click(button('Received', sheet()));
    expect(r.cloud.sessions.size).toBe(1); // not before it is confirmed
    await click(button('Yes, erase it', sheet()));
    await agent();
    expect(r.cloud.sessions.size).toBe(0);
    expect(document.querySelector('#row')!.textContent).toBe('');
    expect(new Set(to)).toEqual(new Set([AGENT]));
  });

  it('the agent and Anthropic are never told whose chat it is', async () => {
    await open({ view: 'ask', peer: MARTA });
    await type('#work-goal', 'Compare venues');
    await click(button('Ask for it'));
    await agent();
    const out = JSON.stringify(chat.filter((m) => m.mine)) + JSON.stringify(r.cloud.calls.map((c: { body: unknown; search: string }) => [c.body, c.search]));
    for (const secret of [MARTA, MARTA.slice(2, 12), 'Marta', ME]) expect(out).not.toContain(secret);
    expect(localStorage.getItem(`ledger_works_${ME}`)).toContain(MARTA); // only here
  });

  it('with the messages of a chat: shown whole before they go, only what was added, and no web', async () => {
    await open({ view: 'ask', peer: MARTA, quote: { text: 'Is the mill free on the 12th?', mine: false, before: [{ text: 'Hi', who: 1 }, { text: 'I prefer the mill', who: 0 }] } });
    await type('#work-goal', 'Draft an answer');
    const leaves = () => $('[data-testid="work-leaves"]').textContent!;
    expect(leaves()).toContain('Is the mill free'); expect(leaves()).not.toContain('I prefer the mill');
    expect(document.querySelector('[aria-label="It may look on the web"]')).toBeNull();
    await click($('[aria-label="Add the messages before it: 2"]'));
    expect(leaves()).toContain('You: I prefer the mill');
    await click(button('Ask for it'));
    await agent();
    const d = r.cloud.only.initial_events[0].description as string;
    expect(d).toMatch(/\[1\] Hi\n\[0\] I prefer the mill\n\[1\] Is the mill free/);
    expect(r.cloud.agents.get(r.cloud.only.agent).tools[0].configs.map((c: { name: string }) => c.name)).toEqual(['read', 'write']);
  });

  it('it did not go: said, kept in the sheet, and sent again as the same work', async () => {
    await open({ view: 'ask', peer: MARTA });
    await type('#work-goal', 'Compare venues');
    online = false;
    await click(button('Ask for it'));
    expect(($('#work-goal') as HTMLTextAreaElement).value).toBe('Compare venues');
    online = true;
    await click(button('Ask for it'));
    await agent();
    expect(r.cloud.sessions.size).toBe(1);
    expect(Object.keys(JSON.parse(localStorage.getItem(`ledger_works_${ME}`)!).chats)).toHaveLength(1);
  });

  it('a recovery phrase is stopped and asked about', async () => {
    await open({ view: 'ask', peer: MARTA });
    await type('#work-goal', `Keep this: ${'ab12'.repeat(16)}`);
    expect(button('Ask for it').disabled).toBe(true);
    await click(button('It is not. Send it'));
    expect(button('Ask for it').disabled).toBe(false);
  });

  it('the night: how much it can cost, nothing until the hour, and one report that is there in the morning', async () => {
    await open({ view: 'ask', peer: MARTA });
    await type('#work-goal', 'Compare venues');
    await click(button('Ask for it'));
    await agent();
    await open({ view: 'list' });
    await click(button('I am going to sleep', sheet()));
    expect($('[data-testid="works-sleep"]').textContent).toContain('$1.00 at most');
    await click(button('Good night', sheet()));
    await r.works.tick();
    const until = r.works.night.until as number;
    expect(new Date(until).getHours()).toBe(8);
    await agent();
    expect(sheet().textContent).toContain('Nothing rings until 08:00');
    await click($('[data-sheet] [aria-label="Close"]'));
    await agent();
    r.cloud.finishes(r.cloud.only.id, { summary: 'Three.' });
    const before = chat.length;
    await agent(until - r.now() - MIN);
    expect(chat.length).toBe(before);
    await agent(2 * MIN);
    expect(chat.length).toBe(before + 1);
    expect($('[data-testid="works-row"]').dataset.report).toBe('1');
    expect($('[data-testid="work-report"]').textContent).toContain('Three.');
    await open({ view: 'list' });
    expect($('[data-testid="works-row"]').dataset.report).toBe('0');
  });

  it('an old card has no buttons; the newest one has them', async () => {
    await open({ view: 'ask', peer: MARTA });
    await type('#work-goal', 'Compare venues');
    await click(button('Ask for it'));
    await agent();
    const cards = () => [...document.querySelectorAll('[data-testid="agent-chat"] [data-testid="work-card"]')];
    expect(cards()[0].querySelectorAll('button')).toHaveLength(1);
    r.cloud.finishes(r.cloud.only.id);
    await agent(2 * MIN);
    expect(cards()).toHaveLength(2);
    expect(cards()[0].querySelectorAll('button')).toHaveLength(0);
    expect(cards()[1].querySelectorAll('button').length).toBeGreaterThan(0);
  });

  it('only progress is quiet, and only from one\'s own agent', async () => {
    const working = '[Casa] Work K7Q2 working 1/3\nLooking\n\n→ /stop K7Q2';
    expect(isQuietNews(AGENT, working)).toBe(true);
    expect(isQuietNews(MARTA, working)).toBe(false);
    expect(isQuietNews(AGENT, '[Casa] Work K7Q2 asks\nWhich day?')).toBe(false);
    expect(isQuietNews(AGENT, 'hello')).toBe(false);
  });
});

describe('where it is not', () => {
  it('without a work the row of a chat is the same, byte for byte', () => {
    const row = (work?: React.ReactNode) => { const box = document.createElement('div'); const q = createRoot(box); const p = { peerAddress: '0x' + '33'.repeat(20), displayLabel: 'Ana', verified: false, isMuted: false, isPinned: false, isActive: false, online: false, timeLabel: '10:00', preview: 'Hi', isDm: true, lastMine: null, readReceipts: true, unreadCount: 0, avatar: null, onClick: () => {}, onContextMenu: () => {}, work } as ChatListRowProps; act(() => q.render(React.createElement(ChatListRow, p))); const html = box.innerHTML; act(() => q.unmount()); return html; };
    expect(row(React.createElement(ChatWorkLine, { peer: '0x' + '33'.repeat(20) }))).toBe(row());
  });
  it('off unless the build says "1" or "pilot", and declared where the others are', () => {
    expect([undefined, '', '0', 'true', 'on', 'pilot', '1'].map((v) => livingMode(v ?? ''))).toEqual(['off', 'off', 'off', 'off', 'off', 'pilot', 'on']);
    expect(livingMode()).toBe('off');
    for (const f of ['Dockerfile', '.env.example', 'scripts/env-inventory.mjs']) expect(readFileSync(f, 'utf8'), f).toContain('NEXT_PUBLIC_LIVING_CHATS');
  });
  it('the chat asks for it only in a conversation with one person, and never in the one with the agent', () => {
    const html = (on: boolean, peer: string | null) => { const box = document.createElement('div'); const q = createRoot(box); act(() => q.render(React.createElement(AskWorkItem, { on, peer, onClose: () => {}, className: '', testId: 'x' }))); const h = box.innerHTML; act(() => q.unmount()); return h; };
    const t = (s: string) => s;
    act(() => setWorks({ on: true, agents: [{ address: AGENT, name: 'Casa' }], board: boardOf(AGENT, [], 0), chats: {}, seen: '' }));
    expect(html(true, MARTA)).toContain('data-testid="x"');
    expect(askWorkDrawer(true, MARTA, t, () => {}).map((i) => i.id)).toEqual(['work']);
    for (const [on, peer] of [[false, MARTA], [true, AGENT], [true, AGENT.toUpperCase().replace('0X', '0x')], [true, 'group-abc'], [true, null]] as const) {
      expect(html(on, peer), String(peer)).toBe('');
      expect(askWorkDrawer(on, peer, t, () => {}), String(peer)).toEqual([]);
    }
  });
  it('a message that disappears, and one that carries a secret, cannot be given to a work', () => {
    const html = (content: string, burns: boolean, works = true) => { const box = document.createElement('div'); const q = createRoot(box); act(() => q.render(React.createElement(MessageAsks, { content, burns, works, agent: true, peer: MARTA, secret: (c: unknown) => String(c).includes('SECRET'), quote: (_p: string, text: string) => ({ text, mine: false, before: [] }), onAskAgent: () => {}, onClose: () => {}, className: '' }))); const h = box.innerHTML; act(() => q.unmount()); return h; };
    expect(html('Which flat?', false)).toMatch(/ask-agent.*ask-work-message/);
    expect(html('Which flat?', false, false)).not.toContain('ask-work-message');
    expect(html('Which flat?', true)).toBe('');
    expect(html('SECRET key', false)).toBe('');
  });
  it('the chat has them, with its switch', () => {
    const c = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    for (const line of ['<AskWorkItem on={livingChats}', 'askWorkDrawer(livingChats,', 'works={livingChats}', '{livingChats && address && client && <WorksMount']) expect(c).toContain(line);
  });
});
