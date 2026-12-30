'use client';
/** The keyboard inside whatever is open, for the whole app (lib/ui/dialog-focus.ts). Draws nothing. */
import { useEffect } from 'react';
import { watchDialogs } from '@/lib/ui/dialog-focus';

export function DialogFocus() {
  useEffect(() => watchDialogs(), []);
  return null;
}
