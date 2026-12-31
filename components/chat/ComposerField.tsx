'use client';
/** The field where a message is written. It is the only part of the chat that is drawn at each letter (lib/chat/compose-box.ts). */
import React, { useLayoutEffect, useSyncExternalStore, type RefObject } from 'react';
import type { ComposeBox } from '@/lib/chat/compose-box';
import { useT } from '@/lib/i18n/client';

const LOW = 44, HIGH = 184;

export function ComposerField({ box, fieldRef, uploading, onWrite, onKeyDown }: {
  box: ComposeBox;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  uploading: boolean;
  /** The person wrote something, by hand. */
  onWrite: (text: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const t = useT();
  const text = useSyncExternalStore(box.subscribe, box.get, box.get);
  // As high as what it holds, whoever wrote it: a draft that comes back, words of another app and an emoji of the panel too, and one line
  // when it is emptied, also with the Send button of a phone (30 Dec 2026).
  useLayoutEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    if (!text) { el.style.height = `${LOW}px`; return; }
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, LOW), HIGH)}px`;
  }, [text, fieldRef]);
  return (
    <textarea
      ref={fieldRef as RefObject<HTMLTextAreaElement>}
      value={text}
      onChange={(e) => { box.set(e.target.value); onWrite(e.target.value); }}
      onBlur={(e) => box.left(e.target.selectionEnd)}
      onKeyDown={onKeyDown}
      disabled={uploading}
      placeholder={uploading ? t("Uploading") : t("Message")}
      aria-label={t("Message")}
      rows={1}
      // 16px stops iOS Safari from zooming in when the field is focused.
      className="flex-1 min-w-0 w-0 bg-transparent pl-[18px] max-[299px]:pl-3 pr-1 py-[11px] text-[var(--ld-ink)] focus:outline-none placeholder:text-[var(--ld-text-3)] disabled:opacity-50 text-[16px] resize-none max-h-[184px] scrollbar-none leading-[1.5] min-h-[46px]"
    />
  );
}
