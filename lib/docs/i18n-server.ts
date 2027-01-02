import 'server-only';
/**
 * lib/docs/i18n-server.ts — the documentation dictionary for the reader's language, on the server.
 * Each language is a separate JSON chunk loaded only when a page is rendered in it (lib/docs/i18n.ts).
 */
import { getServerLocale } from '@/lib/i18n/server';
import type { Locale } from '@/lib/i18n/locales';
import { translatorFrom, type Tr } from './i18n';
import { docsOnOurNetwork } from './network';

const LOADERS: Record<Exclude<Locale, 'en'>, () => Promise<{ default: Record<string, string> }>> = {
  es: () => import('@/lib/i18n/docs/es.json') as Promise<any>,
  ru: () => import('@/lib/i18n/docs/ru.json') as Promise<any>,
  de: () => import('@/lib/i18n/docs/de.json') as Promise<any>,
  zh: () => import('@/lib/i18n/docs/zh.json') as Promise<any>,
};

const cache = new Map<Locale, Tr>();

/** null for English: pages render as written, unless this build carries the messages on our own network (lib/docs/network.ts). */
export async function docsTranslator(): Promise<Tr | null> {
  return docsTranslatorFor(await getServerLocale());
}

/** The same for a language the caller chose (Settings › About › What's new, app/api/docs/whats-new). */
export async function docsTranslatorFor(locale: Locale): Promise<Tr | null> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const dict = await docsOnOurNetwork(locale, locale === 'en' ? {} : (await LOADERS[locale]()).default);
  if (locale === 'en' && !Object.keys(dict).length) return null;
  const tr = translatorFrom(dict);
  cache.set(locale, tr);
  return tr;
}
