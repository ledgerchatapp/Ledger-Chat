/**
 * lib/works/local.ts: the only thing about works that lives on this device and nowhere else: which chat each one came from.
 *
 * The agent and Anthropic know a code of four letters. That K7Q2 belongs to the chat with Marta is written here and is never sent,
 * not to the agent, not to another of the person's devices: there the work shows in the list of works, without its chat.
 * The key starts with "ledger_", so signing out and "Delete all data" take it away (lib/settings/localWipe.ts).
 */
import { AGENT_CODE_RE } from '@/lib/agents/protocol';

export interface Kept { chats: Record<string, { peer: string; at: number }>; /** The report that was opened. */ seen: string; /** The hour of the report. */ morning: string }
const EMPTY: Kept = { chats: {}, seen: '', morning: '' };
const KEEP_MS = 90 * 24 * 3600_000, KEEP_N = 300;
const keyOf = (account: string) => `ledger_works_${account.toLowerCase()}`;

export function readKept(account: string, store: Pick<Storage, 'getItem'> = localStorage): Kept {
  try {
    const o = JSON.parse(store.getItem(keyOf(account)) ?? 'null') as Partial<Kept> | null;
    const chats: Kept['chats'] = {};
    for (const [code, v] of Object.entries(o?.chats ?? {})) if (AGENT_CODE_RE.test(code) && /^0x[0-9a-f]{40}$/.test(String(v?.peer)) && Number.isFinite(v?.at)) chats[code] = { peer: v.peer, at: v.at };
    return { chats, seen: typeof o?.seen === 'string' ? o.seen : '', morning: typeof o?.morning === 'string' && /^\d\d:\d\d$/.test(o.morning) ? o.morning : '' };
  } catch { return EMPTY; }
}

/** False when this browser keeps nothing: the work goes on, and only its line in the chat is missing after closing the app. */
export function changeKept(account: string, edit: (k: Kept) => void, now = Date.now(), store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): boolean {
  const k = structuredClone(readKept(account, store));
  edit(k);
  k.chats = Object.fromEntries(Object.entries(k.chats).filter(([, v]) => now - v.at < KEEP_MS).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP_N));
  try { store.setItem(keyOf(account), JSON.stringify(k)); return true; } catch { return false; }
}
