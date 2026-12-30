'use client';
import { useCallback } from 'react';
import { useUrlLocale } from '@/lib/i18n/client';
import { inLanguage } from './languages';

/** Links that stay in the language of the address: at /es/docs/overview, '/docs/pin' is '/es/docs/pin'. On the server: getHref (lib/seo/url-language.ts). */
export function useHref(): (href: string) => string {
  const locale = useUrlLocale();
  return useCallback((href: string) => inLanguage(locale, href), [locale]);
}
