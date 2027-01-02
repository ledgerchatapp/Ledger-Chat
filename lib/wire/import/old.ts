/**
 * lib/wire/import/old.ts: the history that the old SDK (XMTP browser SDK 5.2) left in this browser, in the words of our engine.
 *
 * It only reads, a few hundred messages at a time, and from where it was left. What it gives goes to the engine as it comes
 * (engine/crates/wire-core/src/old.rs): nothing here decides what a conversation is called in our network.
 *
 * What comes: private chats and groups, with their people, names and hours; every text, with the name that it had, because
 * others answer to it by that name; what was written and never left; and who was accepted or blocked. What does not come, and
 * is counted: notices of the old network ("somebody was added"), and messages that were to disappear.
 *
 * The tables and the numbers are those of `@xmtp/wasm-bindings` 1.6.6. scripts/wire/old-history.mjs compares this with what
 * the old SDK itself reads.
 */
import { wireAccount } from '../account';
import { toHex } from '../core';
import { DamagedError, type Row, type Sqlite, type Value } from './sqlite';

export interface OldPerson { account: string; address: string }
export interface OldChat {
  was: string; peer?: string; owner?: string; people: string[]; name: string; description: string; image: string;
  /** Milliseconds. */
  born: number; inside: boolean;
}
export interface OldMessage { was: string; id: string; account: string; device: string; ns: string; gone: boolean; text: string }
export interface OldConsent { kind: 'c' | 'i'; id: string; state: 1 | 2; at: number }
export interface OldCounts { texts: number; notices: number; vanishing: number; others: number }

const MANY = 200;
const MUCH = 400_000;

// ---- The few pieces of protobuf that are needed -----------------------------------------------------------------------------

interface Field { n: number; int?: number; bytes?: Uint8Array }
/** The fields of a protobuf message. Null if it is not one. */
function fields(b: Uint8Array): Field[] | null {
  const out: Field[] = [];
  let at = 0;
  const number = (): number => {
    let v = 0;
    for (let shift = 0; shift < 70; shift += 7) {
      const x = b[at++];
      if (x === undefined) return NaN;
      v += (x & 0x7f) * 2 ** shift;
      if (x < 0x80) return v;
    }
    return NaN;
  };
  while (at < b.length) {
    const tag = number(), n = Math.floor(tag / 8), kind = tag % 8;
    if (!(n > 0)) return null;
    if (kind === 0) {
      const int = number();
      if (Number.isNaN(int)) return null;
      out.push({ n, int });
    } else {
      const length = kind === 2 ? number() : kind === 1 ? 8 : kind === 5 ? 4 : NaN;
      if (!(at + length <= b.length)) return null;
      out.push({ n, bytes: b.subarray(at, at + length) });
      at += length;
    }
  }
  return out;
}
const utf8 = new TextDecoder();
const text = (b: Uint8Array | undefined): string => (b ? utf8.decode(b) : '');
const all = (f: Field[], n: number): Uint8Array[] => f.filter((x) => x.n === n && x.bytes).map((x) => x.bytes!);
const INBOX = /^[0-9a-f]{64}$/;

/** The text of a message, or what else it is. */
function contentOf(b: Uint8Array): { text: string } | null {
  const f = fields(b);
  const type = f && fields(all(f, 1)[0] ?? new Uint8Array());
  if (!f || !type || text(all(type, 1)[0]) !== 'xmtp.org' || text(all(type, 2)[0]) !== 'text') return null;
  if (f.some((x) => x.n === 5)) return null; // compressed: this app never did it
  return { text: text(all(f, 4)[0]) };
}

