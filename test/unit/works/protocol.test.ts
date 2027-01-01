/**
 * What the phone writes and reads about works (lib/works/protocol.ts) against the real package that is on the other side
 * (packages/ledgerchat-agent/src/works): orders go through its bridge and its reader, and what it says is read here.
 */
import { describe, expect, it } from 'vitest';
import { parseAgentMessage } from '@/lib/agents/protocol';
import { NIGHT_OFF, answerText, capText, doneText, fits, goalOf, joinOrder, moreText, newCode, nightText, parseWorkMessage, readAsked, stopText, writeOrder, type Order } from '@/lib/works/protocol';
// @ts-expect-error plain ESM package without types
import { rig } from '../../../packages/ledgerchat-agent/test/works-fake.js';
// @ts-expect-error plain ESM package without types
import { checkOrder, readOrder } from '../../../packages/ledgerchat-agent/src/works/order.js';
// @ts-expect-error plain ESM package without types
import { reportMessage, workMessage } from '../../../packages/ledgerchat-agent/src/works/message.js';

const MIN = 60_000;
const order = (o: Partial<Order> = {}): Order => ({ goal: 'Compare venues', done: ['There are three'], cap: 100, web: true, quotes: [], lang: 'es', ...o });
const join = (texts: string[]) => texts.map((t) => readOrder(t, 0)).sort((a: { i: number }, b: { i: number }) => a.i - b.i).map((o: { piece: string }) => o.piece).join('');

