import { getServerLocale } from '@/lib/i18n/server';
import type { Reading } from './pages/types';

/** The language of a page of lib/seo/pages, which is in two (lib/i18n/server.ts gives no other there). Server only. */
export const getReading = async (): Promise<Reading> => ((await getServerLocale()) === 'es' ? 'es' : 'en');
