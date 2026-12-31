/**
 * lib/chat/optimistic-send.ts
 *
 * A sent message shows in the chat at once, with what is really happening to it:
 *
 *   sending  → shown the moment Send is tapped (same tick, no network wait), clock icon
 *   sent     → XMTP returned the message id (lib/xmtp/client.ts sendMessage), one tick
 *   failed   → "Not sent"
 *
 * The composer is never blocked while a message is on its way: sends go through one queue, in
 * the order they were typed, so a second message does not wait for the first to be confirmed
 * before it appears, and never overtakes it on the network. Nothing here changes what is sent or
 * how (MLS and the XMTP SDK are untouched); it only decides what the chat shows meanwhile.
 */

import { toMs } from '@/lib/chat/cleared-chats';

export type SendStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'scheduled';

export interface OptimisticMessage {
  id: string;
  /**
   * Render key that never changes: the optimistic id, kept when the message takes its real id.
   * The list keys bubbles by it, so confirming a message never remounts (and re-animates) it.
   */
  clientKey?: string;
  senderInboxId: string;
  content: string;
  burnAtNs?: number;
  sentAtNs: number;
  conversationId: string;
  status: SendStatus;
  failed?: boolean;
  error?: string;
}

let seq = 0;

/** Unique even for two messages sent in the same millisecond. */
export function newOptimisticId(now = Date.now()): string {
  seq = (seq + 1) % 1_000_000;
  return `optimistic-${now}-${seq}`;
}

export function isOptimisticId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith('optimistic-');
}

export function optimisticMessage(input: Omit<OptimisticMessage, 'status' | 'sentAtNs'> & { sentAtNs?: number }): OptimisticMessage {
  return { ...input, clientKey: input.id, sentAtNs: input.sentAtNs ?? Date.now(), status: 'sending' };
}

/** Appends without re-sorting the whole list: a new message is almost always the newest. */
export function insertOptimistic<T extends { sentAtNs: number }>(prev: T[], msg: T): T[] {
  const last = prev[prev.length - 1];
  if (!last || last.sentAtNs <= msg.sentAtNs) return [...prev, msg];
  return [...prev, msg].sort((a, b) => a.sentAtNs - b.sentAtNs);
}

/**
 * The network accepted the message: the optimistic copy takes its real id and turns "sent".
 * If the stream already delivered the real message, the copy is dropped instead (no duplicate).
 */
export function confirmOptimistic<T extends { id: string; status?: string }>(prev: T[], optimisticId: string, realId: string): T[] {
  if (prev.some((m) => m.id === realId)) {
    // The real copy is already listed: it takes over the optimistic one's render key and place.
    const opt = prev.find((m) => m.id === optimisticId);
    const rest = prev.filter((m) => m.id !== optimisticId);
    return opt ? rest.map((m) => (m.id === realId ? (adoptOptimistic(opt as any, m as any) as T) : m)) : rest;
  }
  return prev.map((m) => (m.id === optimisticId ? { ...m, id: realId, status: m.status && m.status !== 'sending' ? m.status : 'sent' } : m));
}

export function failOptimistic<T extends { id: string }>(prev: T[], optimisticId: string, error: string): T[] {
  return prev.map((m) => (m.id === optimisticId ? { ...m, failed: true, error } : m));
}

/** What the tick next to one of our messages means, for screen readers and its tooltip. */
export function sendStatusLabel(status: string | undefined, opts: { failed?: boolean; readReceipts?: boolean } = {}): string {
  if (opts.failed) return 'Not sent';
  if (status === 'sending') return 'Sending';
  if (status === 'scheduled') return 'Scheduled';
  if (status === 'read' && opts.readReceipts !== false) return 'Read';
  if (status === 'delivered') return 'Delivered';
  return 'Sent';
}

/**
 * Runs sends one after the other, in the order they were queued. A failed send does not stop
 * the ones behind it. Returns the task's own result (or its error) to the caller.
 */
export function createSendQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      pending++;
      const result = tail.then(task, task);
      tail = result.then(
        () => { pending--; },
        () => { pending--; },
      );
      return result;
    },
    get pending() {
      return pending;
    },
  };
}

/** The key a message is rendered under: stable from the optimistic insert to the confirmed copy. */
export function renderKey(m: { id: string; clientKey?: string }): string {
  return m.clientKey ?? m.id;
}

const STATUS_RANK: Record<string, number> = { scheduled: 0, sending: 1, sent: 2, delivered: 3, read: 4 };