interface GroupState { people: string[]; owners: string[]; name: string; description: string; image: string }
/** What the state of a group says of it: three extensions of XMTP, each with its number, its length and its protobuf. */
function stateOf(b: Uint8Array): GroupState | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const extension = (id: number): Field[] | null => {
    // Written as [7: not one of the standard][its number][its length in eight bytes]. The lists of what the group understands
    // name the same numbers, but no length follows there that leads to a protobuf.
    for (let at = 0; at + 14 <= b.length; at++) {
      if (view.getUint32(at, true) !== 7 || view.getUint16(at + 4, true) !== id || view.getUint32(at + 10, true) !== 0) continue;
      const length = view.getUint32(at + 6, true);
      const f = at + 14 + length <= b.length ? fields(b.subarray(at + 14, at + 14 + length)) : null;
      if (f?.length) return f;
    }
    return null;
  };
  const about = extension(0xff00), people = extension(0xff01);
  if (!about) return null;
  const pair = (x: Uint8Array): [string, Uint8Array | undefined] => { const f = fields(x) ?? []; return [text(all(f, 1)[0]), all(f, 2)[0]]; };
  const texts = new Map(all(about, 1).map(pair).map(([k, v]) => [k, text(v)] as const));
  const inboxes = (n: number) => all(about, n).flatMap((x) => all(fields(x) ?? [], 1).map(text)).filter((x) => INBOX.test(x));
  return {
    people: all(people ?? [], 1).map((x) => pair(x)[0]).filter((x) => INBOX.test(x)),
    owners: inboxes(3),
    name: texts.get('group_name') ?? '',
    description: texts.get('description') ?? '',
    image: texts.get('group_image_url_square') ?? '',
  };
}

// ---- The database -------------------------------------------------------------------------------------------------------------

const hex = (v: Value): string => (v instanceof Uint8Array ? toHex(v) : '');
const ms = (ns: Value): number => (typeof ns === 'bigint' ? Number(ns / 1_000_000n) : typeof ns === 'number' ? Math.floor(ns / 1e6) : 0);

export class OldHistory {
  /** The account of each inbox: nearly always the same number. */
  private readonly accounts = new Map<string, string>();
  readonly people: OldPerson[] = [];
  readonly chats: OldChat[] = [];
  readonly consents: OldConsent[] = [];
  readonly counts: OldCounts = { texts: 0, notices: 0, vanishing: 0, others: 0 };

