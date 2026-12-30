/**
 * Four deposits that somebody made on Ethereum mainnet, read there on 30 December 2026 ("Add money preflight", run 52794529138). The message
 * computed here has to be the one that Aztec's own contracts wrote down: with another one no deposit of Fee Juice is made nor shown. The
 * first formula had the portal as the sender, agreed with the double of the Inbox that the tests had, and was wrong for all four.
 */
import { describe, expect, it } from 'vitest';
import { feeMessageHash, feePins } from '@/lib/aztec/fee-juice-deposits';

const REAL = [
  ['0x1d1c0f7a0793099c942bf5cb24dd0d50ae7a0a6a042f170351230209f7800a4a', '0x205733efcfe22a5b03bf1a905369df429fb5a0dac184ab1dec416a602fd04d90', 1243838487925036770747n, '0x0f4548c7a82935971ce393e7f3b2ee834fd1e3b065362f093f484b6a5f0ec545', 2909n, '0x00420c2579831b37d10923560765c08c90d52497a38b0f21c15a64d4582a88f1'],
  ['0xbb19c35662f5699437ae9dd567d6c067ece3092a9a57eb4d8071907ce5f95b17', '0x0516ebb4f9c7988eb3cf6dd9459a47556f7a92db06b17cfa47ffb37fd35c6915', 1263380715359792038166n, '0x1397cac3e1a6e0fd73dfd2370b4c39350c5b4b49bbf9fd12713951d97593d8a9', 2934n, '0x00b0f6edc5cf6ea6be639ec69b481e8f3b6e54c42cf722c126d75a04ce285078'],
  ['0x69245f985feb618b3336c759f49e4fdc93833ecf944520e5155a54a2a2913d41', '0x27fb71344b1d6e06d8427fd3bbd26878c6906ef6fda47f3b8a73e17c47c0f715', 1325290436150177067020n, '0x2bc58b3abeb3e75383d825daab0498533442d90216d37c8070c650a04df12269', 2956n, '0x00b1f3e6a70fc76ff1b22fac9b383978ec9feb73989aa50b624626254be2f2f5'],
  ['0xba5f89d80623234869acf8f219029189919bb6628d5486facec8a60fcfeca3ad', '0x15cd6b14759b315baf74cd8f5934fa951ad9a2336e2968038835e84e1261612b', 60000000000000000000n, '0x1f8eff65d91ed781c2e7a28a2ff99b7f7506b7293121b5ffcf3cd339c84d2250', 2995n, '0x001417eacc9960bcf6b1f5fd1a56ec6caa1bf20b88376549a5f8ea6210bda2d8'],
] as const;

describe('real deposits of Fee Juice', () => {
  it.each(REAL)('%s', async (_tx, to, amount, secretHash, leafIndex, key) => {
    expect(await feeMessageHash(feePins(), { to, amount, secretHash, leafIndex })).toBe(BigInt(key));
  });
});
