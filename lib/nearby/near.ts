/**
 * lib/nearby/near.ts: nearby messages of one account on this phone (docs/protocol/NEARBY_SPEC.md §2, §3 and §6): who they can
 * be written to, closing and opening them, and saying that they arrived. The radio is the app's; the screen is components/nearby.
 *
 * What is inside a note is text, and one of two things. `top` is how many notes of the other person this phone has read:
 *   m1|id|time|top|the words        a message
 *   a1|top|id|id…                   these arrived
 */
import { MAX_TEXT_BYTES, NoteError, WINDOW, b64, hintOf, loadNotes, open, saveNotes, seal, textBytes, unb64, type NoteSession } from './note';
import { OFFER_MS, answerOffer, finishOffer, makeOffer, newId, readOffer, readRoot } from './pair';
import { Stale, dropEnded, dropKey, keepKey, loadContact, loadContacts, loadMessage, loadThread, phoneId, saveAll, takeKey, type Contact, type NearMessage, type Session } from './store';
import type { AppState, Bridge, FromApp } from './bridge';
import { wordsOf } from './mark';

/** What a message may measure: its number and its time go inside too. */
export const MAX_WORDS_BYTES = MAX_TEXT_BYTES - 120;
/** Hours the phones on the way carry it. The app has the same limit. */
export const MESSAGE_HOURS = 72;
const RECEIPT_HOURS = 48;
/** Keys are changed when they are this old, or have been used this much, and the old ones still read what is on its way. */
export const RENEW_MS = 14 * 24 * 3600_000, RENEW_NOTES = 200, OLD_MS = 4 * 24 * 3600_000;
const MAX_PHONES = 3, MAX_SESSIONS = 8, MARKS_AT_ONCE = 4096;
/** Notes that may be on their way before the other person reads one: past their window they could not open any. */
const AHEAD = WINDOW - 16;
const ID = /^near-[A-Za-z0-9_-]{22}$/, NUM = /^[0-9a-z]{1,10}$/;

export type Sent = 'sent' | 'off' | 'no-keys' | 'not-words' | 'too-long' | 'too-many';
export interface Incoming { peer: string; inbox: string; id: string; text: string; at: number }
export interface Deps {
  bridge: Bridge;
  now?: () => number;
  /** Shows and keeps a message in the chat. When it fails the note is not lost: it is still here, in the nearby chat. */
  incoming?: (m: Incoming) => Promise<void> | void;
  /** One of ours arrived: the number it has in the chat. */
  delivered?: (peer: string, id: string) => void;
  blocked?: (peer: string) => Promise<boolean> | boolean;
}

// ── what is inside a note ────────────────────────────────────────────────────

type Inside = { kind: 'message'; id: string; at: number; top: number; text: string } | { kind: 'receipt'; top: number; ids: string[] };
const num = (s: string): number | null => (NUM.test(s) ? parseInt(s, 36) : null);
export function readInside(t: string): Inside | null {
  const f = t.split('|');
  if (f[0] === 'm1' && f.length >= 5) {
    const at = num(f[2]), top = num(f[3]), text = f.slice(4).join('|');
    return ID.test(f[1]) && at !== null && top !== null && wordsOf(text) ? { kind: 'message', id: f[1], at, top, text } : null;
  }
  if (f[0] === 'a1' && f.length >= 3) { const top = num(f[1]); return top !== null && f.length <= 8 && f.slice(2).every((x) => ID.test(x)) ? { kind: 'receipt', top, ids: f.slice(2) } : null; }
  return null;
}

const same = new Map<string, Promise<unknown>>();
/** One change of a contact at a time, in this window and in the others. */
async function alone<T>(name: string, run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { locks?: LockManager }).locks;
  if (locks?.request) return locks.request(name, run) as Promise<T>;
  const before = same.get(name) ?? Promise.resolve();
  const mine = before.catch(() => undefined).then(run);
  same.set(name, mine);
  try { return await mine; } finally { if (same.get(name) === mine) same.delete(name); }
}

export class Near {
  state: AppState = { on: false, why: 'off', near: 0, carried: 0, waiting: 0 };
  /** The app has answered in this page. */
  here = false;
  /** The marks of each contact, and whose each one is. */
  private marksOf = new Map<string, string[]>();
  private marks = new Map<string, string>();
  private readonly changes = new Set<() => void>();
  private stopBridge: () => void = () => {};
  private work: Promise<void> = Promise.resolve();
  private readonly now: () => number;

  constructor(readonly account: string, private readonly deps: Deps) { this.now = deps.now ?? Date.now; }

