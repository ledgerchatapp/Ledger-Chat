import type { Work } from '@/lib/works/board';
import type { Translate } from '@/lib/i18n/runtime';

export const usd = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

/** One or two words for a state, and how loud it is. */
export function stateWords(t: Translate, w: Pick<Work, 'state' | 'step' | 'total'>): { word: string; tone: 'work' | 'need' | 'done' | 'quiet' } {
  switch (w.state) {
    case 'sent': return { word: t('Waiting for your agent'), tone: 'quiet' };
    case 'queued': return { word: t('In the queue'), tone: 'quiet' };
    case 'working': return { word: w.total !== null && w.step !== null ? t('Working {step}/{total}', { step: w.step, total: w.total }) : t('Working'), tone: 'work' };
    case 'asks': return { word: t('Needs you'), tone: 'need' };
    case 'parked': return { word: t('Paused at its limit'), tone: 'need' };
    case 'ready': return { word: t('Ready'), tone: 'done' };
    case 'stopped': return { word: t('Stopped'), tone: 'quiet' };
    case 'erased': return { word: t('Erased'), tone: 'quiet' };
    default: return { word: t('Not finished'), tone: 'need' };
  }
}

export const TONE: Record<ReturnType<typeof stateWords>['tone'], string> = {
  work: 'bg-[#f2ede4] text-[#141900]',
  need: 'bg-[#fdf5e6] text-[#8f5b00]',
  done: 'bg-[#141900] text-[#fff9f2]',
  quiet: 'bg-[#f2ede4] text-[#4b4f3b]',
};
