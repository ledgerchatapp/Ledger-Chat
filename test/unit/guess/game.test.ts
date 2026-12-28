/**
 * Guess me (docs/product/guess.md): the five of a day are the same everywhere and never change once out, a link says what it
 * said when it was sent, and nothing that somebody writes by hand is taken for a game.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { COVERED, GUESS_URL, NAME_BYTES, cleanName, dateOf, hitsOf, linkOf, oneIn, readCode, readMessage, readPasted, roundsOf, squares, today, writeCode, type Picks } from '@/lib/guess/game';
import { QUESTIONS } from '@/lib/guess/questions';
import { offerText, resultText, xUrl } from '@/lib/guess/share';
import { readDictionary } from '@/lib/i18n/fragments';

const picks: Picks = [3, 0, 2, 1, 3], guess: Picks = [3, 1, 2, 1, 0];
const LAST = 65_000;

describe('the five of a day', () => {
  it('stay as they are: links already sent say the place of a picture, not the picture', () => {
    const first = createHash('sha256').update(JSON.stringify(Array.from({ length: 366 }, (_, i) => roundsOf(i + 1).map((r) => [r.question.text, r.pictures])))).digest('hex');
    expect(first).toBe('9a549e462a456ae4066a7c0ebc1592df2cfc922917f32e2ce18b14d81492eba8');
    expect(roundsOf(1).map((r) => r.question.text)).toEqual(['An animal like you', 'A 2 a.m. mistake', 'A night out', 'A Friday plan', 'A silly purchase']);
  });
  it('five different questions with four different pictures each, and none comes back before 12 days', () => {
    const seen = new Map<string, number>(), days = new Set<string>();
    for (let d = 1; d <= 3653; d++) {
      const rounds = roundsOf(d);
      expect(new Set(rounds.map((r) => r.question.text)).size).toBe(5);
      for (const r of rounds) {
        expect(new Set(r.pictures).size).toBe(4);
        expect(d - (seen.get(r.question.text) ?? -99)).toBeGreaterThanOrEqual(12);
        seen.set(r.question.text, d);
      }
      days.add(JSON.stringify(rounds.map((r) => r.pictures)));
    }
    expect(seen.size).toBe(QUESTIONS.length);
    expect(days.size).toBe(3653);
  });
  it('the day is the one of the calendar of the device', () => {
    expect(today(new Date(2026, 11, 28, 0, 1))).toBe(1);
    expect(today(new Date(2026, 11, 28, 23, 59))).toBe(1);
    expect(today(new Date(2027, 0, 1, 0, 0))).toBe(5);
    expect(today(new Date(2020, 0, 1))).toBe(1);
    expect(dateOf(5).toISOString()).toBe('2027-01-01T12:00:00.000Z');
  });
});

describe('the code of a link', () => {
  it('says the same when it is read', () => {
    const names = ['', 'Ana', 'José Ñandú', 'Анастасия', '小明', '👩‍🚀 Zoe', 'a'.repeat(60), '<b>x</b>'];
    for (let i = 0; i < 4000; i++) {
      const five = (): Picks => Array.from({ length: 5 }, () => (Math.random() * 4) | 0);
      const o = { day: 1 + ((Math.random() * 60_000) | 0), id: 1 + ((Math.random() * 65_535) | 0), to: (Math.random() * 65_536) | 0, name: names[i % names.length], picks: i % 5 ? five() : null, guess: i % 3 ? five() : null };
      const code = writeCode(o);
      if (!o.picks && !o.guess) { expect(readCode(code, LAST)).toBeNull(); continue; }
      expect(readCode(code, LAST)).toEqual({ ...o, name: cleanName(o.name) });
      expect(code).toMatch(/^m[a-z2-7]{18,52}$/); // only letters and digits: nothing that an app cuts out of a link
    }
    expect(cleanName('Анастасия')).toBe('Анастасия');
    expect(new TextEncoder().encode(cleanName('я'.repeat(50))).length).toBeLessThanOrEqual(NAME_BYTES);
  });
  it('refuses what is not a game, and never throws', () => {
    const good = writeCode({ day: 3, id: 77, picks });
    for (const bad of ['', 'm', good.slice(0, -1), good.toUpperCase(), good.slice(1), `${good}aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`, 'm' + 'a'.repeat(18), 'm' + 'z'.repeat(40), null, 7, {}]) expect(readCode(bad, LAST), String(bad)).toBeNull();
    expect(readCode(writeCode({ day: 3, id: 0, picks }), LAST)).toBeNull();
    expect(readCode(writeCode({ day: 9, id: 5, picks }), 8)?.day).toBe(9); // tomorrow, further east
    expect(readCode(writeCode({ day: 10, id: 5, picks }), 8)).toBeNull();
  });
  it('a name cannot turn the writing round or hide anything', () => {
    expect(cleanName('Ana\u202egro.\u0000\n B')).toBe('Ana gro. B');
    expect(readCode(writeCode({ day: 1, id: 5, picks, name: '\u200b\u202e' }), LAST)?.name).toBe('');
  });
});

describe('a message of the chat', () => {
  const code = writeCode({ day: 1, id: 9, picks }), link = linkOf(code);
  it('is a game only when it is the link and nothing else', () => {
    expect(readMessage(link)?.id).toBe(9);
    expect(readMessage(`  ${link}\n`)?.id).toBe(9);
    expect(readMessage(link.replace('ledgerchat.org', 'www.ledgerchat.org'))?.id).toBe(9);
    for (const no of [`look ${link}`, `${link} look`, `${link}?a=1`, link.replace('https', 'http'), link.replace('ledgerchat.org', 'ledgerchat.org.evil.example'), link.replace('ledgerchat.org', 'evil.example/ledgerchat.org'), `${GUESS_URL}#`, GUESS_URL, `https://ledgerchat.org/play#${code}`, code, null, 5]) expect(readMessage(no), String(no)).toBeNull();
  });
  it('pasted, it may come with the words around it or alone', () => {
    expect(readPasted(`Can you guess my five of today?\n${COVERED}\n${link}`)?.id).toBe(9);
    expect(readPasted(code)?.id).toBe(9);
    expect(readPasted(`#${code}`)?.id).toBe(9);
    expect(readPasted('hello')).toBeNull();
  });
});

describe('how it went', () => {
  it('counts, and says what chance does', () => {
    expect(hitsOf(guess, picks)).toEqual([true, false, true, true, false]);
    expect(squares(hitsOf(guess, picks))).toBe('🟩⬛🟩🟩⬛');
    // Four pictures, five times: every way of guessing, counted one by one.
    const at = [0, 0, 0, 0, 0, 0];
    for (let n = 0; n < 1024; n++) at[[0, 2, 4, 6, 8].filter((s) => ((n >> s) & 3) === 0).length]++;
    const orMore = (k: number) => 1024 / at.slice(k).reduce((a, b) => a + b, 0);
    for (const k of [3, 4, 5]) expect(oneIn(k)).toBe(Math.round(orMore(k)));
    expect(oneIn(2)).toBeNull();
  });
  it('a post never says what anybody picked, and is an ordinary post', () => {
    const t = ((k: string, v: Record<string, unknown> = {}) => k.replace(/\{(\w+)\}/g, (_, n) => String(v[n]))) as never;
    const pictures = roundsOf(1).flatMap((r) => r.pictures);
    for (const text of [offerText(t, linkOf(writeCode({ day: 1, id: 9, picks, name: 'Ana' }))), resultText(t, { hits: hitsOf(guess, picks), name: 'Ana', link: GUESS_URL }), resultText(t, { hits: [true, true, true, true, true], name: 'Ana', mine: true, link: GUESS_URL })]) {
      for (const p of pictures) expect(text).not.toContain(p);
      expect(text.replace(/https:\S+/, 'x'.repeat(23)).length).toBeLessThan(280);
      expect(decodeURIComponent(new URL(xUrl(text)).search.slice('?text='.length))).toBe(text);
    }
  });
});

it('every question is said in the five languages', () => {
  for (const l of ['es', 'de', 'ru', 'zh'] as const) { const d = readDictionary(l); for (const q of QUESTIONS) expect(d[q.text], `${l}: ${q.text}`).toBeTruthy(); }
});
