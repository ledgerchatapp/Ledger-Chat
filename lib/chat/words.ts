/**
 * lib/chat/words.ts — whether a message is words that somebody wrote, and nothing else (31 Dec 2026, attack W16 of docs/wire/ATAQUES.md).
 *
 * Everything the chat says travels as text: a payment request, the key of a photo, a poll, a call, a receipt. An edit used to be asked only
 * who sent it and when. So a request for 10 could become one for 100 under the eyes of whoever was about to pay it, and "hello" could
 * become a signal and leave the chat without the line that says that a message was deleted. Words can only become words.
 *
 * Pure: no storage, no network.
 */
import { isControlContent } from '@/lib/xmtp/message-kind';
import { unwrapMessage } from './unwrap-message';

/** Every signal and card of the app begins like this: `__POLL__`, `__CALL_OFFER__:`, `[GIF]`, `[LOCATION]`… */
const CARD = /^(?:__[A-Z][A-Z0-9_]*__|__(?:CALL|SIGNAL|KEY|BURN|HL)_|\[(?:ATTACHMENT|GIF|LIVELOCATION|LOCATION|PREMIUM)[\]: ])/;
/** Our own JSON, also when it does not parse or is of a version to come: some of it carries keys. */
const OURS = /^\{[^{}]{0,200}"type"\s*:\s*"(?:hl|ledger)\./;
const URGENT = '__URGENT__::';

export function isWords(content: unknown): content is string {
  if (typeof content !== 'string') return false;
  let said = unwrapMessage(content).text.trimStart();
  if (said.startsWith(URGENT)) said = said.slice(URGENT.length).trimStart();
  said = said.replace(/^\[Forwarded\]\s*/, '');
  return said.trim() !== '' && !CARD.test(said) && !OURS.test(said) && !isControlContent(said);
}
