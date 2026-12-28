/**
 * lib/i18n/network.ts: what the app says of the network that carries the messages.
 *
 * The texts of the app name XMTP, which carries them today. In a build for our own engine (lib/wire/config.ts) that would be a lie from
 * the first minute, in five languages. messages/wire.json has each of those texts as it has to be then, and it is put over the dictionary
 * here, in one place: no screen has to know. In any other build this gives back what it was given.
 *
 * test/unit/i18n/network.test.ts fails when a text names XMTP and has no pair there.
 */
import { wireConfig } from '@/lib/wire/config';
import type { Locale } from './locales';
import type { Messages } from './runtime';

export type NetworkTexts = Record<string, Record<Locale, string>>;
const made = new Map<Locale, { of: Messages; messages: Messages }>();

export function withNetwork(messages: Messages, texts: NetworkTexts, locale: Locale): Messages {
  return { ...messages, ...Object.fromEntries(Object.entries(texts).map(([text, says]) => [text, says[locale]])) };
}

/** Also for English, which has no dictionary because the text is its own source: here the text is another. */
export async function onOurNetwork(locale: Locale, messages: Messages, on = Boolean(wireConfig())): Promise<Messages> {
  if (!on) return messages;
  const hit = made.get(locale);
  if (hit?.of === messages) return hit.messages;
  const now = withNetwork(messages, (await import('./messages/wire.json')).default as NetworkTexts, locale);
  // The file of texts is named after what is in it, and it is made again if this is another object (lib/i18n/dictionary-file.ts).
  made.set(locale, { of: messages, messages: now });
  return now;
}
