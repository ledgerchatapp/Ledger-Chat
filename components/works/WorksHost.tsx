'use client';
/**
 * components/works/WorksHost.tsx: the works of the whole app, mounted once by LedgerChatV2. It reads the chat with each linked agent, works
 * out how every work stands (lib/works/board.ts), and is the only thing that sends about them: to the agent, never to the open chat.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Sheet } from '@/components/chat/ui/kit';
import { useLinkedAgents } from '@/lib/agents/linked-agents';
import { useT } from '@/lib/i18n/client';
import { DEFAULT_MORNING, boardOf, mergeBoards, type AgentMsg, type Board } from '@/lib/works/board';
import { changeKept, readKept } from '@/lib/works/local';
import { NIGHT_OFF, newCode, nightText, writeOrder, type Order } from '@/lib/works/protocol';
import { WORKS_OPEN_EVENT, WORKS_SEND_EVENT, setWorks, useWorks, type WorksOpen } from '@/lib/works/store';
import { AskWork } from './AskWork';
import { WorksList } from './WorksList';

export function WorksHost({ account, read, send, news, nameOf, onOpenChat }: {
  account: string;
  /** The newest messages of the chat with an agent, from this device. */
  read: (agent: string) => Promise<AgentMsg[]>;
  /** Exactly these words, to that agent. Rejects when they did not go. */
  send: (agent: string, text: string) => Promise<void>;
  /** Changes when something may have arrived from an agent. */
  news: string;
  nameOf: (peer: string) => string;
  onOpenChat: (peer: string) => void;
}) {
  const t = useT();
  const { agents: links, status } = useLinkedAgents();
  const agents = useMemo(() => links.filter((a) => !a.revokedAt).sort((a, b) => String(b.lastUsedAt ?? '').localeCompare(String(a.lastUsedAt ?? ''))).map((a) => ({ address: a.agentAddress.toLowerCase(), name: a.name })), [links]);
  const [open, setOpen] = useState<(WorksOpen & { n: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [hour, setHour] = useState(DEFAULT_MORNING);
  const s = useWorks();
  const readRef = useRef(read); readRef.current = read;
  const sendRef = useRef(send); sendRef.current = send;
  const boardRef = useRef<Board | null>(null);
  const turn = useRef(0);

  const publish = useCallback((board: Board) => {
    boardRef.current = board;
    const kept = readKept(account);
    setWorks({ on: true, agents, board, chats: Object.fromEntries(Object.entries(kept.chats).map(([c, v]) => [c, v.peer])), seen: kept.seen });
  }, [account, agents]);

  const look = useCallback(async () => {
    const mine = ++turn.current;
    const boards = await Promise.all(agents.map(async (a) => boardOf(a.address, await readRef.current(a.address).catch(() => []), Date.now())));
    if (mine === turn.current) publish(mergeBoards(boards)); // an older look that ends later says nothing
  }, [agents, publish]);

  useEffect(() => { setHour(readKept(account).morning || DEFAULT_MORNING); }, [account]);
  useEffect(() => { void look(); }, [look, news]);
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') void look(); };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [look]);
  useEffect(() => () => { turn.current++; setWorks(null); }, []);

  const say = useCallback(async (agent: string, texts: string[]): Promise<boolean> => {
    if (!agents.some((a) => a.address === agent)) return false; // only to an agent of this account
    try { for (const x of texts) await sendRef.current(agent, x); } catch { toast.error(t('It was not sent. Check your connection and try again.')); return false; } finally { void look(); }
    return true;
  }, [agents, look, t]);

  useEffect(() => {
    const onOpen = (e: Event) => { const d = (e as CustomEvent<WorksOpen>).detail; if (d) setOpen((x) => ({ ...d, n: (x?.n ?? 0) + 1 })); };
    const onSend = (e: Event) => { const d = (e as CustomEvent<{ agent?: unknown; text?: unknown }>).detail; if (typeof d?.agent === 'string' && typeof d.text === 'string') void say(d.agent.toLowerCase(), [d.text]); };
    window.addEventListener(WORKS_OPEN_EVENT, onOpen);
    window.addEventListener(WORKS_SEND_EVENT, onSend);
    return () => { window.removeEventListener(WORKS_OPEN_EVENT, onOpen); window.removeEventListener(WORKS_SEND_EVENT, onSend); };
  }, [say]);

  const close = useCallback(() => setOpen(null), []);
  const list = open?.view === 'list';
  // The report was opened: it is read. Its works stay until each one is received.
  const report = s.board.report?.id ?? '';
  useEffect(() => { if (list && report && report !== readKept(account).seen) { changeKept(account, (k) => { k.seen = report; }); if (boardRef.current) publish(boardRef.current); } }, [list, report, account, publish]);

  /** The same code if it has to be sent again: for the agent it is one work, however many times it arrives. */
  const code = useRef<{ n: number; code: string } | null>(null);
  const ask = async (agent: string, order: Order) => {
    if (open?.view !== 'ask' || busy) return;
    if (code.current?.n !== open.n) { let c = newCode(); while (s.board.works.some((w) => w.code === c)) c = newCode(); code.current = { n: open.n, code: c }; }
    const c = code.current!.code; const peer = open.peer.toLowerCase();
    setBusy(true);
    changeKept(account, (k) => { k.chats[c] = { peer, at: Date.now() }; });
    const ok = await say(agent, writeOrder(c, order));
    setBusy(false);
    if (ok) { setOpen(null); toast.success(t('Asked for. You can close the app.')); }
  };
  const nightTo = async (texts: string[]) => { const who = [...new Set([...s.board.works.map((w) => w.agent), ...s.board.nights.map((n) => n.agent), ...(agents[0] ? [agents[0].address] : [])])]; for (const a of who) await say(a, texts); };

  const hasAgent = agents.length > 0;
  return (
    <Sheet open={!!open} onClose={close} title={open?.view === 'ask' && hasAgent ? t('Ask for a work') : t('Works')} subtitle={open?.view === 'ask' && hasAgent ? nameOf(open.peer) : undefined}>
      {!open ? null : open.view === 'ask' && hasAgent
        ? <AskWork key={open.n} quote={open.quote ?? null} agents={agents} busy={busy} onAsk={(a, o) => { void ask(a, o); }} />
        : status === 'loading' || status === 'idle' ? <p className="px-5 pb-6 text-[14px] text-[#626554]" role="status">{t('Loading…')}</p>
        : <WorksList board={s.board} hasAgent={hasAgent} hour={hour}
            nameOf={(c) => (s.chats[c] ? nameOf(s.chats[c]) : null)}
            onHour={(h) => { setHour(h); changeKept(account, (k) => { k.morning = h; }); }}
            onSleep={(until) => { void nightTo([nightText(until)]); }} onUp={() => { void nightTo([NIGHT_OFF]); }}
            onOpenAgent={(a) => { close(); onOpenChat(a); }} />}
    </Sheet>
  );
}
