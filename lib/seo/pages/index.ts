import { COMPARE_PAGES } from './compare';
import { GUIDES } from './guides';
import type { ReadingPage } from './types';

export { COMPARE_PAGES, GUIDES };
export * from './types';

export const READING_PAGES: readonly ReadingPage[] = [...COMPARE_PAGES, ...GUIDES];
export const readingPage = (path: string): ReadingPage | undefined => READING_PAGES.find((p) => p.path === path);
/** The hubs change when any of their pages does. */
export const newest = (pages: readonly ReadingPage[]): string => pages.map((p) => p.updated).sort().at(-1)!;
