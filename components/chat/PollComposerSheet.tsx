'use client';
/** A new poll: its question and from two to five answers. Out of LedgerChatV2 since 30 December 2026. */
import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export function PollComposerSheet({ onClose, onSend }: { onClose: () => void; onSend: (poll: string) => void }) {
  const tr = useT();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const valid = question.trim() && options.filter(o => o.trim()).length >= 2;
  const field = 'w-full px-3.5 py-2.5 rounded-xl lg-recessed border border-transparent text-[15px] text-[#141900] placeholder:text-[#626554] focus:outline-none focus:border-[#141900] focus:ring-2 focus:ring-[#141900]/10';
  return (
    <div className="lg-scrim fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="poll-title" className="w-full sm:max-w-sm lg-sheet rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 id="poll-title" className="text-[17px] font-semibold tracking-[-0.01em] text-[#141900]">{tr("New poll")}</h3>
          <button type="button" onClick={onClose} aria-label={tr("Close")} className="icon-btn lg-orb w-10 h-10 flex items-center justify-center rounded-full text-[#141900]">
            <X size={18} strokeWidth={1.9} />
          </button>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-[#4b4f3b]">{tr("Question")}</span>
          <input type="text" autoFocus placeholder={tr("What would you like to ask?")} value={question} onChange={e => setQuestion(e.target.value)} maxLength={200} className={field} />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-[#4b4f3b]">{tr("Options")}</span>
          {options.map((opt, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                type="text"
                placeholder={tr("Option {value}", { value: i + 1 })}
                value={opt}
                maxLength={80}
                onChange={e => setOptions(prev => prev.map((o, j) => j === i ? e.target.value.replace(/\|/g, '') : o))}
                className={field}
              />
              {options.length > 2 && (
                <button type="button" onClick={() => setOptions(prev => prev.filter((_, j) => j !== i))} aria-label={tr("Remove option {value}", { value: i + 1 })} className="icon-btn w-9 h-9 shrink-0 flex items-center justify-center rounded-full hover:bg-[#f2ede4] text-[#626554]">
                  <X size={16} strokeWidth={1.9} />
                </button>
              )}
            </div>
          ))}
          {options.length < 5 && (
            <button type="button" onClick={() => setOptions(prev => [...prev, ''])} className="self-start inline-flex items-center gap-1.5 text-[14px] font-medium text-[#141900] px-1 py-1 rounded-lg hover:bg-[#f2ede4]">
              <Plus size={15} strokeWidth={2} />{" "}{tr("Add an option")}
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={!valid}
          onClick={() => {
            const validOpts = options.map(o => o.trim()).filter(Boolean);
            if (!question.trim() || validOpts.length < 2) return;
            const pollId = `poll_${Date.now()}`;
            onSend(`__POLL__${pollId}__::${question.trim()}__::${validOpts.join('|')}`);
            onClose();
          }}
          className="w-full py-3 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#626554] text-white text-[15px] font-medium transition-colors"
        >
          {tr("Send poll")}
        </button>
      </div>
    </div>
  );
}
