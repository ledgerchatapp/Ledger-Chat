'use client';
/**
 * The line of a work under a chat's name in the list (docs/design/LIVING_CHATS.md). Pure. The bar is only there when the agent wrote a
 * plan, and says how many of its steps are finished: it never moves by itself.
 */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import { isLive, type Work } from '@/lib/works/board';
import { useWorks, workForChat } from '@/lib/works/store';
import { TONE, stateWords } from './words';

/** For a chat's row: nothing at all while that chat has no work, so the row is the one it always was. */
export function ChatWorkLine({ peer }: { peer: string }) {
  const work = workForChat(useWorks(), peer);
  return work ? <WorkLine work={work} /> : null;
}

export function WorkLine({ work }: { work: Work }) {
  const t = useT();
  const s = stateWords(t, work);
  const text = work.state === 'sent' ? work.goal : work.body.split('\n')[0];
  const steps = work.state === 'working' && work.step !== null && work.total !== null;
  return (
    <span className="mt-1 block" data-testid="work-line" data-state={work.state}>
      <span className="flex items-center gap-1.5 min-w-0">
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${TONE[s.tone]}`}>{s.word}</span>
        <span className="min-w-0 truncate text-[13px] text-[#626554]">{text}</span>
      </span>
      {steps && isLive(work) && (
        <span className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-[#e8e8e6]" aria-hidden="true">
          <span className="block h-full rounded-full bg-[#141900]" style={{ width: `${Math.round((work.step! / work.total!) * 100)}%` }} />
        </span>
      )}
    </span>
  );
}
