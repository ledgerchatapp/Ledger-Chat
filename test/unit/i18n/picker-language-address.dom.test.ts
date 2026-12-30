// @vitest-environment jsdom
/** The picker of the site at an address that names its language (lib/seo/languages.ts): the same page in the new one. Anywhere else it reloads, as always. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/lib/i18n/client';
import { inLanguage, pageInLanguage } from '@/lib/seo/languages';

const real = window.location;
afterEach(() => { Object.defineProperty(window, 'location', { configurable: true, value: real }); });
const pick = (address: string, next: 'en' | 'es' | 'de' | 'zh') => {
  const u = new URL(address, 'https://ledgerchat.org'), assign = vi.fn(), reload = vi.fn();
  Object.defineProperty(window, 'location', { configurable: true, value: { protocol: u.protocol, pathname: u.pathname, search: u.search, hash: u.hash, assign, reload } });
  setLocale(next);
  return assign.mock.calls[0]?.[0] ?? (reload.mock.calls.length ? 'reload' : 'nothing');
};

describe('the language picker', () => {
  it('goes to the same page in the new language, with what the address carried', () => {
    expect([pick('/es', 'de'), pick('/es', 'en'), pick('/es/docs/pin?x=1#y', 'zh'), pick('/zh/trust', 'en')]).toEqual(['/de', '/', '/zh/docs/pin?x=1#y', '/trust']);
    for (const p of ['/es', '/es/docs/pin', '/es/trust']) expect(pick(p, 'de')).toBe(inLanguage('de', pageInLanguage(p)!.path));
  });
  it('reloads where the address names none', () => {
    for (const p of ['/', '/connect', '/chat', '/essays', '/docs/pin']) expect(pick(p, 'de'), p).toBe('reload');
  });
});
