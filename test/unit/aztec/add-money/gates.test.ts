/** Adding money is off until the build says on and a person recorded that every pinned value was read on chain. */
import { describe, expect, it } from 'vitest';
import registry from '../../../../deployments/aztec-mainnet.json';
import { addMoneyAvailability } from '@/lib/aztec/add-money/flag';
import { shieldPins } from '@/lib/aztec/add-money/pins';
import { CUSDC_ADDRESS } from '@/lib/payments/cusdc-public';

const copy = (change: (r: any) => void) => { const r = structuredClone(registry) as any; change(r); return r; };

describe('the pinned values', () => {
  it('parse, are for the network we run on, and mint the cUSDC the wallet shows', () => {
    const p = shieldPins()!;
    expect([p.l1ChainId, p.rollupVersion]).toEqual([registry.network.l1ChainId, registry.network.rollupVersion]);
    expect(p.l2Token.toLowerCase()).toBe(CUSDC_ADDRESS.toLowerCase());
    expect(p.apiUrl).toBe('https://shield.human.tech');
  });
  it.each<[string, (p: any, r: any) => void]>([
    ['another chain', (p) => { p.l1ChainId = 11155111; }], ['another Aztec version', (p) => { p.rollupVersion = 1; }], ['a short address', (p) => { p.l1Portal = '0x12'; }], ['the zero address', (p) => { p.l1Portal = `0x${'0'.repeat(40)}`; }],
    ['no class', (p) => { delete p.l2BridgeClass; }], ['another token', (p) => { p.l2Token = `0x${'1'.repeat(64)}`; }], ['a fee limit above 5%', (p) => { p.maxFeeBps = 501; }], ['plain http', (p) => { p.apiUrl = 'http://shield.human.tech'; }],
    ['an address with a path', (p) => { p.apiUrl = 'https://shield.human.tech/x'; }], ['no date', (p) => { p.readOn = 'soon'; }], ['no answer to verifiedOnChain', (p) => { p.verifiedOnChain = 'yes'; }], ['no cUSDC in the registry', (_p, r) => { r.plannedTokens = []; r.tokens = []; }],
  ])('refuse %s', (_n, change) => expect(shieldPins(copy((r) => change(r.shield.pins, r)))).toBeNull());
  it('refuse a registry with no entry', () => { expect(shieldPins({})).toBeNull(); expect(shieldPins(null)).toBeNull(); });
});

describe('the switch', () => {
  const verified = copy((r) => { r.shield.pins.verifiedOnChain = true; });
  it('is on only with both', () => {
    expect(addMoneyAvailability('on', verified)).toMatchObject({ ok: true, newDeposits: true });
    expect(addMoneyAvailability('finish', verified)).toMatchObject({ ok: true, newDeposits: false });
    expect(addMoneyAvailability('finish', copy((r) => { r.shield.pins.verifiedOnChain = false; }))).toEqual({ ok: false, reason: 'pins-unverified' });
    expect(addMoneyAvailability(undefined, verified)).toEqual({ ok: false, reason: 'flag-off' });
    for (const v of ['', 'true', 'ON', '1', 'pilot']) expect(addMoneyAvailability(v, verified)).toEqual({ ok: false, reason: 'flag-off' });
    expect(addMoneyAvailability('on', copy((r) => { r.shield.pins.verifiedOnChain = false; }))).toEqual({ ok: false, reason: 'pins-unverified' });
    expect(addMoneyAvailability('on', {})).toEqual({ ok: false, reason: 'pins-missing' });
  });
});
