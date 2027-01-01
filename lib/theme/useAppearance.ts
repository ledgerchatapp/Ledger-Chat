'use client';

import { useSyncExternalStore } from 'react';
import { currentAppearance, onAppearance, type Appearance } from './appearance';

/** For what no stylesheet paints: the theme of a chat, a canvas, the switch itself. The server always answers light. */
export const useAppearance = (): Appearance => useSyncExternalStore(onAppearance, currentAppearance, () => 'light');
