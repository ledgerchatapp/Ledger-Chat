/**
 * lib/push/wake/theirs.ts: the tokens that other people gave this account, and waking them after writing to them.
 *
 * A token is kept under who sent it, which the encryption of the chat says, so nobody can put theirs in the place of
 * another person's. It is of a chat of two or of one group, and serves for that chat only.
 */
import { askWake, wakeRelay } from './relay';
import { isWakeSignal, readOffer, wakeKind } from './signal';

type Token = { t: string; at: number };
type Kept = Record<string, Record<string, Token>>;
const MAX_CHATS = 1_000, MAX_DEVICES = 10, MAX_IN_GROUP = 256, AT_ONCE = 64;

const low = (v: unknown) => String(v ?? '').toLowerCase();
const place = (inbox: string) => `hl.wake.theirs.v1.${low(inbox)}`;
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
  kept[chat] = newest({ ...here, [who]: { t: o.t, at } }, o.g ? MAX_IN_GROUP : MAX_DEVICES);
  const chats = Object.keys(kept);
  if (chats.length > MAX_CHATS) {
    const last = (c: string) => Math.max(...Object.values(kept[c]).map((x) => x.at));
    for (const c of chats.sort((a, b) => last(a) - last(b)).slice(0, chats.length - MAX_CHATS)) delete kept[c];
  }
  write(me, kept);
}

/** After a message is out: whoever gave a token for this chat is woken. Nothing waits for it, and it never throws. */
export async function wakeAfter(client: AnyClient, dm: { id?: unknown; peerInboxId?: () => Promise<string> | string } | string | null | undefined, content: unknown): Promise<void> {
  try {
    const relay = wakeRelay(), kind = wakeKind(content), me = low(client?.inboxId);
    if (!relay || !kind || !me || !dm) return;
    const kept = read(me);
    if (!Object.keys(kept).length) return;
    const chat = typeof dm === 'string' ? `g:${low(dm)}` : `i:${low(await dm.peerInboxId?.())}`;
    const tokens = Object.values(kept[chat] ?? {}).map((x) => x.t);
    for (let i = 0; i < tokens.length; i += AT_ONCE) {
      const gone = new Set(await askWake(relay, tokens.slice(i, i + AT_ONCE), kind));
      if (!gone.size) continue;
      const now = read(me);
      for (const [who, x] of Object.entries(now[chat] ?? {})) if (gone.has(x.t)) delete now[chat][who];
      if (now[chat] && !Object.keys(now[chat]).length) delete now[chat];
      write(me, now);
    }
  } catch { /* the message is out: that is what counts */ }
}
