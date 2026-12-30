'use client';
import { usePathname } from 'next/navigation';
import { withoutLanguage } from '@/lib/seo/languages';

/** The address of the page with no language: on /es/trust the server draws /trust and the browser reads /es/trust, and every list of pages has the first. */
export const usePagePath = (): string => withoutLanguage(usePathname() ?? '/');
