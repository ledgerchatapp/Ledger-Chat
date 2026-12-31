/**
 * lib/chat/outbox.ts — sending what was written while offline (D20, D21, L25 of the 18 Dec 2026 prompt).
 *
 * The chat keeps a copy of each message typed offline (`ledger_outbox_<account>`) and sends it when the
 * network returns. The flush used to delete the whole list first and then send: a send that failed
 * was lost while the notice said "All waiting messages were sent". It also sent call signals hours
 * late (an offer rang the other person for a call long over), sent to contacts blocked since, and sent
 * a legacy entry without a recipient to whatever chat was open.
 *
 * Now each entry leaves the list only once it was sent; a failed one stays for the next try; call
 * signals and entries without a recipient are dropped unsent; entries for a blocked contact wait.
 *
 * 22 Dec 2026 (prompt v8, elements 22 and 23: no message lost or doubled when the app is killed):
 *  - Every message is parked here before it is handed to XMTP, not only the ones typed offline, and leaves
 *    once XMTP has published it. Killed in between, it is still here.
 *  - The list is sent when the app opens, not only on the browser's "online" event: a message written in
 *    the metro, with the app closed and opened again above ground, waited for an event that never came.
 *  - Before sending an entry from an earlier run, its conversation is checked for that same message, sent
 *    since: found, it is only published if it still has to be, never sent twice.
 *  - A message that already said "Not sent" and is over a day old is not sent on its own: it goes back to
 *    that chat as a draft, so nothing surprises anybody and nothing is lost.
 * Pure apart from the callbacks, so it is unit-tested.
 */

/** `sentAs`: the id that the message has in the engine, from the moment it was made. Out or not, it is that one and no other. */
export type OutboxItem = string | { peer?: string; content?: string; id?: string; at?: number; failedAt?: number; sentAs?: string };

export interface OutboxStore {
  read(): OutboxItem[];
  write(items: OutboxItem[]): void;
}

export interface FlushResult {
  sent: number;
  failed: number;
  /** Dropped unsent: call signals, entries without a recipient, unreadable entries. */
  dropped: number;
  /** Kept unsent: the recipient is blocked now. */
  held: number;
  /** Already sent by an earlier run: only taken off the list. */
  found?: number;
  /** Given back as a draft: it had failed on screen and is over a day old. */
  returned?: number;
}

/** A wallet address, or the id of a group (32 hex) or of an XMTP inbox (64 hex): what lib/xmtp/client.ts sendMessage takes. */
const RECIPIENT = /^(0x[0-9a-fA-F]{40}|[0-9a-fA-F]{32}|[0-9a-fA-F]{64})$/;
export const FAILED_TO_DRAFT_MS = 24 * 60 * 60 * 1000;

function sameItem(a: OutboxItem, b: OutboxItem): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (a.id || b.id) return a.id === b.id;
  return a.peer === b.peer && a.content === b.content;
}

/** Removes the first entry equal to `item` from the list as it is now (entries added meanwhile stay). */
function removeOne(store: OutboxStore, item: OutboxItem): void {
  const now = store.read();
  const i = now.findIndex((x) => sameItem(x, item));
  if (i === -1) return;
  now.splice(i, 1);
  store.write(now);
}

export function readOutbox(raw: string | null): OutboxItem[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' || (x && typeof x === 'object')) : [];
  } catch {
    return [];
  }
}

/** The account's list, in this browser. Storage blocked or full never stops a message from being sent. */
export function localOutbox(account: string): OutboxStore {
  const key = `ledger_outbox_${account.toLowerCase()}`;
  return {
    read: () => { try { return readOutbox(localStorage.getItem(key)); } catch { return []; } },
    write: (items) => { try { if (items.length) localStorage.setItem(key, JSON.stringify(items)); else localStorage.removeItem(key); } catch { /* storage blocked */ } },
  };
}

/** Entries this page is sending right now: the flush leaves them alone. */
const sending = new Set<string>();

/** Before a message is handed to XMTP. */
export function park(store: OutboxStore, e: { id: string; peer: string; content: string; at: number }): void {
  sending.add(e.id);
  store.write([...store.read().filter((x) => typeof x === 'string' || x.id !== e.id), e]);
}

/** XMTP published it, or the person deleted it. */
export function unpark(store: OutboxStore, id: string): void {
  sending.delete(id);
  const now = store.read();
  const rest = now.filter((x) => typeof x === 'string' || x.id !== id);
  if (rest.length !== now.length) store.write(rest);
}

/** It stays for the next try; `failedAt` when the chat already shows it as not sent. */
export function leaveParked(store: OutboxStore, id: string, failedAt?: number): void {
  sending.delete(id);
  if (failedAt) store.write(store.read().map((x) => (typeof x !== 'string' && x.id === id ? { ...x, failedAt } : x)));
}

/** Deleted by the person while they were being made: what comes out of it is taken back at once (regretted). */
const regrets = new Set<string>();

/**
 * The person deletes a message of theirs, and it may still be here (31 Dec 2026). One that was written with no network and deleted stayed in
 * this list, and went out when the network came back: the other person read what had been deleted.
 *  - 'never':  it had not begun to go out, and it does not.
 *  - 'going':  it is on its way this very moment. Whoever is sending it asks `regretted` when it is made, and deletes it for everyone.
 *  - an id:    it was made under that one and may be out. It has to be deleted for everyone.
 *  - null:     it is not here: it went out.
 */
export function takeBack(store: OutboxStore, id: string): 'never' | 'going' | { made: string } | null {
  const e = store.read().find((x): x is Exclude<OutboxItem, string> => typeof x !== 'string' && !!x.id && (x.id === id || x.sentAs === id));
  if (!e?.id) return null;
  if (!e.sentAs && sending.has(e.id)) { regrets.add(e.id); return 'going'; }
  unpark(store, e.id);
  return e.sentAs ? { made: e.sentAs } : 'never';
}

