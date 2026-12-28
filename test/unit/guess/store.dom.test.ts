// @vitest-environment jsdom
/** What this device remembers of Guess me: each thing counted once, broken storage survived, and all of it gone with «Delete all data». */
import { beforeEach, describe, expect, it } from 'vitest';
import { GUESS_KEY, answered, answersOn, guessData, guessed, guessedHere, learnMine, parseData, peopleByMe, pickFive, saveName, triedBefore } from '@/lib/guess/store';
import { readCode, writeCode, type Code } from '@/lib/guess/game';
import { shouldWipeLocalKey } from '@/lib/settings/localWipe';

const ana = { key: '0xana', name: 'Ana' }, five = [0, 1, 2, 3, 0];
const code = (o: Parameters<typeof writeCode>[0]): Code => readCode(writeCode(o), 60_000)!;
beforeEach(() => { localStorage.clear(); guessData(); });

describe('Guess me on this device', () => {
  it('the picks of a day are picked once', () => {
    pickFive(4, five);
    const first = guessData().days['4'];
    pickFive(4, [3, 3, 3, 3, 3]);
    expect(guessData().days['4']).toEqual(first);
    expect(first.id).toBeGreaterThan(0);
  });
  it('an answer to me counts once, however many times its card is drawn', () => {
    pickFive(4, five);
    const { id } = guessData().days['4'], a = code({ day: 4, id: 70, to: id, guess: [0, 1, 2, 3, 3] });
    expect(answered(a, ana)).toEqual([true, true, true, true, false]);
    expect(answered(a, ana)).toEqual([true, true, true, true, false]);
    expect(guessData().people['0xana'].me).toEqual([4, 5]);
    expect(answersOn(guessData(), 4)).toBe(1);
    expect(answersOn(guessData(), 5)).toBe(0);
  });
  it('an answer to somebody else, or of a day without picks, is not mine', () => {
    pickFive(4, five);
    const { id } = guessData().days['4'];
    expect(answered(code({ day: 4, id: 70, to: id === 9 ? 10 : 9, guess: five }), ana)).toBeNull();
    expect(answered(code({ day: 5, id: 70, to: id, guess: five }), ana)).toBeNull();
    expect(guessData().people).toEqual({});
  });
  it('only the first try at somebody counts', () => {
    const c = code({ day: 4, id: 70, picks: five });
    guessed(c, five, ana); guessed(c, [3, 3, 3, 3, 3], ana);
    expect(triedBefore(guessData(), c)).toEqual(five);
    expect(guessData().people['0xana'].them).toEqual([5, 5]);
  });
  it('my own messages teach another of my devices what I picked and whom I tried', () => {
    learnMine(code({ day: 4, id: 33, to: 70, picks: five, guess: [1, 1, 1, 1, 1] }));
    expect(guessData().days['4']).toEqual({ id: 33, picks: five });
    expect(triedBefore(guessData(), { day: 4, id: 70 })).toEqual([1, 1, 1, 1, 1]);
    learnMine(code({ day: 4, id: 34, picks: [2, 2, 2, 2, 2] }));
    expect(guessData().days['4'].id).toBe(33);
  });
  it('the ones who know you best go first', () => {
    pickFive(4, five);
    guessedHere(4, [0, 1, 3, 1, 1], { key: 'n:luis', name: 'Luis' }); guessedHere(4, five, ana);
    guessed(code({ day: 4, id: 70, picks: five }), five, { key: 'n:eva', name: 'Eva' });
    expect(peopleByMe(guessData()).map((p) => p.name)).toEqual(['Ana', 'Luis', 'Eva']);
    guessedHere(4, five, { key: '', name: '' });
    expect(Object.keys(guessData().people)).toHaveLength(3);
  });
  it('whatever is in the storage, it opens', () => {
    for (const bad of ['', '{', 'null', '[]', '7', '{"days":7,"seen":[],"people":{"a":1}}', '{"days":{"4":{"id":1,"picks":[9,9,9,9,9]}},"people":{"__proto__":{"name":"x"}}}']) expect(parseData(bad)).toEqual({ name: '', hidden: false, days: {}, seen: {}, people: {} });
    expect(parseData('{"people":{"a":{"name":"A","me":[9,5],"them":[-1,5]}}}').people.a).toEqual({ name: 'A', me: [0, 0], them: [0, 0] });
  });
  it('keeps two months, and goes with «Delete all data»', () => {
    pickFive(1, five); pickFive(40, five); pickFive(61, five);
    expect(Object.keys(guessData().days)).toEqual(['40', '61']);
    saveName('Ana\u202e  María');
    expect(guessData().name).toBe('Ana María');
    expect(shouldWipeLocalKey(GUESS_KEY)).toBe(true);
  });
});
