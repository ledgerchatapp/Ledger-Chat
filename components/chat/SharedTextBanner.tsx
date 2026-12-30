'use client';

/**
 * components/chat/SharedTextBanner.tsx: what another app shared into Ledger Chat (lib/chat/share-target.ts).
 *
 *   place="list"      above the chat list: open the chat to send it to, or discard it
 *   place="composer"  above the message box of the open chat: add it to this message, or discard it
 *
 * "Add to this message" only puts the words into the box. Files have no box to wait in: "Send here" says what it does,
 * and hands them to the chat, which sends them as any file picked there (onFiles).
 */
import React, { useEffect, useState } from 'react';
import { Share2, X } from 'lucide-react';
import { formatBytes } from '@/lib/chat/large-file';
import { useT } from '@/lib/i18n/client';
import { clearPendingShare, onPendingShare, peekPendingShare, readSharedFiles, type PendingShare } from '@/lib/chat/share-target';

const PREVIEW_CHARS = 140;

export function SharedTextBanner({ place, onInsert, onFiles }: { place: 'list' | 'composer'; onInsert?: (text: string) => void; onFiles?: (files: File[]) => Promise<void> | void }) {
  const t = useT();
  const [share, setShare] = useState<PendingShare | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    peekPendingShare().then((s) => live && setShare(s));
    const off = onPendingShare((s) => live && setShare(s));
    // The address bar keeps only /chat: ?shared=1 has done its job once the share is read.
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get('shared') === '1') {
        u.searchParams.delete('shared');
        window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash);
      }
    } catch {
      /* keep the address as it is */
    }
    return () => {
      live = false;
      off();
    };
  }, []);

  if (!share) return null;
  const { files, left } = share, text = share.text ?? '';
  /** The files go, and then the words, if there are any, into the box. */
  const sendHere = async () => {
    setBusy(true);
    try {
      const read = await readSharedFiles(files);
      if (text) onInsert?.(text);
      await clearPendingShare(); // before sending: a second tap, or a reload in the middle, does not send them twice
      await onFiles?.(read);
    } finally { setBusy(false); }
  };
  const chars = Array.from(text);
  const preview = chars.length > PREVIEW_CHARS ? chars.slice(0, PREVIEW_CHARS).join('') + '…' : text;

  return (
    <div role="status" className="mx-3 mt-2 px-3 py-2.5 rounded-xl bg-white border border-black/10 flex items-start gap-3">
      <Share2 size={16} strokeWidth={1.9} className="mt-0.5 shrink-0 text-[#4b4f3b]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold text-[#141900]">{t('Shared from another app')}</p>
        {files.length > 0 && (
          <p className="mt-0.5 text-[13px] text-[#4b4f3b] break-words line-clamp-2">
            {files.length === 1 ? (files[0].name || t('1 file')) : t('{count} files', { count: files.length })} · {formatBytes(files.reduce((n, f) => n + f.size, 0))}
          </p>
        )}
        {left > 0 && <p className="mt-0.5 text-[12.5px] text-[#626554]">{t('Not all of them came: share the others apart.')}</p>}
        {text && <p className="mt-0.5 text-[13px] text-[#4b4f3b] break-words whitespace-pre-line line-clamp-3">{preview}</p>}
        {place === 'composer' && files.length > 0 && onFiles ? (
          <button type="button" disabled={busy} onClick={() => void sendHere()} className="lg-ink mt-2 min-h-[36px] px-3 rounded-lg bg-[#141900] text-white text-[13px] font-semibold disabled:opacity-60">
            {t('Send here')}
          </button>
        ) : place === 'composer' && files.length > 0 ? (
          <p className="mt-1 text-[12.5px] text-[#626554]">{t('You are offline. Attachments are only sent while connected.')}</p>
        ) : place === 'composer' && onInsert ? (
          <button
            type="button"
            onClick={() => {
              onInsert(text);
              void clearPendingShare();
            }}
            className="lg-ink mt-2 min-h-[36px] px-3 rounded-lg bg-[#141900] text-white text-[13px] font-semibold"
          >
            {t('Add to this message')}
          </button>
        ) : (
          <p className="mt-1 text-[12.5px] text-[#626554]">{files.length ? t('Open the chat you want to send it to. Nothing is sent until you say so.') : t('Open the chat you want to send it to. Nothing is sent until you press Send.')}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => void clearPendingShare()}
        className="icon-btn shrink-0 w-8 h-8 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#4b4f3b]"
        aria-label={t('Discard what was shared')}
      >
        <X size={16} strokeWidth={1.9} />
      </button>
    </div>
  );
}
