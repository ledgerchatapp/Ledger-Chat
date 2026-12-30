/**
 * lib/chat/burn.ts: when a message that disappears goes (30 Dec 2026, the operator's decision).
 *
 * The time counts from when it is read. It used to count from when it was sent, so whoever opened the chat later than
 * that never saw the message. Each device counts by itself: what you write goes that long after you send it, and what you
 * receive, that long after it was in front of you. A person's devices tell each other what was read (`burnread:<peer>` in
 * lib/sync/lww.ts), so that a message read on the phone does not wait on the computer.
 *
 * What has not been read has a date that no message reaches: WAITING plus its seconds. So it is a message that disappears
 * for everything that asks only that (the list of chats, notices, links), and it is never over.
 */

/** Year 3237, in milliseconds. Below 1e14, from which the chat takes a time for nanoseconds. */
const WAITING = 4e13;
/** The longest that Settings offers, a year. A message may ask for more, and a date has to stay a date. */
const LONGEST_S = 31_536_000;
/** How many readings a device remembers. It has to: the message network gives the message again each time the chat is loaded. */
export const REMEMBERED = 3_000;
/** How many of the last ones of a chat a person's devices tell each other. */
export const TOLD = 40;

export const waitsToBeRead = (at: unknown): at is number => typeof at === 'number' && at >= WAITING;
export const secondsOnceRead = (at: number): number => at - WAITING;
/** The date of one that has just arrived and nobody has read. */
export const onceRead = (seconds: number): number => WAITING + Math.min(seconds, LONGEST_S);
/** It is over: it is not shown, and its text does not stay on this device. */
export const isOver = (at: unknown, now: number): boolean => typeof at === 'number' && at > 0 && at <= now;

/**
 * The seconds of a message and its text, without the wrapper. Null when it does not disappear. A message of an older version may
 * have two wrappers, the chat's and its own: the shortest counts.
 */
export function burnOf(content: string): { seconds: number; body: string } | null {
  let at = 0, seconds = 0;
  while (content.startsWith('__BURN_', at)) {
    const end = content.indexOf('__::', at);
    if (end < 0) break;
    const n = Number.parseInt(content.slice(at + 7, end), 10);
    if (n > 0) seconds = Math.min(seconds || LONGEST_S, n);
    at = end + 4;
  }
  return at ? { seconds, body: content.slice(at) } : null;
}

type Kv = Pick<Storage, 'getItem' | 'setItem'>;
/** Enough to tell them apart, and a quarter of the room. */
const short = (id: string) => id.slice(0, 16);

/** When the messages that disappear were read by this account, as far as this device knows. */
export class BurnClock {
  private read = new Map<string, number>();
  /** What was sent before this and is not in `read` counts from when it was sent: it is from before this device counted, or it was read long ago. */
  private floor: number;
  private readonly key: string;
  constructor(private readonly kv: Kv | undefined, owner: string, now = Date.now()) {
    this.key = `hl_burn_read_${owner.toLowerCase()}`;
    this.floor = now;
    try {
      const kept = JSON.parse(kv?.getItem(this.key) ?? 'null') as { floor?: unknown; read?: unknown } | null;
      if (typeof kept?.floor === 'number' && Array.isArray(kept.read)) {
        this.floor = kept.floor;
        this.read = new Map(kept.read.filter((r): r is [string, number] => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'number'));
        return;
      }
    } catch { /* unreadable: it starts again, and what came before counts from when it was sent */ }
    this.keep();
  }
  private keep(): void {
    if (this.read.size > REMEMBERED) {
      const old = [...this.read].sort((a, b) => a[1] - b[1]).slice(0, this.read.size - REMEMBERED + 500);
      for (const [id, at] of old) { this.read.delete(id); this.floor = Math.max(this.floor, at); }
    }
    try { this.kv?.setItem(this.key, JSON.stringify({ floor: this.floor, read: [...this.read] })); } catch { /* full or closed: remembered while the page is open */ }
  }

