'use client';
/**
 * What is being written in the open chat: kept on this device, and in step with your other ones (lib/chat/draft-sync.ts).
 *
 * 31 Dec 2026: a message sent from the computer stayed in the box of the phone, ready to go again. If the phone had ever emptied that box,
 * an empty one on the computer passed for something that had come from the phone, and was not told.
 */
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { decodeDraft, encodeDraft, inputAfterRemoteDraft } from '@/lib/chat/draft-sync';
import { idleStorage } from '@/lib/perf/idle-storage';
import { DEVICE_SYNC_EVENT, getDeviceStore, getSynced, setSynced, type DeviceSyncEventDetail } from '@/lib/sync/runtime';

const onDisk = (me: string, peer: string) => `ledger_draft_${me}_${peer}`;
/** Through the queue of writes: straight to the disk, an older one still waiting would bring the text back. */
const save = (me: string, peer: string, text: string) => (text.trim() ? idleStorage.set(onDisk(me, peer), encodeDraft(text)) : idleStorage.remove(onDisk(me, peer)));

export function useSharedDraft(account: string | null | undefined, openPeer: string | null | undefined, text: string, setText: Dispatch<SetStateAction<string>>): void {
  const me = String(account ?? '').toLowerCase(), peer = String(openPeer ?? '').toLowerCase();
  /** Per chat, the draft as my devices have it: what this one last said, or last heard. */
  const shared = useRef<Record<string, string>>({});
  /** The chat that the text in the box belongs to. */
  const boxOf = useRef('');

  useEffect(() => {
    // Just after opening another chat the box still has the text of the one before.
    if (!account || !peer || boxOf.current !== peer) return;
    save(me, peer, text);
    const now = text.trim() ? text.slice(0, 4000) : '';
    if (now === (shared.current[peer] ?? '')) return; // it came from there: an echo could bring back what is deleted there by now
    shared.current[peer] = now;
    setSynced(account, { [`draft:${peer}`]: now || null });
  }, [account, me, peer, text]);

  useEffect(() => {
    if (!account || !peer) return;
    boxOf.current = peer;
    const there = getSynced(account, `draft:${peer}`), here = idleStorage.read(onDisk(me, peer));
    shared.current[peer] = typeof there === 'string' ? there : '';
    setText(here ? decodeDraft(here) : '');
  }, [account, me, peer, setText]);

  useEffect(() => {
    if (!account) return;
    const heard = (e: Event) => {
      const d = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (!d || d.account !== me || d.source !== 'remote') return;
      for (const k of d.keys) {
        if (!k.startsWith('draft:')) continue;
        const p = k.slice('draft:'.length), v = getDeviceStore(account)?.get(k), came = typeof v === 'string' ? v : '', last = shared.current[p] ?? '';
        shared.current[p] = came;
        save(me, p, came);
        if (boxOf.current === p) setText((cur) => inputAfterRemoteDraft(cur, last, came));
      }
    };
    window.addEventListener(DEVICE_SYNC_EVENT, heard);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, heard);
  }, [account, me, setText]);
}