/** Status only moves forward (sent → delivered → read): a late "delivered" never undoes "read". */
export function strongerStatus(a: string | undefined, b: string | undefined): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return (STATUS_RANK[b] ?? -1) > (STATUS_RANK[a] ?? -1) ? b : a;
}

/**
 * The marks that the history gives to messages that were already on the screen. This device keeps a message as it was when it
 * was sent, so without this a chat that opens again shows one tick on what the other person had already read.
 * And their time, which is that of the network: one that waited to go out was kept with the time at which it was written.
 * Gives the same list back when nothing changes, so that React draws nothing.
 */
export function withMarksOf<T extends { id: string; status?: string; sentAtNs?: number }>(shown: T[], history: ReadonlyArray<{ id: string; status?: string; sentAtNs?: number }>): T[] {
  const known = new Map(history.map((m) => [m.id, m]));
  let changed = false;
  const out = shown.map((m) => {
    const h = known.get(m.id);
    const status = h?.status === 'read' || h?.status === 'delivered' ? strongerStatus(m.status, h.status) : m.status;
    const sentAtNs = h?.sentAtNs || m.sentAtNs;
    if (status === m.status && sentAtNs === m.sentAtNs) return m;
    changed = true;
    return { ...m, status, sentAtNs };
  });
  return changed ? out.sort((a, b) => (a.sentAtNs ?? 0) - (b.sentAtNs ?? 0)) : shown;
}

/**
 * The confirmed copy of a message that was shown optimistically: keeps the optimistic render key and
 * the further status, so the bubble never remounts. It takes the time of the network.
 *
 * D07 (18 Dec 2026): with a phone clock minutes off, the local time was kept for good: your messages
 * sat out of order against the replies, and showed another time on your other devices. Until 30 Dec
 * 2026 it still was within a minute, and a quick exchange changed its order when it was opened again.
 */
export function adoptOptimistic<T extends { id: string; clientKey?: string; sentAtNs: number; status?: string }>(optimistic: T, confirmed: T): T {
  return {
    ...confirmed,
    clientKey: optimistic.clientKey ?? optimistic.id,
    sentAtNs: toMs(confirmed.sentAtNs) || optimistic.sentAtNs,
    status: strongerStatus(strongerStatus(optimistic.status === 'sending' ? undefined : optimistic.status, confirmed.status), 'sent'),
  } as T;
}

export interface IncomingReconcileOptions {
  /** True when the incoming message was authored by the local user (`senderInboxId === selfInboxId`). */
  isOwnMessage: boolean;
  /** Optimistic id looked up by `optimisticContentMap`, if still present. */
  knownOptimisticId?: string;
  /** Prefix of temporary optimistic ids (`'optimistic-'` in chat, `'local-'` in communities). */
  optimisticPrefix?: string;
  /** Transform applied to the confirmed record when adopting an optimistic twin (e.g. applyEarlyReceipt). */
  onAdopt?: <T>(msg: T) => T;
}

/**
 * Matches an in-flight optimistic placeholder for the same conversation and content.
 *
 * D06 (18 Dec 2026): a bubble marked "Not sent" is never matched. Sending the same text again used
 * to confirm the failed bubble (with its old time) and drop the new one. Among several in flight
 * with the same text, the oldest is matched: echoes arrive in the order the sends were queued.
 */
export function findMatchingOptimisticIndex<T extends { id: string; conversationId?: string; content?: unknown; failed?: boolean }>(
  list: readonly T[],
  incoming: { conversationId?: string; content?: unknown },
  opts: IncomingReconcileOptions,
): number {
  const prefix = opts.optimisticPrefix ?? 'optimistic-';
  const convLower = typeof incoming.conversationId === 'string' ? incoming.conversationId.toLowerCase() : '';
  const sameConv = (m: T) => !convLower || !m.conversationId || String(m.conversationId).toLowerCase() === convLower;
  const inFlight = (m: T) => m.failed !== true;

  if (opts.knownOptimisticId) {
    const idx = list.findIndex((m) => m.id === opts.knownOptimisticId && sameConv(m) && inFlight(m));
    if (idx !== -1) return idx;
  }

  const content = typeof incoming.content === 'string' ? incoming.content : undefined;
  if (content !== undefined) {
    const exactIdx = list.findIndex(
      (m) => typeof m.id === 'string' && m.id.startsWith(prefix) && sameConv(m) && inFlight(m) && m.content === content,
    );
    if (exactIdx !== -1) return exactIdx;

    const burnIdx = list.findIndex(
      (m) =>
        typeof m.id === 'string' &&
        m.id.startsWith(prefix) &&
        sameConv(m) &&
        inFlight(m) &&
        typeof m.content === 'string' &&
        m.content.startsWith('__BURN_') &&
        m.content.endsWith('__::' + content),
    );
    if (burnIdx !== -1) return burnIdx;
  }

  return -1;
}

