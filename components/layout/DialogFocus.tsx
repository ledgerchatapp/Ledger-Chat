'use client';
/** The keyboard, for the whole app: inside whatever is open (lib/ui/dialog-focus.ts), and past the menu. Draws nothing. */
import { useEffect } from 'react';
import { watchDialogs } from '@/lib/ui/dialog-focus';
import { watchSkipLink } from '@/lib/ui/skip-link';

export function DialogFocus() {
  useEffect(() => watchDialogs(), []);
  useEffect(() => watchSkipLink(), []);
  return null;
}
