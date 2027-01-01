'use client';
/**
 * The script of the <head> has put the mode before the first paint. When the page is drawn again from nothing in the browser (a page that is
 * not there, an error of the whole page), that script does not run and <html> comes back light: this puts it as it was.
 */
import { useLayoutEffect } from 'react';
import { applyAppearance, currentAppearance, keptAppearance } from '@/lib/theme/appearance';

export function AppearanceKeeper() {
  useLayoutEffect(() => { if (keptAppearance() !== currentAppearance()) applyAppearance(keptAppearance()); }, []);
  return null;
}
