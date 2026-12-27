/**
 * Nearby messages from one end to the other, with the encryption, the storage and the messages of the app as they are. What
 * stands in for the phone is `Phone`: it keeps closed notes and gives them to the phones it meets, as Mesh.java does (which has its own tests).
 */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_WORDS_BYTES, Near, RENEW_MS, readInside, type Incoming } from '@/lib/nearby/near';
import { fromApp, readFromApp } from '@/lib/nearby/bridge';
import { hintOf, unb64, b64 } from '@/lib/nearby/note';
import { Phone } from './phone';
import { isNearMessage } from '@/lib/nearby/mark';
import { readOffer } from '@/lib/nearby/pair';
import { NEAR_DB, loadContact, wipeNear } from '@/lib/nearby/store';

let clock = 1_800_000_000_000;
const now = () => clock;

class Person {
  phone: Phone; near: Near; shown: Incoming[] = []; done: string[] = []; blocks = false;
  constructor(readonly name: string, n: number, readonly chat: Array<{ from: string; content: string }>) {
    this.phone = new Phone(n * 100_000);
    this.near = this.begin();
  }
  get address() { return `0x${this.name.charCodeAt(0).toString(16).repeat(20)}`; }
  begin() { return (this.near = new Near(this.address, { bridge: this.phone, now, incoming: (m) => { this.shown.push(m); }, delivered: (_p, id) => { this.done.push(id); }, blocked: () => this.blocks }).start()); }
  send = async (content: string) => { this.chat.push({ from: this.name, content }); };
  enable(o: Person) { return this.near.enable({ peer: o.address, name: o.name, inbox: `inbox${o.name}`, me: `inbox${this.name}`, send: this.send }); }
  async read(o: Person, here = true) { for (const m of [...this.chat]) await this.near.control({ content: m.content, from: `inbox${m.from}`, me: `inbox${this.name}`, peer: o.address, name: o.name, here, send: this.send }); }
}
const rest = async (...p: Person[]) => { for (let i = 0; i < 4; i++) for (const x of p) await x.near.settled(); };
async function two() {
  const chat: Array<{ from: string; content: string }> = [];
  const ana = new Person('ana', 1, chat), bruno = new Person('bruno', 2, chat);
  await rest(ana, bruno);
  return { ana, bruno, chat };
}
async function paired() {
  const p = await two();
  expect(await p.ana.enable(p.bruno)).toBe('asked');
  await p.bruno.read(p.ana);
  expect(await p.bruno.enable(p.ana)).toBe('ready');
  await p.ana.read(p.bruno);
  return p;
}

const ID_1 = `near-${'a'.repeat(22)}`;
beforeEach(async () => { await wipeNear(); globalThis.indexedDB = new IDBFactory(); clock = 1_800_000_000_000; });

describe('two people with no internet', () => {
  it('write, read and see that it arrived; and the chat never sees the keys', async () => {
    const { ana, bruno, chat } = await paired();
    expect(chat.every((m) => isNearMessage(m.content))).toBe(true);
    expect(await ana.near.write(bruno.address, '¿Dónde estás? 🚇', { id: ID_1 })).toBe('sent');
    await rest(ana);
    Phone.meet(ana.phone, bruno.phone);
    await rest(bruno);
    expect(bruno.shown).toEqual([{ peer: ana.address, inbox: 'inboxana', id: ID_1, text: '¿Dónde estás? 🚇', at: clock }]);
    expect(bruno.phone.inbox.size).toBe(0);
    Phone.meet(ana.phone, bruno.phone);
    await rest(ana);
    expect(ana.done).toEqual([ID_1]);
    expect((await ana.near.thread(bruno.address))[0]).toEqual({ id: ID_1, peer: ana.address && bruno.address, mine: true, text: '¿Dónde estás? 🚇', at: clock, state: 'delivered' });
    expect(ana.phone.dropped.length).toBeGreaterThan(0); // it stops giving what arrived
  });
  it('somebody else carries it days later, and learns nothing', async () => {
    const { ana, bruno } = await paired(), eva = new Person('eva', 3, []);
    await rest(eva);
    await ana.near.write(bruno.address, 'x'.repeat(1500));
    await rest(ana);
    Phone.meet(ana.phone, eva.phone);
    clock += 60 * 3600_000;
    Phone.meet(eva.phone, bruno.phone);
    await rest(bruno, eva);
    expect(bruno.shown[0].text).toHaveLength(1500);
    expect(eva.shown).toEqual([]);
    for (const n of eva.phone.carries.values()) expect(unb64(n)).toHaveLength(362);
  });
  it('a conversation of two hundred messages out of order, each once', async () => {
    const { ana, bruno } = await paired();
    for (let i = 0; i < 100; i++) { expect(await ana.near.write(bruno.address, `a${i}`)).toBe('sent'); clock += 1; expect(await bruno.near.write(ana.address, `b${i}`)).toBe('sent'); clock += 1000; }
    await rest(ana, bruno);
    ana.phone.carries = new Map([...ana.phone.carries].reverse());
    Phone.meet(ana.phone, bruno.phone);
    await rest(ana, bruno);
    Phone.meet(ana.phone, bruno.phone);
    await rest(ana, bruno);
    expect(new Set(bruno.shown.map((m) => m.text))).toEqual(new Set(Array.from({ length: 100 }, (_, i) => `a${i}`)));
    expect(bruno.shown).toHaveLength(100);
    expect(ana.shown).toHaveLength(100);
    expect(ana.done).toHaveLength(100);
    expect((await bruno.near.thread(ana.address)).map((m) => m.text).slice(0, 4)).toEqual(['a0', 'b0', 'a1', 'b1']);
  }, 60_000);
});

