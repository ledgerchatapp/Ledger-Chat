import { headers } from 'next/headers';
import { HTML_LANG, LOCALE_NAMES, LOCALES } from '@/lib/i18n/locales';
import { inLanguage, isTranslated, PAGE_HEADER } from '@/lib/seo/languages';

/**
 * The same page at its address in each language, as links that a crawler follows (30 Dec 2026). English has no address of its own: the one
 * with no language answers in the language of whoever asks, so the way back to it is the picker of the header, which remembers the choice.
 */
export async function LanguageLinks({ label, className }: { label: string; className?: string }) {
  const page = (await headers()).get(PAGE_HEADER) ?? '/', path = isTranslated(page) ? page : '/';
  return (
    <nav aria-label={label} className={className}>
      {LOCALES.filter((l) => l !== 'en' && isTranslated(path, l)).map((l) => <a key={l} href={inLanguage(l, path)} hrefLang={HTML_LANG[l]} lang={HTML_LANG[l]}>{LOCALE_NAMES[l]}</a>)}
    </nav>
  );
}
