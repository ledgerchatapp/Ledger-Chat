/**
 * A screen that no measure opens is a screen whose faults nobody sees: on 31 Dec 2026 a channel of a community had no room for its posts, and nine
 * pages and nineteen sheets were in no list. scripts/ui/superficies.json has what is missing, and here it only gets shorter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { census } from '../../../scripts/ui/superficies.mjs';

const now = census(), known = JSON.parse(readFileSync('scripts/ui/superficies.json', 'utf8')) as { pages: string[]; surfaces: string[] };

describe('every screen has a scene that the measures open', () => {
  it('a new page is in PAGES (scripts/ui/brand-audit.mjs)', () => { expect(now.pages.missing.filter((p) => !known.pages.includes(p))).toEqual([]); });
  it('a new sheet, dialog or menu is reached by a harness (components/chat/e2e)', () => { expect(now.surfaces.missing.filter((p) => !known.surfaces.includes(p))).toEqual([]); });
  it('what got its scene leaves the list: node scripts/ui/superficies.mjs --write', () => {
    expect(known.pages.filter((p) => !now.pages.missing.includes(p))).toEqual([]);
    expect(known.surfaces.filter((p) => !now.surfaces.missing.includes(p))).toEqual([]);
  });
  it('the count is a count: it sees the pages and the sheets that there are', () => {
    expect(now.pages.all).toBeGreaterThan(50); expect(now.surfaces.all).toBeGreaterThan(60);
    expect(now.surfaces.missing).toContain('components/terminal/LedgerChatV2.tsx'); // the whole chat cannot be drawn alone
    expect(now.surfaces.missing).not.toContain('components/communities/MemberSheet.tsx');
  });
});
