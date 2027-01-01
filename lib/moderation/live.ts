/**
 * lib/moderation/live.ts (server only): tells the open panels of the operator that something changed (1 Jan 2027).
 *
 * It goes by the event channel the app already has (lib/events): the event is a word with no data, and the panel asks again
 * by the routes it already uses, which check who asks. Called after the write, never before. It never throws and nobody
 * waits for it: a panel that misses one asks by itself (components/operator/live.ts).
 */
import { publishUserEvent } from '@/lib/events/publish';
import { parseOperatorList } from './policy';

export async function tellOperators(): Promise<void> {
  const who = [...parseOperatorList(process.env.ADMIN_ADDRESSES, process.env.ADMIN_WALLET_ADDRESS)];
  if (who.length) await publishUserEvent(who, 'operator');
}
