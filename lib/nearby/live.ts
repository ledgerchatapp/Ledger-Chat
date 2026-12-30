/**
 * lib/nearby/live.ts: nearby messages in the app that is open: the account of this phone, the chat and what is kept.
 *
 * Without the Android app nothing here does anything: `nearHere()` is only true in a browser where the app has answered.
 * A message that goes nearby also goes by the internet when there is one, so that it reaches the person's other devices and
 * stays in the history. The two copies are one message on the other side: the one that comes second takes the place of the
 * first (`arrivedTwice`, `twinOf`), each copy for one message only.
 *
 * What works with no network is imported here and not when it is needed: a piece that was never downloaded cannot be then.
 */
import { onceRead } from '@/lib/chat/burn';
import { chatDB } from '@/lib/chat/indexeddb';
import { isPeerBlocked } from '@/lib/chat/blockList';
import { MOVED_EVENT } from '@/lib/xmtp/settle';
import { bridge, startBridge } from './bridge';
import { Near, live as keysOf, type Incoming, type Sent } from './near';
import { HERE, isNearMessage, nearHere } from './mark';
import { loadContact, wipeNear, type Contact } from './store';

export { endsAt } from './store';
const WHO = 'hl:near-account';
/** A message of a contact to show in the open chat, and one of ours that arrived. */
export const NEAR_IN = 'hl:near-in', NEAR_DELIVERED = 'hl:near-delivered';
const CLOCKS_MS = 5_000;

const kept = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage closed: only this page knows */ } };
/** The account that used it last here: the nearby chat opens without a network, when nobody can be asked. Signing out forgets it. */
export const nearAccount = (): string | null => kept(WHO);
const tell = (name: string, detail: unknown) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail })); };
const low = (s: unknown) => String(s ?? '').toLowerCase();

let now: Near | null = null;
export const near = (): Near | null => now;

export function startNear(account: string): Near {
  if (now && low(now.account) === low(account)) return now;
  now?.stop();
  startBridge();
  const mine = new Near(low(account), {
    bridge,
    incoming: (m) => show(m),
    delivered: (peer, id) => tell(NEAR_DELIVERED, { peer, id }),
    blocked: (peer) => isPeerBlocked(peer),
  });
  now = mine;
  mine.onChange(() => { if (mine.here && !nearHere()) keep(HERE, '1'); if (mine.here && mine.state.on) keep(WHO, mine.account); });
  void waiting(mine).catch(() => undefined);
  return mine.start();
}

// ── the two copies of a message ──────────────────────────────────────────────

/** Messages that came nearby and whose copy by the internet has not come. */
let alone: Array<Incoming> = [];
async function waiting(n: Near): Promise<void> {
  const out: Incoming[] = [];
  for (const c of await n.contacts()) for (const m of await n.thread(c.peer)) if (!m.mine && !m.chat) out.push({ peer: c.peer, inbox: c.inbox, id: m.id, text: m.text, at: m.at });
  alone = [...out, ...alone.filter((x) => !out.some((y) => y.id === x.id))];
}
/** Every message that is read passes here (lib/xmtp/pq-bridge.ts). If it is one that already came nearby, that one becomes this. */
export function arrivedTwice(m: { id?: unknown; content?: unknown; senderInboxId?: unknown; sentAtNs?: unknown }): void {
  if (!alone.length || !now || typeof m.content !== 'string') return;
  const at = typeof m.sentAtNs === 'bigint' ? Number(m.sentAtNs / 1_000_000n) : Number(m.sentAtNs ?? 0) / 1e6;
  const i = alone.findIndex((x) => x.text === m.content && low(x.inbox) === low(m.senderInboxId) && at >= x.at - CLOCKS_MS && x.id !== m.id);
  if (i < 0) return;
  const [first] = alone.splice(i, 1), id = String(m.id), n = now;
  void (async () => {
    // One copy answers for one message: whoever writes the same twice is read twice.
    if (await n.has(first.peer, false, id)) { alone.push(first); return; }
    await n.renumber(first.peer, false, first.id, id);
    tell(MOVED_EVENT, { from: first.id, to: id, by: String(m.senderInboxId) });
  })().catch(() => undefined);
}
/** The copy by the internet that came first, when this phone had a network and the note took longer. */
async function twinOf(n: Near, m: Incoming, words: string): Promise<string | null> {
  for (const x of await chatDB.getMessagesForConversation(`dm-${m.peer}`, 200)) {
    if (x?.content !== words || !(low(x.senderInboxId) === low(m.inbox) || x.fromPeer === true || low(x.senderAddress) === m.peer) || Number(x.sentAtNs) < m.at - CLOCKS_MS) continue;
    if (typeof x.id === 'string' && !x.id.startsWith('near-') && !(await n.has(m.peer, false, x.id))) return x.id;
  }
  return null;
}

/** A disappearing message says so before its words. */
export function burning(text: string): { words: string; seconds: number } {
  const m = /^__BURN_(\d{1,9})__::/.exec(text);
  return m ? { words: text.slice(m[0].length), seconds: Number(m[1]) } : { words: text, seconds: 0 };
}