describe('when things go wrong', () => {
  it('the app closes between keeping it and handing it over: the same note goes later, once', async () => {
    const { ana, bruno } = await paired();
    ana.phone.open = false;
    expect(await ana.near.write(bruno.address, 'hola')).toBe('sent');
    expect(ana.phone.carries.size).toBe(0);
    ana.phone.open = true;
    ana.begin();
    await rest(ana);
    expect(ana.phone.carries.size).toBe(1);
    ana.begin();
    await rest(ana);
    expect(ana.phone.carries.size).toBe(1);
    Phone.meet(ana.phone, bruno.phone);
    await rest(bruno);
    expect(bruno.shown.map((m) => m.text)).toEqual(['hola']);
  });
  it('a note that cannot be kept stays in the app and is read the next time', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'hola');
    const put = IDBObjectStore.prototype.put, warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
    Phone.meet(ana.phone, bruno.phone);
    await rest(bruno);
    IDBObjectStore.prototype.put = put;
    warn.mockRestore();
    expect(bruno.shown).toEqual([]);
    expect(bruno.phone.inbox.size).toBe(1);
    bruno.begin();
    await rest(bruno);
    expect(bruno.shown.map((m) => m.text)).toEqual(['hola']);
  });
  it('a note changed on the way is thrown away, and the good one still opens', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'hola');
    await rest(ana);
    const [[id, note]] = [...ana.phone.carries];
    const bad = unb64(note); bad[100] ^= 1;
    bruno.phone.carries.set('bad', b64(bad)); bruno.phone.look(); await rest(bruno);
    expect(bruno.shown).toEqual([]);
    bruno.phone.carries.set(id, note); bruno.phone.look(); await rest(bruno);
    expect(bruno.shown).toHaveLength(1);
  });
  it('writes nothing it cannot send: off, no keys, too long, too many with no answer', async () => {
    const { ana, bruno } = await two();
    expect(await ana.near.write(bruno.address, 'x')).toBe('no-keys');
    const p = await paired();
    expect(await p.ana.near.write(p.bruno.address, 'ñ'.repeat(MAX_WORDS_BYTES))).toBe('too-long');
    expect(await p.ana.near.write(p.bruno.address, 'x'.repeat(MAX_WORDS_BYTES))).toBe('sent');
    for (const no of ['', '  ', '__CALL_OFFER__::x', '{"type":"payment"}', '__BURN_60__::__PIN__abc']) expect(await p.ana.near.write(p.bruno.address, no)).toBe('not-words');
    p.ana.phone.on = false; p.ana.phone.state();
    expect(await p.ana.near.write(p.bruno.address, 'x')).toBe('off');
    p.ana.phone.on = true; p.ana.phone.state();
    let sent = 0;
    while (await p.ana.near.write(p.bruno.address, 'x'.repeat(1800)) === 'sent') sent++;
    expect(sent).toBeGreaterThan(50);
    await rest(p.ana);
    Phone.meet(p.ana.phone, p.bruno.phone); // and everything that did go can be read, even the last
    await rest(p.bruno);
    expect(p.bruno.shown).toHaveLength(sent + 1);
    Phone.meet(p.ana.phone, p.bruno.phone);
    await rest(p.ana);
    expect(await p.ana.near.write(p.bruno.address, 'again')).toBe('sent');
  }, 60_000);
  it('two windows of the same phone never use one key twice', async () => {
    const { ana, bruno } = await paired();
    const other = new Near(ana.address, { bridge: ana.phone, now }).start();
    await other.settled();
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? ana.near : other).write(bruno.address, `m${i}`)));
    const marks = [...ana.phone.log].filter((m) => m.op === 'send').flatMap((m) => m.notes as string[]).map((n) => hintOf(unb64(n)));
    expect(new Set(marks).size).toBe(new Set([...ana.phone.log].filter((m) => m.op === 'send').flatMap((m) => m.notes as string[])).size);
    await rest(ana);
    Phone.meet(ana.phone, bruno.phone);
    await rest(bruno);
    expect(bruno.shown).toHaveLength(20);
  });
});

