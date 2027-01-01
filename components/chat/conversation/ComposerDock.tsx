'use client';
/**
 * What stands under the messages: the notices and the field to write. It is the only one that leaves room for the bar at the bottom of an
 * iPhone, and only with the keyboard closed: with it open that bar is not there.
 *
 * 1 January 2027: the dock and the row of the field both left that room, also over the keyboard. 75 px of page stood empty between the
 * field and the keys, and the messages had 71. (test/unit/chat/keyboard-room.test.ts; it is seen in /chat?e2e=conversation)
 */
import React, { type ReactNode } from 'react';

export function ComposerDock({ children }: { children: ReactNode }) {
  return <div className="hl-composer-dock sticky bottom-0 shrink-0 bg-transparent z-10">{children}</div>;
}