type Reconcilable = { id: string; clientKey?: string; conversationId?: string; content?: unknown; sentAtNs: number; status?: string; failed?: boolean };
const byTime = (a: { sentAtNs: number }, b: { sentAtNs: number }) => a.sentAtNs - b.sentAtNs;

/** Ours that were written after the one at `i` and are still on their way stay below it: sends in a row never change places. */
function keepWaitingBelow<T extends Reconcilable>(list: T[], i: number): void {
  let at = toMs(list[i].sentAtNs);
  for (let j = i + 1; j < list.length; j++) if (isOptimisticId(list[j].id) && !list[j].failed && list[j].sentAtNs <= at) list[j] = { ...list[j], sentAtNs: ++at };
}

/** The message `id`, just confirmed, with the time at which the network took it (ms), as every other device shows it. */
export function atNetworkTime<T extends Reconcilable>(list: T[], id: string, at: number): T[] {
  const i = list.findIndex((m) => m.id === id);
  if (i < 0) return list;
  const next = [...list];
  next[i] = { ...next[i], sentAtNs: at };
  keepWaitingBelow(next, i);
  return next.sort(byTime);
}

/** Puts `incoming` into `list` in place (adopting its optimistic twin when it is ours); no sort. */
function placeInto<T extends Reconcilable>(list: T[], ids: Set<string>, incoming: T, opts: IncomingReconcileOptions): void {
  if (ids.has(incoming.id)) return;
  ids.add(incoming.id);
  const finish = opts.onAdopt ?? ((x: T) => x);
  if (opts.isOwnMessage) {
    const idx = findMatchingOptimisticIndex(list, incoming, opts);
    if (idx !== -1) {
      list[idx] = finish(adoptOptimistic(list[idx], incoming));
      keepWaitingBelow(list, idx);
      return;
    }
  }
  list.push(incoming);
}

/**
 * Reconciles a single confirmed/streamed message into `prev`:
 * - only takes its time if `incoming.id` is already present and it is ours,
 * - swaps a matching optimistic twin in place when `isOwnMessage` is true (never duplicating),
 * - otherwise inserts in timestamp order.
 */
export function reconcileIncomingMessage<T extends Reconcilable>(prev: T[], incoming: T, opts: IncomingReconcileOptions): T[] {
  const shown = prev.find((m) => m.id === incoming.id);
  // Our own engine gives a message of ours twice: with this device's time while it waits to go out, and with the server's once it
  // is there. The second only brings the time, and it is the one that the list and the other devices show.
  if (shown) return opts.isOwnMessage && toMs(incoming.sentAtNs) && toMs(incoming.sentAtNs) !== toMs(shown.sentAtNs) ? atNetworkTime(prev, incoming.id, toMs(incoming.sentAtNs)) : prev;
  const next = [...prev];
  placeInto(next, new Set(prev.map((m) => m.id)), incoming, opts);
  return next.sort(byTime);
}

/**
 * Reconciles a batch of confirmed/polled messages into `prev`:
 * deduplicates existing ids AND atomically replaces matching optimistic twins authored by self.
 *
 * D08 (18 Dec 2026): every message is placed first and the list is sorted once. It used to be
 * sorted once per message: 500 history messages on a thread of 5,000 were 500 full sorts.
 */
export function reconcileIncomingBatch<T extends Reconcilable & { senderInboxId?: string }>(
  prev: T[],
  incomingList: readonly T[],
  opts: { selfInboxId?: string; optimisticPrefix?: string; onAdopt?: (msg: any) => any } = {},
): T[] {
  const ids = new Set(prev.map((m) => m.id));
  const newItems = incomingList.filter((m) => m?.id && !ids.has(m.id));
  if (newItems.length === 0) return prev;

  const selfLower = (opts.selfInboxId ?? '').toLowerCase();
  const cur = [...prev];
  for (const item of newItems) {
    const senderLower = String(item.senderInboxId ?? '').toLowerCase();
    placeInto(cur, ids, item, {
      isOwnMessage: !!selfLower && senderLower === selfLower,
      optimisticPrefix: opts.optimisticPrefix,
      onAdopt: opts.onAdopt,
    });
  }
  return cur.sort(byTime);
}