  start(): this {
    this.stopBridge = this.deps.bridge.listen((m) => this.said(m));
    this.deps.bridge.post({ op: 'hello' });
    return this;
  }
  stop(): void { this.stopBridge(); }
  onChange(f: () => void): () => void { this.changes.add(f); return () => { this.changes.delete(f); }; }
  private tell(): void { for (const f of [...this.changes]) f(); }
  /** For tests, and before the page closes: everything the app said has been attended to. */
  settled(): Promise<void> { return this.work; }
  private queue(run: () => Promise<void>): void { this.work = this.work.then(run).catch((e) => { console.warn('[Nearby]', (e as Error)?.message); }); }

  /** Reads the contact, changes it and keeps it. If another window got there first, it starts again from what that one left. */
  private async change<T>(peer: string, run: (c: Contact) => Promise<{ value: T; messages?: NearMessage[]; gone?: NearMessage[]; keep?: boolean }>): Promise<T> {
    return alone(`hl-near-${this.account.toLowerCase()}-${peer.toLowerCase()}`, async () => {
      for (let tries = 0; ; tries++) {
        const c = await loadContact(this.account, peer);
        const r = await run(c);
        if (r.keep === false) return r.value;
        try { await saveAll(this.account, c, r.messages, r.gone); return r.value; } catch (e) { if (!(e instanceof Stale) || tries > 3) throw e; }
      }
    });
  }

  contacts(): Promise<Contact[]> { return loadContacts(this.account); }
  /** What there is of a chat, without what had to disappear. */
  async thread(peer: string): Promise<NearMessage[]> {
    await dropEnded(this.now());
    return loadThread(this.account, peer);
  }
  /** Deletes messages of a chat by the number they have there, and takes back from the app the ones that had not arrived. */
  async erase(peer: string, ids: string[]): Promise<void> {
    const out = await this.change<NearMessage[]>(peer, async () => {
      const found = await Promise.all(ids.flatMap((id) => [true, false].flatMap((mine) => (['mid', 'chat'] as const).map((by) => loadMessage(this.account, peer, mine, id, by)))));
      const gone = found.filter((m, i): m is NearMessage => !!m && found.findIndex((x) => x?.id === m.id && x.mine === m.mine) === i);
      return { value: gone, gone, keep: gone.length > 0 };
    });
    if (!out.length) return;
    const mesh = out.flatMap((m) => m.mesh ?? []);
    if (mesh.length) this.deps.bridge.post({ op: 'drop', ids: mesh });
    this.tell();
  }
  /** The number that a message has in the chat now. `id` is the one it had, there or by Bluetooth. */
  async renumber(peer: string, mine: boolean, id: string, chat: string): Promise<void> {
    await this.change(peer, async () => {
      const m = (await loadMessage(this.account, peer, mine, id)) ?? (await loadMessage(this.account, peer, mine, id, 'chat'));
      return m && m.chat !== chat ? { value: undefined, messages: [{ ...m, chat }] } : { value: undefined, keep: false };
    });
  }
  /** Whether a message of the chat has its copy here already. */
  has(peer: string, mine: boolean, chat: string): Promise<boolean> { return loadMessage(this.account, peer, mine, chat, 'chat').then((m) => !!m); }

  // ── keys, with internet, inside the encrypted chat ─────────────────────────

  /** The person turns it on for a contact. `send` writes in their encrypted chat. */
  async enable(o: { peer: string; name: string; inbox: string; me: string; send: (content: string) => Promise<unknown> }): Promise<'ready' | 'asked'> {
    const phone = await phoneId(this.account, newId), now = this.now();
    const r = await this.change<{ out: string | null; ready: boolean }>(o.peer, async (c) => {
      Object.assign(c, { on: true, name: o.name || c.name, inbox: o.inbox });
      if (c.theirs && readOffer(JSON.stringify(c.theirs), now)) return { value: { out: await this.answer(c, o.me, phone), ready: true } };
      if (live(c, now).length) return { value: { out: null, ready: true } };
      return { value: { out: await this.ask(c, phone), ready: false } };
    });
    // Kept first and sent after: an answer for a question that was not kept could not be opened.
    if (r.out) await o.send(r.out);
    await this.publish();
    this.tell();
    return r.ready ? 'ready' : 'asked';
  }
  private async ask(c: Contact, phone: string): Promise<string> {
    const { message, keep } = await makeOffer(phone, this.now());
    const { p256, ...rest } = keep;
    await keepKey(keep.device, p256);
    if (c.asked) await dropKey(c.asked.device);
    c.asked = rest;
    return message;
  }
  private async answer(c: Contact, me: string, phone: string): Promise<string> {
    const offer = c.theirs!;
    const { message, session } = await answerOffer(offer, { a: c.inbox, b: me }, phone);
    c.answered = [...c.answered, offer.device].slice(-40);
    c.theirs = null;
    this.add(c, session, offer.phone);
    return message;
  }
  private add(c: Contact, s: NoteSession, phone: string): void {
    const now = this.now();
    c.sessions = [{ notes: saveNotes(s), phone, made: now, read: 0 }, ...c.sessions.filter((x, i, list) => now - x.made < RENEW_MS * 4 && !(x.phone === phone && list.some((y) => y.phone === phone && y.made > x.made) && now - x.made > OLD_MS))].slice(0, MAX_SESSIONS);
  }
  /** Turned off for a contact: the keys go. What was written stays until the person signs out or deletes it. */
  async disable(peer: string): Promise<void> {
    await this.change(peer, async (c) => { if (c.asked) await dropKey(c.asked.device); Object.assign(c, { on: false, asked: null, sessions: [] }); return { value: undefined }; });
    await this.publish();
    this.tell();
  }

