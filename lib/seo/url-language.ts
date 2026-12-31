import { headers } from 'next/headers';
import { LOCALES, normalizeLocale, type Locale } from '@/lib/i18n/locales';
import { inLanguage, isReading, isTranslated, PAGE_HEADER, URL_LANGUAGE_HEADER } from './languages';

/** The language that the address names (/es/…), or null when it names none. Server only; in the browser, useHref (lib/seo/useHref.ts). */
export const urlLanguage = async (): Promise<Locale | null> => normalizeLocale((await headers()).get(URL_LANGUAGE_HEADER));

/** Links that stay in the language of the address. */
export async function getHref(): Promise<(href: string) => string> {
  const locale = await urlLanguage();
  return (href) => inLanguage(locale, href);
}

/** The languages that this page is written in, when they are not all of them: what the picker offers there. */
export async function pageLanguages(): Promise<readonly Locale[] | undefined> {
  const page = (await headers()).get(PAGE_HEADER) ?? '';
  return isReading(page) ? LOCALES.filter((l) => isTranslated(page, l)) : undefined;
}