describe('keys and consent', () => {
  it('nothing is answered until the person says yes, nor in a browser without the app, nor to somebody blocked', async () => {
    const { ana, bruno, chat } = await two();
    await ana.enable(bruno);
    await bruno.read(ana, false);
    expect((await loadContact(bruno.address, ana.address)).theirs).toBeNull();
    bruno.blocks = true; await bruno.read(ana); bruno.blocks = false;
    expect((await loadContact(bruno.address, ana.address)).theirs).toBeNull();
    await bruno.read(ana);
    expect((await loadContact(bruno.address, ana.address)).theirs).not.toBeNull();
    expect(chat).toHaveLength(1);
  });
  it('reading the chat again and again answers once', async () => {
    const { ana, bruno, chat } = await paired();
    const n = chat.length;
    for (let i = 0; i < 3; i++) { await ana.read(bruno); await bruno.read(ana); }
    expect(chat).toHaveLength(n);
    expect((await loadContact(ana.address, bruno.address)).sessions).toHaveLength(1);
  });
  it('both ask at once and it still works', async () => {
    const { ana, bruno } = await two();
    await Promise.all([ana.enable(bruno), bruno.enable(ana)]);
    for (let i = 0; i < 2; i++) { await ana.read(bruno); await bruno.read(ana); }
    await ana.near.write(bruno.address, 'uno'); await bruno.near.write(ana.address, 'dos');
    await rest(ana, bruno);
    Phone.meet(ana.phone, bruno.phone); await rest(ana, bruno);
    expect([bruno.shown.map((m) => m.text), ana.shown.map((m) => m.text)]).toEqual([['uno'], ['dos']]);
  });
  it('a third person cannot take the place of a contact, nor answer for them', async () => {
    const { ana, bruno, chat } = await two(), eva = new Person('eva', 3, []);
    await ana.enable(bruno);
    await eva.near.control({ content: chat[0].content, from: 'inboxana', me: 'inboxeva', peer: ana.address, name: 'ana', here: true, send: eva.send });
    await eva.near.enable({ peer: ana.address, name: 'ana', inbox: 'inboxana', me: 'inboxeva', send: eva.send });
    await ana.near.control({ content: eva.chat[0].content, from: 'inboxeva', me: 'inboxana', peer: bruno.address, name: 'bruno', here: true, send: ana.send });
    expect((await loadContact(ana.address, bruno.address)).sessions).toHaveLength(0);
  });
  it('keys are renewed with use, and what was on its way with the old ones is read', async () => {
    const { ana, bruno, chat } = await paired();
    await ana.near.write(bruno.address, 'con las viejas');
    await rest(ana);
    clock += RENEW_MS + 1;
    const n = chat.length;
    await ana.near.renew({ peer: bruno.address, send: ana.send });
    await ana.near.renew({ peer: bruno.address, send: ana.send });
    expect(chat).toHaveLength(n + 1);
    expect(readOffer(chat[n].content, clock)).not.toBeNull();
    await bruno.read(ana); await ana.read(bruno);
    expect((await loadContact(ana.address, bruno.address)).sessions).toHaveLength(2);
    await ana.near.write(bruno.address, 'con las nuevas');
    await rest(ana);
    Phone.meet(ana.phone, bruno.phone); await rest(bruno);
    expect(bruno.shown.map((m) => m.text).sort()).toEqual(['con las nuevas', 'con las viejas']);
  });
  it('turned off for a contact, its keys are gone; signed out, everything is', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'hola');
    await ana.near.disable(bruno.address);
    const c = await loadContact(ana.address, bruno.address);
    expect([c.on, c.sessions, c.asked]).toEqual([false, [], null]);
    expect(await ana.near.write(bruno.address, 'x')).toBe('no-keys');
    await wipeNear();
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(NEAR_DB);
  });
  it('nothing is kept in the clear', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'palabras secretas');
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(NEAR_DB); r.onsuccess = () => ok(r.result); });
    for (const s of ['rows', 'msgs']) {
      const rows = await new Promise<Array<{ ct: Uint8Array }>>((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); });
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect(Buffer.from(r.ct).includes('palabras')).toBe(false);
    }
    db.close();
  });
});

