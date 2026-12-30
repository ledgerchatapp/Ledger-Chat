import { headers } from 'next/headers';
import { normalizeLocale, type Locale } from '@/lib/i18n/locales';
import { inLanguage, URL_LANGUAGE_HEADER } from './languages';

/** The language that the address names (/es/…), or null when it names none. Server only; in the browser, useHref (lib/i18n/client.tsx). */
export const urlLanguage = async (): Promise<Locale | null> => normalizeLocale((await headers()).get(URL_LANGUAGE_HEADER));

/** Links that stay in the language of the address. */
export async function getHref(): Promise<(href: string) => string> {
  const locale = await urlLanguage();
  return (href) => inLanguage(locale, href);
}
