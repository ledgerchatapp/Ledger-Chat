'use client';
/** What this device knows of one message: when it left, how far it got, who sent it (design 098). Out of LedgerChatV2 since 30 December 2026. */
import React from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export interface MessageDetails { id: string; sentAt?: number | string; mine?: boolean; status?: string; sender?: string; content?: string }

export function MessageDetailsSheet({ details, preview, onClose }: { details: MessageDetails; preview: string; onClose: () => void }) {
  const tr = useT();
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="lg-scrim fixed inset-0 flex items-center justify-center p-4 animate-in fade-in duration-150"
      style={{ zIndex: 300000 }}
      onClick={(e) => { e.stopPropagation(); onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="msg-details-title"
        className="lg-sheet rounded-3xl border w-full max-w-sm p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="msg-details-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#141900]">{tr("Message details")}</h2>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            className="icon-btn w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#4b4f3b] transition-colors"
            aria-label={tr("Close")}
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>
        {/* Design 098: the message, then where it is. Only what this device knows: the send time
            and the latest state, no invented delivery or read times. */}
        {preview ? <div className="ld-card px-4 py-3 mb-3"><p className="ld-body line-clamp-3 break-words">{preview}</p></div> : null}
        <ul className="ld-card mb-3 [&>li+li]:border-t [&>li+li]:border-[#e8e8e6]" aria-label={tr("Delivery")}>
          <li className="flex items-center justify-between px-4 min-h-[48px]">
            <span className="ld-body">{tr("Sent")}</span>
            <span className="text-[13px] tabular-nums text-[#141900]">{details.sentAt ? new Date(Number(details.sentAt) || details.sentAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : tr("Unknown")}</span>
          </li>
          {details.mine && (
            <li className="flex items-center justify-between px-4 min-h-[48px]">
              <span className="ld-body">{tr("Delivered")}</span>
              {details.status === 'delivered' || details.status === 'read'
                ? <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#3d6b00]"><Check size={14} strokeWidth={2.4} aria-hidden="true" />{tr("Yes")}</span>
                : <span className="text-[13px] text-[#626554]">{tr("Not yet")}</span>}
            </li>
          )}
          {details.mine && (
            <li className="flex items-center justify-between px-4 min-h-[48px]">
              <span className="ld-body">{tr("Read by the other person")}</span>
              {details.status === 'read' && (window as any).__ledger_read_receipts !== false
                ? <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#3d6b00]"><Check size={14} strokeWidth={2.4} aria-hidden="true" />{tr("Yes")}</span>
                : <span className="text-[13px] text-[#626554]">{tr("Not yet")}</span>}
            </li>
          )}
        </ul>
        {details.mine && <p className="ld-small !mb-4">{tr("Read shows only while read receipts are on.")}</p>}
        <dl className="text-[13.5px] text-[#4b4f3b] space-y-3">
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("From")}</dt>
            <dd className="font-mono text-[12px] break-all lg-recessed p-2 rounded-xl border border-[#e8e8e6] text-[#141900]">
              {details.sender || tr("Unknown")}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("Encryption protocol")}</dt>
            <dd className="text-[#4b4f3b] leading-relaxed">
              {tr("End to end, with MLS over XMTP. The network still sees when messages are sent. Messages of before 29 October 2026 that went through our server without this encryption are marked in the chat.")}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] font-semibold uppercase tracking-wider text-[#626554]">{tr("Message ID")}</dt>
            <dd className="font-mono text-[12px] break-all lg-recessed p-2 rounded-xl border border-[#e8e8e6] text-[#626554]">
              {details.id}
            </dd>
          </div>
        </dl>
        <button
          type="button"
          autoFocus
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="mt-6 w-full py-2.5 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] text-white text-[14px] font-semibold transition-colors"
        >
          {tr("Close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