  private when(id: string, seconds: number, sentAt: number, mine: boolean): number {
    const from = mine ? sentAt : this.read.get(short(id)) ?? (sentAt <= this.floor ? sentAt : null);
    return from === null ? onceRead(seconds) : from + seconds * 1000;
  }
  /** A message as the network gives it: its text, and when it goes if it does. */
  open(id: unknown, content: string, sentAt: number, mine: boolean): { content: string; burnAtNs: number | undefined } {
    const b = burnOf(content);
    if (!b) return { content, burnAtNs: undefined };
    return { content: b.body, burnAtNs: b.seconds ? this.when(String(id), b.seconds, sentAt, mine) : undefined };
  }
  /** One that was kept on this device while it waited, and has been read since then, here or on another device. */
  settle<T extends { id?: unknown; burnAtNs?: unknown }>(m: T): T {
    if (!waitsToBeRead(m.burnAtNs)) return m;
    const from = this.read.get(short(String(m.id)));
    return from === undefined ? m : { ...m, burnAtNs: from + secondsOnceRead(m.burnAtNs) * 1000 };
  }
  /** It is in front of the person now. */
  seen(id: unknown, now = Date.now()): void {
    const k = short(String(id));
    if (this.read.has(k)) return;
    this.read.set(k, now);
    this.keep();
  }

  /** Its id changed: it had come nearby, and has now come by the network too (MOVED_EVENT). */
  moved(from: unknown, to: unknown): void {
    const at = this.read.get(short(String(from)));
    if (at !== undefined) this.seen(to, at);
  }

  /** What to tell the other devices about a chat, with one more: the last ones, `id:when`, the time in base 36. */
  static tell(before: unknown, id: unknown, now = Date.now()): string {
    const all = readingsOf(before).filter(([k]) => k !== short(String(id)));
    return [...all, [short(String(id)), now] as const].slice(-TOLD).map(([k, at]) => `${k}:${at.toString(36)}`).join(',');
  }
  /** What another device tells. The first time that it was read is the one that counts. True if there is something new. */
  hear(value: unknown, now = Date.now()): boolean {
    let fresh = false;
    for (const [k, at] of readingsOf(value)) {
      const when = Math.min(at, now); // a device with its clock ahead does not give a message more time
      const mine = this.read.get(k);
      if (mine !== undefined && mine <= when) continue;
      this.read.set(k, when);
      fresh = true;
    }
    if (fresh) this.keep();
    return fresh;
  }
}

/** `burnread:<peer>`: at most TOLD of `id:when`. lib/sync/lww.ts drops anything else. */
export const READINGS = /^[A-Za-z0-9_-]{4,16}:[0-9a-z]{6,10}(,[A-Za-z0-9_-]{4,16}:[0-9a-z]{6,10}){0,39}$/;
function readingsOf(value: unknown): Array<[string, number]> {
  if (typeof value !== 'string' || !READINGS.test(value)) return [];
  return value.split(',').map((x) => { const [k, at] = x.split(':'); return [k, Number.parseInt(at, 36)] as [string, number]; }).filter(([, at]) => at > 0);
}

/** After another device told what was read: what this one keeps of that chat goes with its time, or now if it is over. */
export async function settleStored(db: { getMessagesForConversation(id: string, limit: number): Promise<any[]>; saveMessages(all: any[]): Promise<unknown>; deleteMessages(ids: string[]): Promise<unknown> }, conversationId: string, clock: BurnClock, now = Date.now()): Promise<void> {
  try {
    const changed = (await db.getMessagesForConversation(conversationId, 200)).map((m) => [m, clock.settle(m)] as const).filter(([was, is]) => was !== is).map(([, is]) => is);
    const over = changed.filter((m) => isOver(m.burnAtNs, now)), left = changed.filter((m) => !isOver(m.burnAtNs, now));
    if (over.length) await db.deleteMessages(over.map((m) => String(m.id)));
    if (left.length) await db.saveMessages(left);
  } catch { /* it is settled when the chat is opened */ }
}
