/** The page to sign in is drawn at 67 % on a computer, on purpose; from 26 to 31 Dec 2026 a phone held sideways and a tablet got it too, with letters of 8 to 10 px. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the smaller scale of the sign-in is only for a computer with a wide window, in the two places that decide it', () => {
  const css = readFileSync('app/globals.css', 'utf8'), at = css.search(/\szoom: 0\.67;/), media = css.slice(css.lastIndexOf('@media', at), css.indexOf('{', css.lastIndexOf('@media', at))).trim();
  expect(css.match(/\szoom: 0\.67;/g)).toHaveLength(1);
  expect(media).toBe('@media screen and (min-width: 980px) and (pointer: fine)');
  expect(readFileSync('components/layout/ZoomWrapper.tsx', 'utf8')).toContain('isZoomTarget && window.innerWidth >= 980 && !isTouch');
});
