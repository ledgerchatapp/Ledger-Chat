/** A menu is wholly inside the screen, whatever it holds (lib/ui/keep-inside.ts, 31 Dec 2026). */
import fs from 'node:fs';
import { expect, it } from 'vitest';
import { insideOf } from '@/lib/ui/keep-inside';

const phone = { width: 390, height: 664 }, menu = { width: 290, height: 600 };
it('where it was pressed, if it fits', () => expect(insideOf({ x: 40, y: 20 }, { width: 200, height: 300 }, phone)).toEqual({ left: 40, top: 20 }));
it('moved until its last line and its right side are inside', () => {
  const { left, top } = insideOf({ x: 380, y: 500 }, menu, phone);
  expect(left + menu.width).toBeLessThanOrEqual(phone.width - 12); expect(top + menu.height).toBeLessThanOrEqual(phone.height - 12);
});
it('one that is taller than the screen begins at the top, and is scrolled', () => expect(insideOf({ x: 0, y: 300 }, { width: 100, height: 900 }, phone)).toEqual({ left: 12, top: 12 }));
it('no menu of the chat is placed by a size written by hand', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  expect(chat).not.toMatch(/(?:innerHeight|innerWidth|\bv[hw]) - \d{3}/); expect(chat.match(/keepInside\(el, /g)).toHaveLength(3);
});
