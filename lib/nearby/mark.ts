/**
 * lib/nearby/mark.ts: the questions that every message and every page may ask, without loading anything else.
 */
export const HERE = 'hl:near-here';
/** The Android app with nearby messages has answered in this browser. Everywhere else none of lib/nearby is loaded. */
export const nearHere = (): boolean => { try { return localStorage.getItem(HERE) === '1'; } catch { return false; } };
/** Any message with keys of nearby messages (pair.ts), well made or not: the chat never shows one. */
export const isNearMessage = (c: unknown): boolean => typeof c === 'string' && /^\s*\{"type":"hl\.near_/.test(c);
/**
 * What a person typed, without what the chat adds before it: disappearing, thread and quote, in that order (executeSend).
 * Each ends at its first `__::`, where the chat cuts it too (MessageBubble): what follows is read as the chat would read it.
 * '' when it is anything else: a call, a payment, a card, a reaction. Only words go by Bluetooth, and only words are read from it.
 */
export function wordsOf(text: string): string {
  const t = text.replace(/^__BURN_\d{1,9}__::/, '').replace(/^__THREAD__[\w-]{1,140}__::/, '').replace(/^__REPLY__[\w-]{1,140}__SNIPPET__[^]{0,200}?__::/, '');
  return /^\s*(?:__|\{\s*"|\[\s*[{"[])/.test(t) ? '' : t.trim() ? t : '';
}
