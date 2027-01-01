'use client';
/**
 * lib/works/store.ts: the board of works, shared by the list of chats, the chat with the agent and the sheets. components/works/WorksHost.tsx
 * is the only one that fills it and the only one that sends. With nobody mounted it is empty, and nothing of this is on screen.
 */
import { useSyncExternalStore } from 'react';
import { EMPTY_BOARD, lineFor, type Board, type Work } from './board';
import { parseWorkMessage } from './protocol';
import type { Quote } from '@/lib/assistant/types';

export interface WorksState {
  on: boolean;
  /** The person's linked agents: who can be asked. */
  agents: Array<{ address: string; name: string }>;
  board: Board;
  /** Code → the chat it was asked from, on this device. */
  chats: Record<string, string>;
  seen: string;
}
const OFF: WorksState = { on: false, agents: [], board: EMPTY_BOARD, chats: {}, seen: '' };
let state = OFF;
const listeners = new Set<() => void>();
export function setWorks(next: WorksState | null): void { state = next ?? OFF; for (const l of [...listeners]) l(); }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useWorks = (): WorksState => useSyncExternalStore(subscribe, () => state, () => OFF);

/** The work that stands on the line of a chat, or null. */
export function workForChat(s: WorksState, peer: string, now = Date.now()): Work | null {
  if (!s.on || !s.board.works.length) return null;
  const p = peer.toLowerCase();
  return lineFor(s.board.works.filter((w) => s.chats[w.code] === p), now);
}
/** Read once, where a hook cannot be: is this the chat with one of the person's own agents? */
export const isAgentChat = (peer: string | null | undefined): boolean => !!peer && state.agents.some((a) => a.address === peer.toLowerCase());
/** A message that only says how a work goes on: it is seen when one looks, and rings for nobody. Only from one's own agent. */
export const isQuietNews = (peer: string | null | undefined, text: unknown): boolean => {
  if (!isAgentChat(peer)) return false;
  const m = parseWorkMessage(text);
  return m?.kind === 'work' && (m.work.state === 'queued' || m.work.state === 'working');
};
export const currentWork = (s: WorksState, code: string, agent: string): Work | null => s.board.works.find((w) => w.code === code && w.agent === agent.toLowerCase()) ?? null;

export const WORKS_OPEN_EVENT = 'ledger:works-open';
export type WorksOpen =
  /** Ask for one from a chat, with the message picked in it if there is one. */
  | { view: 'ask'; peer: string; quote?: Quote | null }
  | { view: 'list' };
export const openWorks = (detail: WorksOpen): void => { window.dispatchEvent(new CustomEvent<WorksOpen>(WORKS_OPEN_EVENT, { detail })); };

export const WORKS_SEND_EVENT = 'ledger:works-send';
/** A button of a card. The host sends it to that agent, whichever chat is open. */
export const sendToAgent = (agent: string, text: string): void => { window.dispatchEvent(new CustomEvent<{ agent: string; text: string }>(WORKS_SEND_EVENT, { detail: { agent, text } })); };
