/**
 * lib/aztec/add-money/patience.ts: what to believe when nobody answers plainly (deposits/patience.ts), in the words of adding money.
 */
import * as plain from '../deposits/patience';
import { AddMoneyError, type AddMoneyReason } from './errors';

export { ASK_MS, LOOK_MS, SIGN_MS, WALLET_MS, ago, declined, lost, refusedBefore, shortOfJuice, stillPending, unknownTransaction } from '../deposits/patience';

const say = (reason: AddMoneyReason) => () => new AddMoneyError(reason);
/** The answer, or `reason` when the time is over. */
export const answered = <T>(asked: Promise<T>, ms: number, reason: AddMoneyReason): Promise<T> => plain.answered(asked, ms, say(reason));
/** Only one at a time in this browser, whatever the tab. */
export const alone = <T>(name: string, busy: AddMoneyReason, work: () => Promise<T>): Promise<T> => plain.alone(`hl.addmoney.${name}`, say(busy), work);
/** An error in our words: a lost connection as one, and the rest as it came. Only for steps before anything was sent. */
export const inWords = (e: unknown, reason: AddMoneyReason = 'network'): unknown => (!(e instanceof AddMoneyError) && (plain.lost(e) || plain.broken(e)) ? new AddMoneyError(reason, e) : e);
/** An answer of Ethereum, or 'network': its library explains a failure in words that are not for the person, and with addresses. */
export const fromEthereum = <T>(asked: Promise<T>): Promise<T> => asked.catch((e: unknown) => { throw e instanceof AddMoneyError ? e : new AddMoneyError('network', e); });
