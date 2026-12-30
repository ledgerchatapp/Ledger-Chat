/**
 * lib/push/wake/trial.ts: «Try the alerts» in Settings: a real alert, by the real way, and where it stopped if it does not come.
 *
 * The page may be frozen while the phone is locked: nothing here counts on its clock running. What came is in the diary of the
 * worker (public/wake-sw.js), and it is read when the person is back.
 */
import { heardLately } from './book';
import { tryAlert, tryAnswer } from './mine';

export type Trial =
  | { at: 'idle' | 'asking' }
  /** It leaves the relay at `due`, by the clock of this device. */
  | { at: 'waiting'; due: number }
  | { at: 'came'; seconds: number }
  /** `none`: our relay did not take it. `refused`: Google, Apple or Mozilla said no. `lost`: they took it, and this device showed nothing. */
  | { at: 'failed'; why: 'none' | 'later' | 'refused' | 'lost' };

export const WAIT_S = 10;
/** After this long without it, it is not coming: an alert with the phone in the hand takes a second or two. */
export const GIVE_UP_MS = 40_000;

export async function startTrial(account: string): Promise<Trial> {
  const r = await tryAlert(account, WAIT_S);
  return typeof r === 'object' ? { at: 'waiting', due: Date.now() + r.wait * 1_000 } : { at: 'failed', why: r === 'later' ? 'later' : 'none' };
}

/** How it goes, or null while there is nothing to say. */
export async function lookTrial(account: string, due: number, now = Date.now()): Promise<Trial | null> {
  const came = (await heardLately()).find((h) => h.k === 'x' && h.at >= due - 2_000);
  if (came) return { at: 'came', seconds: Math.max(0, Math.round((came.at - due) / 100) / 10) };
  if (now < due + 5_000) return null;
  const answer = await tryAnswer(account);
  if (answer !== null && (answer < 200 || answer > 299)) return { at: 'failed', why: 'refused' };
  return now >= due + GIVE_UP_MS ? { at: 'failed', why: 'lost' } : null;
}