async function show(m: Incoming): Promise<void> {
  const n = now;
  if (!n) return;
  const { words, seconds } = burning(m.text);
  const twin = await twinOf(n, m, words);
  if (twin) { await n.renumber(m.peer, false, m.id, twin); return; }
  alone.push(m);
  const row = { id: m.id, senderInboxId: m.inbox, senderAddress: m.peer, content: words, sentAtNs: m.at, conversationId: `dm-${m.peer}`, status: 'delivered', fromPeer: true, ...(seconds ? { burnAtNs: onceRead(seconds) } : {}) };
  await chatDB.saveMessagesIfAbsent([row]);
  await chatDB.saveConversation({ peerAddress: m.peer, lastAt: m.at, lastMessage: words.startsWith('__') ? undefined : words.slice(0, 200) });
  tell(NEAR_IN, row);
}

// ── the chat ─────────────────────────────────────────────────────────────────

/** From the chat, when there is no way out by the internet. What carries a key or money never comes here (LedgerChatV2 decides). */
export async function sendNear(peer: string, text: string, at: number, chat: string): Promise<Sent> {
  return now && /^0x[0-9a-f]{40}$/i.test(peer) ? now.write(peer, text, { at, chat }).catch((): Sent => 'off') : 'off';
}
/** The message that had the number `from` in the chat has `to`: its copy went out by the internet. */
export function sentTwice(peer: string, from: string, to: string): void { void now?.renumber(low(peer), true, from, to).catch(() => undefined); }

type Client = { inboxId?: string; conversations?: { getConversationById?: (id: string) => Promise<unknown> } };
const done = new Set<string>();
/** A message of keys that was read in a chat: only in a chat of two, and only from the other one. */
export async function nearControl(client: Client, m: { id?: unknown; content?: unknown; senderInboxId?: unknown; conversationId?: unknown }): Promise<void> {
  const n = now, id = String(m.id ?? ''), from = String(m.senderInboxId ?? ''), me = String(client?.inboxId ?? '');
  if (!n || !nearHere() || !isNearMessage(m.content) || !id || done.has(id) || !me || low(from) === low(me)) return;
  done.add(id);
  try {
    const dm = (await client.conversations?.getConversationById?.(String(m.conversationId ?? ''))) as { peerInboxId?: () => Promise<string> } | undefined;
    if (typeof dm?.peerInboxId !== 'function' || low(await dm.peerInboxId()) !== low(from)) return;
    const { extractPeerAddress, sendMessage } = await import('@/lib/xmtp/client');
    const peer = await extractPeerAddress(dm, me, n.account, client as never);
    if (!peer || !/^0x[0-9a-f]{40}$/i.test(peer)) { done.delete(id); return; } // not known yet: the next time it is read
    await n.control({ content: String(m.content), from, me, peer, name: '', here: true, send: (c) => sendMessage(client as never, peer, c, n.account) });
  } catch { done.delete(id); }
}

/** Turning it on for a contact, from their info, with internet. */
export async function enableNear(client: Client, peer: string, name: string): Promise<'ready' | 'asked'> {
  const n = now, me = String(client?.inboxId ?? '');
  if (!n || !me) throw new Error('near: not started');
  const { getDmId, sendMessage } = await import('@/lib/xmtp/client');
  const id = await getDmId(client as never, peer);
  const dm = (id ? await client.conversations?.getConversationById?.(id) : null) as { peerInboxId?: () => Promise<string> } | null;
  const inbox = String((await dm?.peerInboxId?.()) ?? '');
  if (!inbox) throw new Error('near: no chat with them yet');
  return n.enable({ peer, name, inbox, me, send: (c) => sendMessage(client as never, peer, c, n.account) });
}
/** With the chat of that contact open and internet: keys that are old or used up are changed. */
export async function renewNear(client: Client, peer: string): Promise<void> {
  const n = now;
  if (!n || !nearHere() || !(await loadContact(n.account, peer)).on) return;
  const { sendMessage } = await import('@/lib/xmtp/client');
  await n.renew({ peer, send: (c) => sendMessage(client as never, peer, c, n.account) });
}
export type NearWith = 'off' | 'asked' | 'they-asked' | 'ready';
export const nearWith = (c: Contact, at = Date.now()): NearWith => (c.on ? (keysOf(c, at).length ? 'ready' : 'asked') : c.theirs && c.theirs.until > at ? 'they-asked' : 'off');

// ── leaving nothing behind ───────────────────────────────────────────────────

/** A message deleted in the chat goes from here too (lib/chat/indexeddb.ts). */
export async function forgetNear(ids: string[]): Promise<void> {
  const n = now;
  alone = alone.filter((x) => !ids.includes(x.id));
  if (n) for (const c of await n.contacts()) await n.erase(c.peer, ids);
}
/** Signing out: the app is told to stop and to forget, and what the page kept goes. */
export async function leaveNear(): Promise<void> {
  startBridge();
  bridge.post({ op: 'off' });
  now?.stop();
  now = null; alone = []; done.clear();
  try { localStorage.removeItem(HERE); localStorage.removeItem(WHO); } catch { /* storage closed */ }
  await wipeNear();
}