  /** Null if the file is of somebody else, or has no history. */
  static of(db: Sqlite, me: string): OldHistory | null {
    if (!db.has('groups') || !db.has('group_messages')) return null;
    const h = new OldHistory(db);
    const [identity] = db.rows('identity');
    const inbox = String(identity?.inbox_id ?? '');
    return h.account(inbox) === me ? h.read(inbox) : null;
  }
  private constructor(private readonly db: Sqlite) {
    for (const r of db.rows('association_state')) {
      if (typeof r.inbox_id !== 'string' || !INBOX.test(r.inbox_id) || !(r.state instanceof Uint8Array)) continue;
      // The addresses that an inbox names. The one that gave it its name proves itself.
      const named = [...new Set(utf8.decode(r.state).match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) ?? [])];
      const address = named.find((a) => wireAccount(a) === r.inbox_id) ?? named[0];
      const account = address && wireAccount(address);
      if (account && !this.accounts.has(r.inbox_id)) {
        this.accounts.set(r.inbox_id, account);
        this.people.push({ account, address: address.toLowerCase() });
      }
    }
  }
  private account(inbox: string): string { return this.accounts.get(inbox) ?? inbox; }

  private read(me: string): this {
    const states = new Map<string, GroupState>(), out = new Set<string>();
    for (const r of this.db.rows('openmls_key_value')) {
      if (!(r.key_bytes instanceof Uint8Array) || !(r.value_bytes instanceof Uint8Array)) continue;
      const id = (label: string): string | null => {
        const b = r.key_bytes as Uint8Array, at = label.length * 2;
        return text(b.subarray(0, at)) === label + label && b[at] === 16 ? toHex(b.subarray(at + 8, at + 24)) : null;
      };
      const about = id('GroupContext');
      const state = about && stateOf(r.value_bytes);
      if (about && state) states.set(about, state);
      // 2: this device was taken out.
      const of = id('GroupState');
      if (of && r.value_bytes[0] === 2) out.add(of);
    }
    for (const r of this.db.rows('groups')) {
      const was = hex(r.id);
      // 1: a group. 2: a private chat. 3 is how the devices of a person talked to each other.
      if (was.length !== 32 || (r.conversation_type !== 1 && r.conversation_type !== 2)) continue;
      const state = states.get(was);
      const pair = typeof r.dm_id === 'string' ? r.dm_id.split(':').slice(1) : [];
      const other = r.conversation_type === 2 ? pair.find((x) => x !== me) : undefined;
      if (r.conversation_type === 2 && !(other && INBOX.test(other))) continue;
      const people = [...new Set((state?.people ?? []).map((x) => this.account(x)))];
      // The first of its owners who is still in it. All the members read the same list, so all choose the same one.
      const owner = state?.owners.find((x) => state.people.includes(x));
      this.chats.push({
        was,
        ...(other ? { peer: this.account(other) } : owner ? { owner: this.account(owner) } : {}),
        people, name: state?.name ?? '', description: state?.description ?? '', image: state?.image ?? '',
        born: ms(r.created_at_ns),
        // 2: an invitation that was refused. The others are of somebody who is in it, whether or not they accepted it.
        inside: !out.has(was) && r.membership_state !== 2 && (!!other || !!state?.people.includes(me)),
      });
    }
    for (const r of this.db.rows('consent_records')) {
      const [kind, id] = [r.entity_type === 1 ? 'c' as const : r.entity_type === 2 ? 'i' as const : null, String(r.entity ?? '').toLowerCase()];
      if (!kind || (r.state !== 1 && r.state !== 2)) continue;
      this.consents.push({ kind, id: kind === 'i' ? this.account(id) : id, state: r.state, at: ms(r.consented_at_ns) });
    }
    return this;
  }

  /** The name of the message in a row. Null if there is no such row. */
  idOf(row: number): string | null {
    for (const r of this.db.rows('group_messages', row - 1)) return r.rowid === row ? hex(r.id) : null;
    return null;
  }

  /** The texts after a row, some at a time, each time with the last row that was looked at and the name of what is in it. */
  *messages(after: number, now = Date.now()): Generator<{ messages: OldMessage[]; row: number; last?: string }> {
    let some: OldMessage[] = [], size = 0, row = after, last: string | undefined;
    for (const r of this.db.rows('group_messages', after)) {
      [row, last] = [r.rowid, hex(r.id)];
      const m = this.message(r, now);
      if (m) { some.push(m); size += m.text.length; }
      if (some.length >= MANY || size >= MUCH) { yield { messages: some, row, last }; some = []; size = 0; }
    }
    yield { messages: some, row, last };
  }
  private message(r: Row, now: number): OldMessage | null {
    if (r.kind !== 1) { this.counts.notices++; return null; }
    if (r.expire_at_ns !== null) { this.counts.vanishing++; return null; }
    const content = r.decrypted_message_bytes instanceof Uint8Array ? contentOf(r.decrypted_message_bytes) : null;
    const [id, was, inbox] = [hex(r.id), hex(r.group_id), String(r.sender_inbox_id ?? '')];
    if (!content || id.length !== 64 || was.length !== 32 || !INBOX.test(inbox)) { this.counts.others++; return null; }
    this.counts.texts++;
    // An hour that cannot be is not left to put a message above all the others for ever.
    const ns = typeof r.sent_at_ns === 'bigint' || typeof r.sent_at_ns === 'number' ? BigInt(r.sent_at_ns) : 0n;
    const latest = BigInt(now) * 1_000_000n;
    return { was, id, account: this.account(inbox), device: hex(r.sender_installation_id), ns: String(ns < 0n ? 0n : ns > latest ? latest : ns), gone: r.delivery_status === 2, text: content.text };
  }
}
export { DamagedError };
