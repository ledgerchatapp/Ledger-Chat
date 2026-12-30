/**
 * lib/chat/secret-chat.ts: a secret chat is of the two people in it (30 Dec 2026, the operator's decision).
 *
 * Either of them turns it on or off, and the other one's app does the same. It used to be each one's own: one thought that the chat
 * was secret, and what the other wrote stayed. It travels as a message of the chat, so our server does not know it. The last one
 * counts, by when it was sent: the messages of a chat can be read again, or arrive late.
 */

/** Each message of a secret chat lasts this long once it is read. */
export const SECRET_SECONDS = 15;
/** Every client hides and skips what starts with __SIGNAL_, also the versions from before this one. */
export const SECRET_SIGNAL = '__SIGNAL_SECRET_V1__';

export const secretSignal = (on: boolean): string => `${SECRET_SIGNAL}${on ? 'on' : 'off'}`;
/** What a message says about the secret chat, or null when it says nothing of it. */
export function readSecretSignal(content: unknown): boolean | null {
  return content === `${SECRET_SIGNAL}on` ? true : content === `${SECRET_SIGNAL}off` ? false : null;
}
