/**
 * lib/push/wake/theirs.ts: the tokens that other people gave this account, and waking them after writing to them.
 *
 * A token is kept under who sent it, which the encryption of the chat says, so nobody can put theirs in the place of
 * another person's. It is of a chat of two or of one group, and serves for that chat only.
 */
import { parseCallSignal } from '@/lib/calls/signals';
import { askWake, wakeRelay, type WakeKind } from './relay';
import { callNumber, isWakeSignal, readOffer, wakeKind } from './signal';

type Token = { t: string; at: number };
type Kept = Record<string, Record<string, Token>>;
const MAX_CHATS = 1_000, MAX_DEVICES = 10, MAX_IN_GROUP = 256, AT_ONCE = 64;

const low = (v: unknown) => String(v ?? '').toLowerCase();
const place = (inbox: string) => `hl.wake.theirs.v1.${low(inbox)}`;
/** On the window: somebody gave a token from a device that this one had not heard of (`inbox`, `at`). */
export const WAKE_MET = 'hl-wake-met';
export const isTheirsKey = (k: string): boolean => k.startsWith('hl.wake.theirs.v1.');
function read(inbox: string): Kept {
  try { const k = JSON.parse(localStorage.getItem(place(inbox)) || 'null'); return k && typeof k === 'object' && !Array.isArray(k) ? k : {}; } catch { return {}; }
}
const write = (inbox: string, k: Kept): void => { try { localStorage.setItem(place(inbox), JSON.stringify(k)); } catch { /* full or closed: they are not woken */ } };
const newest = (all: Record<string, Token>, most: number) => Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, most));

type AnyClient = { inboxId?: string } | null | undefined;
type Read = { content?: unknown; senderInboxId?: unknown; conversationId?: unknown; sentAtNs?: unknown };
const ms = (ns: unknown): number => { try { const n = BigInt(ns as bigint); return Number(n > 10n ** 15n ? n / 1_000_000n : n); } catch { return 0; } };

/** A hidden message with a token, read in a chat (lib/xmtp/pq-bridge.ts: every reading passes there, also of what came while it was closed). */
export function hearWake(client: AnyClient, m: Read): void {
  const me = low(client?.inboxId), from = low(m.senderInboxId), o = isWakeSignal(m.content) ? readOffer(m.content) : null;
  if (!me || !from || from === me || !o) return;
  const chat = o.g ? `g:${low(m.conversationId)}` : `i:${from}`, at = ms(m.sentAtNs), who = `${from}.${o.d}`;
  const kept = read(me), here = kept[chat] ?? {};
  if (here[who] && here[who].at >= at) return;
  const met = !here[who] && !o.g;
  kept[chat] = newest({ ...here, [who]: { t: o.t, at } }, o.g ? MAX_IN_GROUP : MAX_DEVICES);
  const chats = Object.keys(kept);
  if (chats.length > MAX_CHATS) {
    const last = (c: string) => Math.max(...Object.values(kept[c]).map((x) => x.at));
    for (const c of chats.sort((a, b) => last(a) - last(b)).slice(0, chats.length - MAX_CHATS)) delete kept[c];
  }
  write(me, kept);
  // A new phone, or the web just put on the Home Screen, reads nothing of before: it has none of our tokens, and could not wake
  // this device until they were given again, up to a month later. In a group everybody would answer at once, so not there.
  if (met && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(WAKE_MET, { detail: { inbox: from, at } }));
}

/** A relay that restarts, or a network that goes, is asked again. A call, only while it is of any use. */
export const AGAIN: Record<'message' | 'call', number[]> = { message: [1_000, 4_000, 15_000, 45_000], call: [700, 2_000, 5_000] };
async function insist(relay: string, tokens: string[], kind: WakeKind, call: string | undefined, still: () => boolean): Promise<string[]> {
  for (const wait of [0, ...AGAIN[kind === 'message' ? 'message' : 'call']]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    if (!still()) return [];
    const gone = await askWake(relay, tokens, kind, call);
    if (gone) return gone;
  }
  return [];
}

/** The calls that ring somewhere else because of this device, by their id: what it takes to silence them, at hand when the page is being left. */
const ringing = new Map<string, { relay: string; tokens: string[]; number: string; asked: Promise<unknown> }>();
const over = new Set<string>();
/**
 * The call that this device made is not ringing any more. `over`: nobody picked up. `taken`: somebody did, or said no, and
 * their other devices go quiet. It asks at once, because hanging up is often the last thing a page does.
 */
export function endRing(callId: string, how: 'over' | 'taken'): void {
  if (!callId || over.has(callId)) return;
  over.add(callId); // one whose ring has not gone out yet does not go out
  if (over.size > 50) over.delete(over.values().next().value!);
  const r = ringing.get(callId);
  if (!ringing.delete(callId) || !r) return;
  // After the ring that is on its way, or the relay would hear of an end before it hears of the call.
  void r.asked.then(() => { for (let i = 0; i < r.tokens.length; i += AT_ONCE) void insist(r.relay, r.tokens.slice(i, i + AT_ONCE), how, r.number, () => true); });
}

/** After a message is out: whoever gave a token for this chat is woken. Nothing waits for it, and it never throws. `group`: a group call begins. */
export async function wakeAfter(client: AnyClient, dm: { id?: unknown; peerInboxId?: () => Promise<string> | string } | string | null | undefined, content: unknown, group = false): Promise<void> {
  try {
    const relay = wakeRelay(), kind: WakeKind | null = group ? 'group' : wakeKind(content), me = low(client?.inboxId);
    if (!relay || !kind || !me || !dm) return;
    const kept = read(me);
    if (!Object.keys(kept).length) return;
    const chat = typeof dm === 'string' ? `g:${low(dm)}` : `i:${low(await dm.peerInboxId?.())}`;
    const tokens = Object.values(kept[chat] ?? {}).map((x) => x.t);
    if (!tokens.length) return;
    const id = kind === 'call' ? parseCallSignal(content)?.callId ?? '' : '', number = id ? await callNumber(id) : undefined;
    let asked = () => {};
    if (id && number && !over.has(id)) {
      ringing.set(id, { relay, tokens, number, asked: new Promise<void>((ok) => { asked = ok; }) });
      if (ringing.size > 8) ringing.delete(ringing.keys().next().value!);
    }
    try { for (let i = 0; i < tokens.length; i += AT_ONCE) {
      const gone = new Set(await insist(relay, tokens.slice(i, i + AT_ONCE), kind, number, () => !id || !over.has(id)));
      if (!gone.size) continue;
      const now = read(me);
      for (const [who, x] of Object.entries(now[chat] ?? {})) if (gone.has(x.t)) delete now[chat][who];
      if (now[chat] && !Object.keys(now[chat]).length) delete now[chat];
      write(me, now);
    } } finally { asked(); }
  } catch { /* the message is out: that is what counts */ }
}
