/**
 * Three public deposits that Shield's portal took on Ethereum mainnet, read on 30 December 2026 at
 * https://eth.blockscout.com/api/v2/addresses/0x6c34d66633ffc36be2dfddc7b0c652fbb305e74c/logs (events
 * DepositToAztecPublic). The message computed by this wallet, with the pinned portal, bridge and rollup version, must
 * be the one Ethereum recorded for each. With one wrong pin, none matches.
 */
import { describe, expect, it } from 'vitest';
import { depositMessageHash } from '@/lib/aztec/add-money/deposit';
import { shieldPins } from '@/lib/aztec/add-money/pins';

const REAL = [
  { tx: '0xb937c0719aa23e99c5c4dbf7db04f263040d560463afd93e4efc05ab807f9817', block: 26550509, to: '0x043fcce8e29f5fa77ab087082de143870eac2f073a06cc2d5222b6d74f34dd18', amount: 4_477_500n, fee: 22_500n, secretHash: '0x0ffb3ed4bac5763061cecafd0da703564e0f7605f279727203ec0305a59ae507', key: '0x00e44c4e65371f082293bfdbab5d462a0c9417ea0094434f87fc9a7539f714ea', index: 1894n },
  { tx: '0x80e3f245d03e4115e30fbb91dee9a6e82aad282cfc85a1b5dce10adbb5c091ce', block: 26557400, to: '0x043fcce8e29f5fa77ab087082de143870eac2f073a06cc2d5222b6d74f34dd18', amount: 1n, fee: 0n, secretHash: '0x1f40a7c324aa1785e546ee545d83d41987ec2d7bb29cbe2814e5ad0e21109d5c', key: '0x0091b09dca6a064bb57f55069c2829927678bd6b1e9219723ac1c5dc91796084', index: 1936n },
  { tx: '0xcab6da1a2423424b3aecd75cf3df209e955472383017d4f4164c5993bc718172', block: 26528598, to: '0x241c0838cf4226a4449939e51e0ad822cbfdc881d06b3a8c3d5d8d4007b042fb', amount: 1n, fee: 0n, secretHash: '0x2c0a5b80832e83b07d147cd85f7e1aea02590084a6e95555c6510a8e67797516', key: '0x004a4e9f5de2a249c442de12acaea3c6e5eb936dbe8489fd5a11ef61d7f5f731', index: 1790n },
];

describe('real deposits of Shield\'s portal', () => {
  const pins = shieldPins()!;
  const hash = (d: (typeof REAL)[number], over: Partial<typeof pins> = {}) => depositMessageHash({ ...pins, ...over }, { to: d.to, net: d.amount, secretHash: d.secretHash, leafIndex: d.index });

  it.each(REAL)('$tx has the message computed here', async (d) => expect(await hash(d)).toBe(BigInt(d.key)), 60_000);
  it('and none does with another portal, bridge, chain or rollup version', async () => {
    for (const over of [{ l1Portal: pins.usdc }, { l2Bridge: pins.l2Token }, { l1ChainId: 2 }, { rollupVersion: 1 }]) expect(await hash(REAL[0], over)).not.toBe(BigInt(REAL[0].key));
  });
  it('the fee was the 0.5% the screen shows, within the pinned limit', () => {
    const [d] = REAL;
    expect((d.fee * 10_000n) / (d.amount + d.fee)).toBe(50n);
    expect(50).toBeLessThanOrEqual(pins.maxFeeBps);
  });
});