describe('the same message in the chat', () => {
  it('changes its number there, and the answer still finds it', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'hola', { chat: 'optimistic-1-1' });
    await rest(ana);
    await ana.near.renumber(bruno.address, true, 'optimistic-1-1', 'xmtp-9');
    Phone.meet(ana.phone, bruno.phone); await rest(bruno);
    Phone.meet(ana.phone, bruno.phone); await rest(ana);
    expect(ana.done).toEqual(['xmtp-9']);
    expect((await ana.near.thread(bruno.address)).map((m) => [m.chat, m.state])).toEqual([['xmtp-9', 'delivered']]);
    expect(await ana.near.has(bruno.address, true, 'xmtp-9')).toBe(true);
    expect(await ana.near.has(bruno.address, true, 'optimistic-1-1')).toBe(false);
  });
  it('deleted there, it goes from here and from the app before it leaves', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, 'no debí', { chat: 'optimistic-1-2' });
    await ana.near.write(bruno.address, 'este sí', { chat: 'optimistic-1-3' });
    await rest(ana);
    await ana.near.erase(bruno.address, ['optimistic-1-2', 'other']);
    expect((await ana.near.thread(bruno.address)).map((m) => m.text)).toEqual(['este sí']);
    expect(ana.phone.dropped).toHaveLength(1);
  });
  it('a disappearing message leaves nothing behind when its time is up, however long the chat is', async () => {
    const { ana, bruno } = await paired();
    await ana.near.write(bruno.address, '__BURN_60__::secreto');
    await ana.near.write(bruno.address, 'normal');
    expect(await ana.near.thread(bruno.address)).toHaveLength(2);
    clock += 61_000;
    expect((await ana.near.thread(bruno.address)).map((m) => m.text)).toEqual(['normal']);
    clock += 31 * 24 * 3600_000;
    expect(await ana.near.thread(bruno.address)).toEqual([]);
  });
});

describe('what comes from outside', () => {
  it('only the app opens the channel', () => {
    expect(fromApp('android-app://ledgerchat.org/org.ledgerchat.app', 'ledgerchat.org')).toBe(true);
    for (const no of ['https://ledgerchat.org', 'android-app://evil.example/org.ledgerchat.app', 'android-app://ledgerchat.org/org.evil.app', 'android-app://ledgerchat.org/org.ledgerchat.app.x', '', 'null']) expect(fromApp(no, 'ledgerchat.org')).toBe(false);
  });
  it('messages of the app are read one way', () => {
    expect(readFromApp('{"v":1,"op":"state","on":true,"why":"<b>","near":-3,"carried":1e9,"waiting":2}')).toEqual({ op: 'state', on: true, why: 'busy', near: 0, carried: 100_000, waiting: 2 });
    for (const no of ['', 'x', '{}', '[]', 'null', '{"v":2,"op":"state"}', '{"v":1,"op":"notes"}', '{"v":1,"op":"eval"}', 7]) expect(readFromApp(no)).toBeNull();
    expect(readFromApp('{"v":1,"op":"notes","items":[{"id":"zz","note":"x"},{"id":"1","note":"AAAA"},null]}')).toEqual({ op: 'notes', items: [] });
  });
  it('and so is the inside of a note', () => {
    expect(readInside(`m1|${ID_1}|kq|0|a|b|c`)).toEqual({ kind: 'message', id: ID_1, at: 746, top: 0, text: 'a|b|c' });
    // Not even a contact can send by Bluetooth what is not words, or a number like those of the chat.
    for (const text of ['', ' ', '__CALL_OFFER__::{}', '__PAYMENT__::{}', '__REACT__a__::👍', '{"type":"attachment"}', '__THREAD__a__::__REVOKE__b', '__REPLY__a__SNIPPET__b__::{"type":"x"}']) expect(readInside(`m1|${ID_1}|kq|0|${text}`)).toBeNull();
    const seven = Array.from({ length: 7 }, () => ID_1).join('|');
    for (const no of ['', `m1|${ID_1}|b`, `m2|${ID_1}|1|1|x`, 'm1|abc|1|1|x', `m1|near-${'x'.repeat(23)}|1|1|x`, `m1|${'f'.repeat(64)}|1|1|x`, 'a1|1', `a1|1|${seven}`, `a1|-1|${ID_1}`, 'a1|1|x']) expect(readInside(no)).toBeNull();
  });
});