describe('the order', () => {
  it('is the same on the other side, whatever it has: emoji, spaces at the cuts, quotes, other alphabets', () => {
    const odd = ['a '.repeat(900), 'x'.repeat(1780) + '      y', '👩‍👩‍👧 '.repeat(200), '"\\\n\t'.repeat(300), 'Привет, 你好, שלום. '.repeat(60), ' '.repeat(50) + 'z'];
    for (const goal of odd) {
      const g = goal.trim().slice(0, 2000).trim();
      const texts = writeOrder('K7Q2', order({ goal: g, quotes: [{ text: odd[2].trim(), who: 1 }], web: false }));
      for (const t of texts) { expect(t.length).toBeLessThan(2000); expect(t.trim()).toBe(t); expect(t).not.toMatch(/[\ud800-\udbff]$/); }
      const back = checkOrder(join(texts));
      expect(back.quotes[0].text).toBe(odd[2].trim());
      expect(back.goal.replace(/\s/g, '')).toBe(g.replace(/\s/g, ''));
      expect(joinOrder(texts.map((t) => (readAsked(t) as { piece: string }).piece))).toEqual({ goal: g, cap: 100 });
    }
  });
  it('goes through the real bridge and starts one session with exactly these words', async () => {
    const r = await rig();
    const goal = 'Compara fincas 🏡 cerca de Bucarest. '.repeat(50).trim();
    for (const t of writeOrder('K7Q2', order({ goal }))) r.hear(t);
    await r.works.tick();
    expect(r.cloud.only.initial_events[0].description.startsWith(goal)).toBe(true);
    expect(r.cloud.only.budget.max_list_cost.amount).toBe('100');
  });
  it('with messages of a chat never asks for the web, and one that does not fit is refused here', () => {
    expect(checkOrder(join(writeOrder('K7Q2', order({ web: true, quotes: [{ text: 'x', who: 1 }] })))).web).toBe(false);
    expect(fits(order({ quotes: Array.from({ length: 11 }, () => ({ text: 'x'.repeat(4000), who: 1 })) }))).toBe(false);
    expect(fits(order())).toBe(true);
  });
  it('every other thing it sends is read on the other side as what it is', () => {
    const until = new Date(2027, 0, 2, 8, 0);
    const now = until.getTime() - 9 * 3600_000;
    expect(readOrder(answerText('K7Q2', ' 2 '), now)).toEqual({ kind: 'answer', code: 'K7Q2', text: '2' });
    expect(readOrder(capText('K7Q2', 200), now)).toEqual({ kind: 'cap', code: 'K7Q2', cents: 200 });
    expect(readOrder(doneText('K7Q2'), now)).toEqual({ kind: 'done', code: 'K7Q2' });
    expect(readOrder(NIGHT_OFF, now)).toEqual({ kind: 'nightOff' });
    expect(readOrder(nightText(until), now)).toEqual({ kind: 'night', until: until.getTime(), label: '2027-01-02', clock: '08:00' });
    expect([readAsked(stopText('K7Q2')), readAsked(moreText('K7Q2')), readAsked('/help'), readAsked('hello')]).toEqual([{ kind: 'stop', code: 'K7Q2' }, { kind: 'more', code: 'K7Q2' }, null, null]);
  });
  it('the chat shows what was asked, also from the first piece alone', () => {
    const goal = 'Say "hi" to\nMarta 👋 '.repeat(120).trim();
    const first = readAsked(writeOrder('K7Q2', order({ goal: goal.slice(0, 1990) }))[0]) as { piece: string };
    expect(goal.startsWith(goalOf(first.piece).slice(0, 1000))).toBe(true);
    expect(goalOf(first.piece).length).toBeGreaterThan(1000);
    expect(goalOf('{"v":1,"done":[]}')).toBe('');
    expect(joinOrder(['{"goal":', undefined])).toBeNull();
  });
  it('codes use the alphabet of the agent, all of it', () => {
    const seen = new Set(Array.from({ length: 256 }, (_, b) => newCode(() => Uint8Array.from([b, b, b, b]))[0]));
    expect([...seen].sort().join('')).toBe('23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
  });
});

describe('what the agent says', () => {
  it('a whole life of a work, as the package really writes it', async () => {
    const r = await rig();
    const said = () => r.take().map((t: string) => parseWorkMessage(t));
    r.hear(writeOrder('K7Q2', order())[0]);
    await r.works.tick();
    expect(said()).toEqual([{ kind: 'work', work: { code: 'K7Q2', state: 'working', step: null, total: null, cents: null, body: 'Received. I start now.', options: [], more: false, stop: true } }]);
    const s = r.cloud.only;
    r.cloud.says(s.id, 'PLAN 3: Looking\nDECISION: Which day? | Tuesday | Thursday');
    r.cloud.finishes(s.id, { text: 'Half. '.repeat(600), summary: '' });
    await r.pass(MIN);
    expect(said().at(-1)).toEqual({ kind: 'work', work: { code: 'K7Q2', state: 'asks', step: 0, total: 3, cents: 2, body: 'Which day?', options: ['Tuesday', 'Thursday'], more: true, stop: false } });
    r.works.more('K7Q2');
    await r.works.tick();
    expect(said()).toMatchObject([{ kind: 'part', code: 'K7Q2', part: 1, of: 3, more: false }, { part: 2 }, { part: 3, more: false }]);
    r.hear(answerText('K7Q2', '1'));
    await r.works.tick();
    r.cloud.finishes(s.id, { summary: 'Done.' });
    await r.pass(MIN);
    expect(said().at(-1)).toMatchObject({ work: { state: 'ready', step: 3, total: 3, body: 'Done.', more: true } });
    r.hear(doneText('K7Q2'));
    await r.works.tick();
    expect(said()).toMatchObject([{ work: { state: 'erased' } }]);
  });
  it('the report, with all its works and what did not fit', () => {
    const w = (code: string, state: string, more: object = {}) => ({ code, state, cents: 31, body: 'Two\nlines', ...more });
    const r = parseWorkMessage(`[Casa] ${reportMessage('2027-01-02', [w('AAAA', 'asks', { options: ['Tuesday', 'Thursday'] }), w('BBBB', 'ready', { step: 2, total: 2 })]).text}`);
    expect(r).toMatchObject({ kind: 'report', label: '2027-01-02', left: null, works: [{ code: 'AAAA', body: 'Two\nlines', options: ['Tuesday', 'Thursday'] }, { code: 'BBBB', step: 2, cents: 31 }] });
    const many = reportMessage('2027-01-02', Array.from({ length: 24 }, (_, i) => w(`AAA${'ABCDEFGHJKLMNPQRSTUVWXYZ'[i]}`, 'ready', { body: 'x'.repeat(600) })), (n: number) => `And ${n} more.`);
    const m = parseWorkMessage(`[Casa] ${many.text}`);
    expect(m).toMatchObject({ kind: 'report', left: `And ${24 - many.shown} more.` });
    expect((m as { works: unknown[] }).works).toHaveLength(many.shown);
  });
  it('an older app shows each of them as a notice, with its button', () => {
    for (const w of [{ code: 'K7Q2', state: 'working', body: 'x' }, { code: 'K7Q2', state: 'ready', body: 'x', more: true }]) expect(parseAgentMessage(`[Casa] ${workMessage(w)}`)).toMatchObject({ kind: 'notice', actionId: 'K7Q2' });
  });
  it('anything that is not exactly this is not a work', () => {
    for (const t of ['Work K7Q2 ready\nx', '[Casa] Work K7Q2 ready', '[Casa] Work K7O2 ready\nx', '[Casa] Work K7Q2 winning\nx', '[Casa] Work K7Q2 working 4/3\nx', '[Casa] Work K7Q2 ready\nx\n\n→ /more M3PA', '[Casa] Work K7Q2 ready\nx\n\nRisk: low\n\n1) Approve   2) Decline', '[Casa] Work K7Q2 part 3/2\nx', '[Casa] Report 2027-01-02', '[Casa] Report tomorrow\n\nWork K7Q2 ready\nx', '[Casa] Report 2027-01-02\n\nsomething\nelse', `[Casa] Work K7Q2 ready\n${'x'.repeat(4001)}`, 5, null]) expect(parseWorkMessage(t), String(t)).toBeNull();
  });
});