/** All that waits for somebody whose chat is cleared or deleted. */
export function takeBackAll(store: OutboxStore, peer: string): void {
  const to = peer.toLowerCase();
  for (const e of store.read()) if (typeof e !== 'string' && e.id && String(e.peer ?? '').toLowerCase() === to) takeBack(store, e.id);
}

/** Asked once, by whoever was sending it, when it is made. */
export const regretted = (id: string): boolean => regrets.delete(id);
/** Asked before it is made: while it waited for its turn it was deleted. */
export const isRegretted = (id: string): boolean => regrets.has(id);

/** What waits for this person and is in no history yet: it is shown when the chat is opened again, so that it can be deleted. */
export const waitingFor = (store: OutboxStore, peer: string): { id: string; content: string; at: number; failedAt?: number }[] =>
  store.read().flatMap((x) => (typeof x !== 'string' && x.id && x.content && x.at && !x.sentAs && String(x.peer ?? '').toLowerCase() === peer.toLowerCase()
    ? [{ id: x.id, content: x.content, at: x.at, ...(x.failedAt ? { failedAt: x.failedAt } : {}) }] : []));

/** The message was made: from now on the entry is found by its id, whatever the clocks say. */
export function madeAs(store: OutboxStore, id: string, sentAs: string): void {
  const now = store.read();
  if (now.some((x) => typeof x !== 'string' && x.id === id && x.sentAs !== sentAs)) store.write(now.map((x) => (typeof x !== 'string' && x.id === id ? { ...x, sentAs } : x)));
}
/** The ids that entries of this list have. */
export const takenIds = (items: readonly OutboxItem[]): string[] => items.flatMap((x) => (typeof x !== 'string' && x.sentAs ? [x.sentAs] : []));

export interface SentMessage { id?: unknown; senderInboxId?: unknown; content?: unknown; sentAtNs?: unknown }

/** This same text, written by us in this conversation since then. Each message found answers for one entry only. */
export function findSent(list: readonly SentMessage[], me: string, content: string, at: number, used: Set<string>): string | null {
  for (const m of list) {
    const id = String(m.id ?? '');
    if (!id || used.has(id) || String(m.senderInboxId ?? '') !== me || m.content !== content) continue;
    const ns = typeof m.sentAtNs === 'bigint' ? Number(m.sentAtNs / 1_000_000n) : Number(m.sentAtNs ?? 0) / 1e6;
    if (ns < at - 5_000) continue;
    used.add(id);
    return id;
  }
  return null;
}

/** The words of a message without the app's wrappers (reply, thread, disappearing), or '' when it is not plain text. */
export function draftTextOf(content: string): string {
  let t = content;
  while (/^__(BURN_\d+|THREAD__|REPLY__)/.test(t)) { const i = t.indexOf('__::'); if (i < 0) return ''; t = t.slice(i + 4); }
  return /^__[A-Z]|^\s*\{\s*"type"/.test(t) ? '' : t;
}

export async function flushOutbox(
  store: OutboxStore,
  deps: {
    send: (peer: string, content: string, id?: string) => Promise<unknown>;
    isBlocked: (peerLower: string) => boolean;
    /** Never sent late: call signals (lib/calls/signals.ts isCallSignalText). */
    isStale: (content: string) => boolean;
    pause?: () => Promise<void>;
    /** Whether an earlier run already sent it (findSent), publishing it if it still had to be. */
    alreadySent?: (peer: string, content: string, at: number, id: string, sentAs?: string) => Promise<boolean>;
    /** Takes the text back as a draft of that chat; false when it cannot (there is a draft already). */
    toDraft?: (peer: string, text: string) => boolean;
    now?: number;
  },
): Promise<FlushResult> {
  const out: FlushResult = { sent: 0, failed: 0, dropped: 0, held: 0 };
  const now = deps.now ?? Date.now();
  for (const item of store.read()) {
    if (typeof item !== 'string' && item.id && sending.has(item.id)) continue;
    const peer = typeof item === 'string' ? '' : String(item.peer || '');
    const content = typeof item === 'string' ? item : String(item.content || '');
    if (!content || !RECIPIENT.test(peer) || deps.isStale(content)) {
      removeOne(store, item);
      out.dropped++;
      continue;
    }
    if (deps.isBlocked(peer.toLowerCase())) {
      out.held++;
      continue;
    }
    const { id = '', at = 0, failedAt = 0 } = typeof item === 'string' ? {} : item;
    // As it is now: the message may have been made since the pass began.
    const live = id ? store.read().find((x) => typeof x !== 'string' && x.id === id) : item;
    if (!live) continue; // sent or deleted meanwhile
    const sentAs = typeof live === 'string' ? undefined : live.sentAs;
    if (id) sending.add(id);
    try {
      if (at && deps.alreadySent && (await deps.alreadySent(peer, content, at, id, sentAs))) {
        removeOne(store, item);
        out.found = (out.found ?? 0) + 1;
        continue;
      }
      if (failedAt && now - failedAt > FAILED_TO_DRAFT_MS) {
        const text = draftTextOf(content);
        if (text && deps.toDraft?.(peer, text)) { removeOne(store, item); out.returned = (out.returned ?? 0) + 1; }
        else out.held++;
        continue;
      }
      await deps.send(peer, content, id || undefined);
      removeOne(store, item);
      out.sent++;
    } catch {
      out.failed++;
    } finally {
      if (id) sending.delete(id);
    }
    if (deps.pause) await deps.pause();
  }
  return out;
}
