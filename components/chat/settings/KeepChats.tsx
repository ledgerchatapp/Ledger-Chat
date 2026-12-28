'use client';
/**
 * Settings › Storage: whether this browser has agreed to keep the chats (lib/storage/keep.ts). When it has not, it says what may
 * happen and gives the two ways out: asking the browser, and a backup. With no answer from the browser it says nothing.
 */
import React, { useEffect, useState } from 'react';
import { askToKeep, isKept, type Kept } from '@/lib/storage/keep';

type Tr = (text: string, vars?: Record<string, string | number>) => string;

export function KeepChats({ tr, onBackup }: { tr: Tr; onBackup: () => void }) {
  const [kept, setKept] = useState<Kept>('unknown');
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let alive = true;
    void isKept().then((k) => { if (alive) setKept(k); });
    return () => { alive = false; };
  }, []);
  if (kept === 'unknown') return null;
  const ask = async () => {
    const answer = await askToKeep(true);
    setKept(answer);
    setRefused(answer !== 'kept');
  };
  return (
    <div className="ld-card ld-card--pad mb-6" data-testid="keep-chats" data-kept={kept}>
      {kept === 'kept' ? (
        <>
          <p className="ld-body" style={{ fontWeight: 500 }}>{tr('This browser has agreed to keep your chats')}</p>
          <p className="ld-small !mt-1">{tr('They are only on your devices. A backup is still a good idea.')}</p>
        </>
      ) : (
        <>
          <p className="ld-body" style={{ fontWeight: 500 }}>{tr('This browser may delete your chats')}</p>
          <p className="ld-small !mt-1">{tr('Some browsers clear what a website stored when space runs low. Safari also does it after seven days of use without opening Ledger Chat, unless you added it to your Home Screen.')}</p>
          <div className="flex gap-2 mt-3">
            <button type="button" className="ld-btn ld-btn--secondary" style={{ flex: 1 }} onClick={() => void ask()}>{tr('Ask it to keep them')}</button>
            <button type="button" className="ld-btn ld-btn--secondary" style={{ flex: 1 }} onClick={onBackup}>{tr('Make a backup')}</button>
          </div>
          <p className="ld-small !mt-2" role="status">{refused ? tr('The browser said no for now. It may agree when you use Ledger Chat more. Make a backup meanwhile.') : ''}</p>
        </>
      )}
    </div>
  );
}