  /**
   * A message of this kind that came in a chat. The chat gives the same ones each time it is read, so doing it twice does
   * nothing. `here`: this browser is the one with the app, and may answer.
   */
  async control(o: { content: string; from: string; me: string; peer: string; name: string; here: boolean; send: (content: string) => Promise<unknown> }): Promise<void> {
    if (o.from.toLowerCase() === o.me.toLowerCase() || !o.here || (await this.deps.blocked?.(o.peer))) return;
    const now = this.now(), offer = readOffer(o.content, now), root = offer ? null : readRoot(o.content);
    if (!offer && !root) return;
    const phone = await phoneId(this.account, newId);
    const out = await this.change<string | null>(o.peer, async (c) => {
      if (c.inbox && c.inbox.toLowerCase() !== o.from.toLowerCase()) return { value: null, keep: false };
      if (offer) {
        if (c.answered.includes(offer.device) || (c.theirs && c.theirs.until >= offer.until)) return { value: null, keep: false };
        Object.assign(c, { inbox: o.from, name: o.name || c.name, theirs: offer });
        return { value: c.on ? await this.answer(c, o.me, phone) : null };
      }
      if (!c.on || !c.asked || root!.to !== c.asked.device || c.answered.includes(`${root!.to}.${root!.phone}`)) return { value: null, keep: false };
      const p256 = await takeKey(c.asked.device);
      if (!p256) return { value: null, keep: false };
      let session: NoteSession;
      try { session = await finishOffer({ ...c.asked, p256 }, root!, { a: o.me, b: o.from }); } catch { return { value: null, keep: false }; }
      c.answered = [...c.answered, `${root!.to}.${root!.phone}`].slice(-40);
      this.add(c, session, root!.phone);
      return { value: null };
    });
    if (out) await o.send(out);
    await this.publish();
    this.tell();
  }

  /** With internet and the chat open: new keys when the ones there are have been used enough, or are missing. */
  async renew(o: { peer: string; send: (content: string) => Promise<unknown> }): Promise<void> {
    const phone = await phoneId(this.account, newId), now = this.now();
    const out = await this.change<string | null>(o.peer, async (c) => {
      const s = live(c, now)[0];
      const fresh = s && now - s.made < RENEW_MS && s.notes.out[1] < RENEW_NOTES && s.notes.top < RENEW_NOTES;
      if (!c.on || fresh || (c.asked && now < c.asked.until - OFFER_MS + 24 * 3600_000)) return { value: null, keep: false };
      return { value: await this.ask(c, phone) };
    });
    if (out) await o.send(out);
  }

  // ── writing ────────────────────────────────────────────────────────────────

  /** Whether a message to this person can go now, without sending anything. */
  async can(peer: string): Promise<Sent> {
    if (!this.here || !this.state.on) return 'off';
    const c = await loadContact(this.account, peer);
    return c.on && live(c, this.now()).length ? 'sent' : 'no-keys';
  }

