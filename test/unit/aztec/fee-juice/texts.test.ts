/** Every sentence about AZTEC on its way is translated, says where the money is, and promises nothing. */
import { describe, expect, it } from 'vitest';
import { FEE_DEPOSIT_MESSAGES } from '@/lib/aztec/fee-juice-deposits';
import { ALL_FEE_TEXTS, FEE_DEPOSIT_WHY } from '@/lib/aztec/fee-juice-texts';
import { readDictionary } from '@/lib/i18n/fragments';

const ALL = [...Object.values(FEE_DEPOSIT_MESSAGES), ...ALL_FEE_TEXTS];
/** Where the AZTEC may already have left: none of these may say that it is still in the wallet. */
const MAY_HAVE_LEFT = ['open', 'unconfirmed', 'unclear'] as const;

describe('the words of a Fee Juice deposit', () => {
  it.each(['es', 'de', 'ru', 'zh'] as const)('%s: every one has its translation', (l) => {
    const d = readDictionary(l);
    expect(ALL.filter((x) => typeof d[x] !== 'string' || !d[x] || d[x] === x)).toEqual([]);
  });
  it('one that stopped before the wallet says where the AZTEC is; one that may have left never says that it is there', () => {
    for (const [k, m] of Object.entries(FEE_DEPOSIT_MESSAGES)) {
      if ((MAY_HAVE_LEFT as readonly string[]).includes(k)) expect(m, k).not.toMatch(/still in|still there|Nothing was moved|was not made/);
      else if (k !== 'amount') expect(m, k).toMatch(/Nothing was moved|still in your Ethereum wallet|still there|Nothing is lost|was not made/);
    }
    expect(FEE_DEPOSIT_WHY.unknown).toContain('probably');
  });
  it('promise no safety, no gain and no partnership', () => {
    for (const x of ALL) expect(x).not.toMatch(/\bsafe\b|\bsecure\b|guarantee|risk.?free|\bearn\b|\bprofit\b|partner|official|insured|anonymous/i);
  });
});
