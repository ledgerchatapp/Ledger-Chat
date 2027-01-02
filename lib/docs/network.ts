/**
 * lib/docs/network.ts: what the documentation says of the network that carries the messages (lib/i18n/network.ts does it for the app).
 *
 * The pages name XMTP, which carries the messages today. In a build for our own engine (lib/wire/config.ts) lib/i18n/docs/wire.json, with
 * each of those texts as it has to be then and in five languages, is put over the dictionary of the reader. It also has the few that do not
 * name XMTP and would stop being true that day, such as «No message goes through our server». In any other build nothing changes.
 *
 * The texts that bind (ENGLISH_ONLY_SLUGS) are not here: counsel and the operator change them (OD-8).
 * test/unit/i18n/docs-network.test.ts fails when a page names XMTP and has no pair there.
 */
import { wireConfig } from '@/lib/wire/config';
import type { Locale } from '@/lib/i18n/locales';

type Dictionary = Record<string, string>;

export async function docsOnOurNetwork(locale: Locale, dict: Dictionary, on = Boolean(wireConfig())): Promise<Dictionary> {
  if (!on) return dict;
  const texts = (await import('@/lib/i18n/docs/wire.json')).default as Record<string, Record<Locale, string>>;
  return { ...dict, ...Object.fromEntries(Object.entries(texts).map(([text, says]) => [text, says[locale]])) };
}
