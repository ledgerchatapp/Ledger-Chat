/** lib/guess/open.ts: asks the chat to open Guess me (components/guess/GuessHost.tsx): a card, the menu of the composer, `/guess` or the list of chats. */
import type { Code } from './game';
import type { Who } from './store';

/**
 * NEXT_PUBLIC_GUESS: "0" and a new deploy take its doors away (the list, the + menu, `/guess`, Settings). On for everybody otherwise. The
 * page and the cards stay either way: links that people have already sent have to open.
 */
export const guessOn = (value: string | undefined = process.env.NEXT_PUBLIC_GUESS): boolean => value?.trim() !== '0';

export const GUESS_OPEN_EVENT = 'ledger:guess-open';
export interface GuessOpen { /** The game in a message, and who sent it. */ code?: Code; who?: Who; /** From the list of chats: with no chat in mind. */ home?: boolean }
export const openGuess = (what: GuessOpen = {}): void => { window.dispatchEvent(new CustomEvent<GuessOpen>(GUESS_OPEN_EVENT, { detail: what })); };
