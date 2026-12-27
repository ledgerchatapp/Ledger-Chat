/**
 * Where the group-call signals heard on this device go (designs 163 and 172). LedgerChatV2's message
 * stream hands each one here (hearGroupCallPost) and skips it: it is never a bubble, a preview or a
 * notification. From here it reaches the call in progress (GroupCallHost) and the «Call in progress ·
 * Join» line of that group's chat (useOngoingGroupCall). A group's history, read when it opens, feeds
 * the same line (hearGroupCallHistory), so a call that began while the app was closed still shows.
 *
 * Memory only: nothing is stored, nothing is sent.
 */
import { noteOngoing, ongoingNow, parseGroupCallSignal, type GroupCallSignal, type OngoingCall } from './group-call';

type Listener = (groupId: string, sig: GroupCallSignal) => void;

const ongoing = new Map<string, OngoingCall>();
const listeners = new Set<Listener>();
const watchers = new Set<() => void>();
let version = 0;

const changed = () => {
  version++;
  for (const w of watchers) w();
};

/** One post of a group, live. Returns whether it was a group-call signal (then the caller skips it). */
export function hearGroupCallPost(groupId: string, senderInboxId: unknown, content: unknown, sentAt: number): boolean {
  const sig = parseGroupCallSignal(content, senderInboxId);
  if (!sig) return false;
  const id = groupId.toLowerCase();
  note(id, sig, sentAt);
  for (const l of listeners) l(id, sig);
  return true;
}

/**
 * A group's history (oldest first or not: it is sorted here). Only the call line learns from it: old
 * offers and joins are never replayed into a call.
 */
export function hearGroupCallHistory(groupId: string, posts: ReadonlyArray<{ senderInboxId?: unknown; content?: unknown; sentAt: number }>): void {
  const id = groupId.toLowerCase();
  const sorted = [...posts].filter((p) => Number.isFinite(p.sentAt)).sort((a, b) => a.sentAt - b.sentAt);
  let any = false;
  for (const p of sorted) {
    const sig = parseGroupCallSignal(p.content, p.senderInboxId);
    if (!sig) continue;
    const before = ongoing.get(id) ?? null;
    if (before && before.lastAt >= p.sentAt && before.call === sig.call) continue; // heard live already
    any = note(id, sig, p.sentAt, false) || any;
  }
  if (any) changed();
}

function note(id: string, sig: GroupCallSignal, sentAt: number, announce = true): boolean {
  const before = ongoing.get(id) ?? null;
  const next = noteOngoing(before, sig, sentAt);
  if (next === before) return false;
  if (next) ongoing.set(id, next);
  else ongoing.delete(id);
  if (announce) changed();
  return true;
}

/** The call going on in a group now, or null. */
export const ongoingGroupCall = (groupId: string, now: number = Date.now()): OngoingCall | null =>
  ongoingNow(ongoing.get(groupId.toLowerCase()) ?? null, now);

export function onGroupCallSignal(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** For useSyncExternalStore. */
export function watchGroupCalls(w: () => void): () => void {
  watchers.add(w);
  return () => { watchers.delete(w); };
}
export const groupCallsVersion = () => version;

let local: string | null = null;
/** The group whose call this device is in (GroupCallHost), or null. */
export const localGroupCall = () => local;
export function setLocalGroupCall(groupId: string | null) {
  const next = groupId ? groupId.toLowerCase() : null;
  if (next === local) return;
  local = next;
  changed();
}

/** Tests only. */
export function resetGroupCallBus() {
  local = null;
  ongoing.clear();
  listeners.clear();
  watchers.clear();
  version = 0;
}
