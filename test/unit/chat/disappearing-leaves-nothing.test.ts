/**
 * A message that disappears used to leave the chat and stay under the person's name in the list, and on the disk (found by the swarm,
 * 30 Dec 2026). The whole way is tried in the real app by scripts/wire/two-people.mjs; here, the words that decide it.
 */
import { describe, expect, it } from 'vitest';
import { previewAfterDelete } from '@/lib/chat/cleared-chats';
import { DISAPPEARING_PREVIEW, disappears } from '@/lib/chat/unwrap-message';
import { PREVIEW_LABELS, previewWords } from '@/lib/i18n/preview';

describe('a message that disappears', () => {
  it('is known with its wrapper on, inside a reply, and without it by its time', () => {
    expect(disappears('__BURN_15__::4417')).toBe(true);
    expect(disappears('__REPLY__a__SNIPPET__b__::__BURN_60__::4417')).toBe(true);
    expect(disappears('4417', Date.now() + 15_000)).toBe(true);
    expect([disappears('4417'), disappears('4417', undefined), disappears('BURN')]).toEqual([false, false, false]);
  });
  it('has words of its own in the list, in the language of who reads', () => {
    expect(PREVIEW_LABELS).toContain(DISAPPEARING_PREVIEW);
    expect(previewWords(DISAPPEARING_PREVIEW, ((k: string) => `<${k}>`) as never)).toBe(`<${DISAPPEARING_PREVIEW}>`);
  });
  it('is not brought back to the list when the one after it is deleted', () => {
    const next = previewAfterDelete([{ id: '1', content: '4417', sentAtNs: 1, burnAtNs: 99 }, { id: '2', content: 'hola', sentAtNs: 2 }], '2', () => false);
    expect(next).toMatchObject({ kind: 'previous', burnAtNs: 99 });
  });
});