  async write(peer: string, what: string, o: { id?: string; at?: number; chat?: string } = {}): Promise<Sent> {
    if (!this.here || !this.state.on) return 'off';
    if (!wordsOf(what)) return 'not-words';
    if (textBytes(what) > MAX_WORDS_BYTES) return 'too-long';
    const at = o.at ?? this.now(), id = o.id ?? `near-${newId()}`;
    const r = await this.change<{ how: Sent; m?: NearMessage }>(peer, async (c) => {
      const phones = c.on ? live(c, this.now()) : [];
      if (!phones.length) return { value: { how: 'no-keys' }, keep: false };
      const notes: string[][] = [];
      for (const s of phones) {
        const n = await this.close(s, (top) => `m1|${id}|${at.toString(36)}|${top}|${what}`);
        if (n) notes.push(n);
      }
      if (!notes.length) return { value: { how: 'too-many' }, keep: false };
      const m: NearMessage = { id, peer: c.peer, mine: true, text: what, at, state: 'waiting', notes, ...(o.chat ? { chat: o.chat } : {}) };
      return { value: { how: 'sent', m }, messages: [m] };
    });
    // Kept with its key spent before it leaves: closing the app here loses nothing, and no key is used twice.
    if (r.m) this.hand(r.m);
    this.tell();
    return r.how;
  }
  /** Closes a text for one phone, or null when too many are on their way to it. */
  private async close(s: Session, what: (top: string) => string): Promise<string[] | null> {
    const n = loadNotes(s.notes), t = what(n.top.toString(36));
    if (n.out.at + Math.ceil(textBytes(t) / 252) - s.read > AHEAD) return null;
    const out = await seal(n, t);
    s.notes = saveNotes(n);
    return out.map(b64);
  }
  private hand(m: NearMessage): void { (m.notes ?? []).forEach((notes, i) => this.deps.bridge.post({ op: 'send', id: `${m.peer} ${m.at} ${m.id} ${i}`, notes, hours: MESSAGE_HOURS })); }

  // ── what the app says ──────────────────────────────────────────────────────

  private said(m: FromApp): void {
    if (m.op === 'state') {
      const { op: _op, ...s } = m, back = !this.here || (s.on && !this.state.on);
      this.here = true;
      this.state = s;
      this.tell();
      if (back && s.on) this.queue(async () => { await this.publish(); await this.again(); });
    } else if (m.op === 'kept') this.queue(() => this.kept(m.id, m.ids, m.all));
    else this.queue(() => this.notes(m.items));
  }

  /** Messages the app never said it had, because the page or the app closed in between: the same notes, not new ones. */
  private async again(): Promise<void> {
    for (const c of await this.contacts()) for (const m of await this.thread(c.peer)) if (m.mine && m.state === 'waiting' && m.notes && this.now() - m.at < MESSAGE_HOURS * 3600_000) this.hand(m);
  }
  private async kept(id: string, ids: string[], whole: boolean): Promise<void> {
    const [peer, at, mid, part] = id.split(' ');
    if (!part || !whole) return; // the phone is full: again() tries later
    let deleted = false;
    await this.change(peer, async () => {
      const m = await loadMessage(this.account, peer, true, mid);
      deleted = !m;
      if (!m?.notes || m.state !== 'waiting' || m.at !== Number(at)) return { value: undefined, keep: false };
      const notes = m.notes.map((n, i) => (i === Number(part) ? [] : n));
      const next: NearMessage = { ...m, mesh: [...(m.mesh ?? []), ...ids], notes };
      if (notes.every((n) => !n.length)) delete next.notes;
      return { value: undefined, messages: [next] };
    });
    // Deleted while the app was taking it: it does not go out.
    if (deleted) this.deps.bridge.post({ op: 'drop', ids });
  }

  private async notes(items: Array<{ id: string; note: string }>): Promise<void> {
    const done: string[] = [], touched = new Set<string>(), receipts = new Map<string, { phone: string; made: number; ids: string[] }>();
    for (const it of items) {
      const note = unb64(it.note), hint = hintOf(note);
      const peer = this.marks.get(hint) ?? (await this.publish(), this.marks.get(hint));
      // Not of anybody any more: read already, or of a contact that was turned off.
      if (!peer) { done.push(it.id); continue; }
      // If it cannot be kept it is not taken from the app, which gives it again the next time.
      touched.add(peer);
      try { const r = await this.one(peer, note, hint); if (r) { const k = `${peer} ${r.made}`; receipts.set(k, { phone: peer, made: r.made, ids: [...(receipts.get(k)?.ids ?? []), r.id] }); } } catch (e) { console.warn('[Nearby] kept for later:', (e as Error)?.message); continue; }
      done.push(it.id);
    }
    for (const r of receipts.values()) for (let i = 0; i < r.ids.length; i += 4) await this.receipt(r.phone, r.made, r.ids.slice(i, i + 4));
    if (done.length) this.deps.bridge.post({ op: 'got', ids: done });
    if (touched.size) await this.publish([...touched]);
    this.tell();
  }

