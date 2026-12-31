'use client';
/**
 * "Send your chat history to your other device?" (lib/sync/history-relay-runtime.ts), for a device the
 * person did not just approve here with its choice (lib/sync/history-consent.ts). 24 Dec 2026: a sheet
 * over everything; it was a notice at the top that closed like any other, and closing it was a no.
 * Nothing is sent without "Send"; closing it, or ten minutes without an answer, is a no.
 */
import React, { useEffect, useRef, useState } from 'react';
import { MessagesSquare } from 'lucide-react';
import { toast } from 'sonner';
import { HISTORY_REQUEST_EVENT, HISTORY_SENT_EVENT, type HistoryRequestDetail } from '@/lib/sync/history-relay-runtime';
import { HISTORY_APPROVAL_TIMEOUT_MS } from '@/lib/sync/history-relay';
import { TopSheet } from '@/components/link/TopSheet';
import { useSheetTurn } from '@/lib/chat/sheet-turn';
import { SAME_PERSON_EVENT, refusedHere } from '@/lib/same-person/service';
import { useT } from '@/lib/i18n/client';

export function HistoryRequestSheet() {
  const tr = useT();
  const [asks, setAsks] = useState<HistoryRequestDetail[]>([]);
  const waiting = useRef(asks);
  waiting.current = asks;

  useEffect(() => {
    const onRequest = (e: Event) => {
      const d = (e as CustomEvent<HistoryRequestDetail>).detail;
      if (!d || typeof d.respond !== 'function') return;
      if (refusedHere(d.inst)) d.respond(false); else setAsks((all) => [...all, d]);
    };
    // «It is not mine» is also the answer to «send it your chats?», which waited behind that question (30 Dec 2026).
    const onSaid = () => {
      const out = waiting.current.filter((a) => refusedHere(a.inst));
      if (!out.length) return;
      for (const a of out) a.respond(false);
      setAsks((all) => all.filter((a) => !out.includes(a)));
    };
    const onSent = () => toast.success(tr("Your recent messages were sent to your other device."));
    window.addEventListener(HISTORY_REQUEST_EVENT, onRequest);
    window.addEventListener(SAME_PERSON_EVENT, onSaid);
    window.addEventListener(HISTORY_SENT_EVENT, onSent);
    return () => { window.removeEventListener(HISTORY_REQUEST_EVENT, onRequest); window.removeEventListener(SAME_PERSON_EVENT, onSaid); window.removeEventListener(HISTORY_SENT_EVENT, onSent); };
  }, [tr]);

  const ask = asks[0];
  useEffect(() => {
    if (!ask) return;
    // The relay has stopped waiting by then: a later "Send" would do nothing.
    const t = setTimeout(() => setAsks((all) => all.filter((a) => a !== ask)), HISTORY_APPROVAL_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [ask]);

  // «Is this new device yours?» comes for the same device, and it is the question to answer first.
  const myTurn = useSheetTurn('history-request', !!ask);
  if (!ask || !myTurn) return null;
  const answer = (ok: boolean) => {
    ask.respond(ok);
    setAsks((all) => all.filter((a) => a !== ask));
    if (ok) toast.message(tr("Sending your recent messages to your other device. Keep Ledger Chat open here."));
  };
  return (
    <TopSheet key={`${ask.inst}-${ask.at}`} labelledBy="history-request-title" testId="history-request">
      <span className="lg-recessed w-10 h-10 rounded-xl bg-[#f2ede4] flex items-center justify-center"><MessagesSquare size={19} aria-hidden="true" /></span>
      <h2 id="history-request-title" className="mt-3 text-[17px] font-semibold">{tr("Send your chat history to your other device?")}</h2>
      <p className="mt-2 text-[14px] leading-[1.55] text-[#4b4f3b]">{tr("One of your devices ({device}) asks for your earlier messages. Send them only if you just signed in on a new phone or computer yourself.", { device: `…${String(ask.inst).slice(-6)}` })} {tr("To know which one it is, open Settings → Linked devices on that device: it shows this same number.")}</p>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => answer(false)} className="flex-1 h-11 rounded-xl border border-[#e8e8e6] text-[14px] hover:bg-[#f2ede4]">{tr("Don't send")}</button>
        <button type="button" onClick={() => answer(true)} className="lg-ink flex-1 h-11 rounded-xl bg-[#141900] text-white text-[14px] font-medium">{tr("Send")}</button>
      </div>
    </TopSheet>
  );
}
