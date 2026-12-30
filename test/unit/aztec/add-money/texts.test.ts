/** Every sentence about adding money is translated, and none promises what is not true. */
import { describe, expect, it } from 'vitest';
import { ADD_MONEY_TEXT, ALL_ADD_MONEY_TEXTS } from '@/lib/aztec/add-money/texts';
import { readDictionary } from '@/lib/i18n/fragments';

describe('the words of adding money', () => {
  it.each(['es', 'de', 'ru', 'zh'] as const)('%s: every one has its translation', (l) => {
    const d = readDictionary(l);
    expect([...ALL_ADD_MONEY_TEXTS, 'Added from Ethereum'].filter((x) => typeof d[x] !== 'string' || !d[x] || d[x] === x)).toEqual([]);
  });
  it('promise no safety, no gain and no partnership', () => {
    for (const x of ALL_ADD_MONEY_TEXTS) expect(x).not.toMatch(/\bsafe\b|\bsecure\b|guarantee|risk.?free|\bearn\b|\bprofit\b|partner|official|backed by|insured|anonymous/i);
  });
  it('the consent says what is public, who checks, and that money can be lost', () => {
    for (const x of ['my Ethereum address, this Aztec account and the amount', 'Shield checks my Ethereum address', 'no independent firm has audited', 'could be lost']) expect(ADD_MONEY_TEXT.ack).toContain(x);
  });
});