  /** Opens one. Returns the message to say thanks for, or null. */
  private async one(peer: string, note: Uint8Array, hint: string): Promise<{ id: string; made: number } | null> {
    const now = this.now();
    let show: Incoming | null = null, arrived: NearMessage[] = [];
    const thanks = await this.change<{ id: string; made: number } | null>(peer, async (c) => {
      show = null; arrived = [];
      const s = c.sessions.find((x) => x.notes.ahead.some((a) => a[1] === hint));
      if (!s) return { value: null, keep: false };
      const n = loadNotes(s.notes);
      let t: string | null;
      try { t = await open(n, note); } catch (e) { if (e instanceof NoteError) return { value: null, keep: false }; throw e; } // somebody changed it on the way
      s.notes = saveNotes(n);
      const m = t === null ? null : readInside(t);
      if (!m) return { value: null };
      s.read = Math.max(s.read, Math.min(m.top, n.out.at));
      if (m.kind === 'receipt') {
        arrived = (await Promise.all(m.ids.map((id) => loadMessage(this.account, peer, true, id)))).filter((x): x is NearMessage => x?.state === 'waiting');
        return { value: null, messages: arrived.map(({ notes: _n, mesh: _m, ...x }) => ({ ...x, state: 'delivered' as const })) };
      }
      if (await this.deps.blocked?.(peer)) return { value: null };
      if (await loadMessage(this.account, peer, false, m.id)) return { value: { id: m.id, made: s.made } };
      // Their clock may be wrong. Not after now, and not before it could have been on its way.
      const at = Math.min(now, Math.max(m.at, now - (MESSAGE_HOURS + 2) * 3600_000));
      show = { peer, inbox: c.inbox, id: m.id, text: m.text, at };
      return { value: { id: m.id, made: s.made }, messages: [{ id: m.id, peer: c.peer, mine: false, text: m.text, at, state: 'received' }] };
    });
    for (const m of arrived) { if (m.mesh?.length) this.deps.bridge.post({ op: 'drop', ids: m.mesh }); this.deps.delivered?.(peer, m.chat ?? m.id); }
    if (show) await Promise.resolve(this.deps.incoming?.(show)).catch((e) => console.warn('[Nearby] not in the chat yet:', (e as Error)?.message));
    return thanks;
  }
  private async receipt(peer: string, made: number, ids: string[]): Promise<void> {
    const notes = await this.change<string[] | null>(peer, async (c) => {
      const s = c.sessions.find((x) => x.made === made);
      const n = s ? await this.close(s, (top) => `a1|${top}|${ids.join('|')}`) : null;
      return { value: n, keep: !!n };
    });
    if (notes) this.deps.bridge.post({ op: 'send', id: 'receipt', notes, hours: RECEIPT_HOURS });
  }

  /** Tells the app which marks are of notes for this person: whole the first time, and then only the new ones. */
  private async publish(only?: string[]): Promise<void> {
    if (!only) this.marksOf.clear();
    for (const c of only ? await Promise.all(only.map((p) => loadContact(this.account, p))) : await this.contacts()) {
      this.marksOf.set(c.peer, c.on ? c.sessions.flatMap((s) => s.notes.ahead.map((a) => a[1])) : []);
    }
    const before = this.marks, next = new Map<string, string>();
    for (const [peer, list] of this.marksOf) for (const h of list) next.set(h, peer);
    this.marks = next;
    if (!this.state.on) { this.published = false; return; }
    const whole = !only || !this.published;
    const list = whole ? [...next.keys()] : [...next.keys()].filter((h) => !before.has(h));
    if (!whole && !list.length) return;
    this.published = true;
    for (let i = 0; i === 0 || i < list.length; i += MARKS_AT_ONCE) {
      const part = list.slice(i, i + MARKS_AT_ONCE);
      const bytes = new Uint8Array(part.length * 8);
      part.forEach((h, k) => { for (let j = 0; j < 8; j++) bytes[k * 8 + j] = parseInt(h.slice(j * 2, j * 2 + 2), 16); });
      this.deps.bridge.post({ op: 'want', first: i === 0, last: i + MARKS_AT_ONCE >= list.length, add: !whole, marks: b64(bytes) });
    }
  }
  private published = false;
}

/** The newest keys for each phone of the other person, newest first. */
export function live(c: Contact, now: number): Session[] {
  const out: Session[] = [];
  for (const s of [...c.sessions].sort((a, b) => b.made - a.made)) if (now - s.made < RENEW_MS * 4 && !out.some((x) => x.phone === s.phone)) out.push(s);
  return out.slice(0, MAX_PHONES);
}
