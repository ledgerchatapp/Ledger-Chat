/**
 * What the open wallet lends to adding money (client.ts addMoneyHost): nothing while it is off or cUSDC is not there,
 * every rule asked before a new deposit, and the last step as one transaction: Shield's claim first, then the move to
 * the private balance.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPARE_SERVERS } from '@/lib/aztec/l1-logs';
import registry from '../../../../deployments/aztec-mainnet.json';

vi.setConfig({ testTimeout: 60_000 });
// Alpha, with cUSDC in its slot, as the build of ledgerchat.org has it. Read once, when the settings load.
vi.hoisted(() => Object.assign(process.env, {
  NEXT_PUBLIC_AZTEC_NETWORK: 'alpha', NEXT_PUBLIC_AZTEC_ALPHA_ENABLED: 'true',
  NEXT_PUBLIC_AZTEC_TOKENS: JSON.stringify({ CUSDC: { address: '0x30112e52178143b74cf6037d047bbba924f4b0db8aab587a340aacfc6ecb4f38', symbol: 'cUSDC', decimals: 6 } }),
}));
const m = vi.hoisted(() => ({ value: vi.fn(async () => {}), beta: vi.fn(async () => {}), flag: vi.fn() }));
vi.mock('@/lib/aztec/add-money/flag', () => ({ addMoneyAvailability: m.flag }));
vi.mock('@/lib/aztec/value-mode', async (real) => ({ ...(await real<object>()), assertNewValueAllowed: m.value }));
vi.mock('@/lib/beta/cusdc-beta-client', async (real) => ({ ...(await real<object>()), assertCusdcBetaAllows: m.beta }));

const CUSDC = registry.shield.pins.l2Token;
const ME = '0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42';

async function open(over: Record<string, unknown> = {}) {
  const { shieldPins } = await import('@/lib/aztec/add-money/pins');
  const pins = shieldPins()!;
  m.flag.mockReturnValue({ ok: true, pins, newDeposits: true });
  const { AztecAddress } = await import('@aztec-labs/aztec.js/addresses');
  const { Contract } = await import('@aztec-labs/aztec.js/contracts');
  const { loadStandardsTokenArtifact } = await import('@/lib/aztec/standards-token');
  const { getPrivateWallet } = await import('@/lib/aztec/wallet/client');
  const { setCusdcBetaVisibility } = await import('@/lib/aztec/wallet/config');
  setCusdcBetaVisibility('send'); // a member of the closed beta
  const w = getPrivateWallet() as unknown as Record<string, any>;
  const me = AztecAddress.fromStringUnsafe(ME);
  const token = await Contract.at(AztecAddress.fromStringUnsafe(CUSDC), await loadStandardsTokenArtifact(), { registerContract: async () => {} } as never);
  Object.assign(w, {
    me, wallet: {}, sdk: {}, node: {}, claimSecrets: [11n, 12n], tokens: new Map([['CUSDC', token]]), inflight: 0,
    snapshot: { phase: 'ready', balances: [{ key: 'CUSDC', privateUnits: 4_000_000n, publicUnits: 555_692n }], activity: [], busy: false },
    dialectOf: () => 'aztec-standards', refresh: vi.fn(async () => {}), assertSameNetwork: vi.fn(async () => {}), assertNodeStillPinned: vi.fn(async () => {}),
    maxFeesPerGas: async () => ({ feePerDaGas: 0n, feePerL2Gas: 10n }), refreshFeeJuice: async () => ({ balance: 30_000_000n }), ...over,
  });
  return { w, me, pins, token, setCusdcBetaVisibility };
}
// Node, not a simulated browser: Aztec's hash runs in WebAssembly, which does not take jsdom's arrays. It is loaded
// first, as Node loads it; the wallet then only asks that there is a page.
beforeAll(async () => { await (await import('@/lib/aztec/add-money/deposit')).depositSecret(1n, ME, 0); });
beforeEach(() => { for (const g of ['window', 'document']) vi.stubGlobal(g, { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' }); });
afterEach(() => { vi.unstubAllGlobals(); for (const f of Object.values(m)) f.mockReset(); });

describe('what the wallet lends', () => {
  it('nothing while it is off, the wallet is closed, or cUSDC is not in it', async () => {
    const { w, setCusdcBetaVisibility } = await open();
    expect(w.addMoneyHost()).not.toBeNull();
    setCusdcBetaVisibility('hidden'); // left the beta with the wallet open
    expect(w.addMoneyHost()).toBeNull();
    setCusdcBetaVisibility('exits'); // the beta is over: what is on its way can be finished
    expect(w.addMoneyHost()).not.toBeNull();
    m.flag.mockReturnValueOnce({ ok: false, reason: 'flag-off' });
    expect(w.addMoneyHost()).toBeNull();
    const ready = w.snapshot;
    w.snapshot = { ...ready, phase: 'locked' };
    expect(w.addMoneyHost()).toBeNull();
    w.snapshot = ready;
    w.tokens = new Map();
    expect(w.addMoneyHost()).toBeNull();
    w.tokens = new Map([['CUSDC', {}]]);
    w.claimSecrets = [];
    expect(w.addMoneyHost()).toBeNull();
  });

  it('a new deposit asks the pause, the beta and the network; finishing one asks only the network', async () => {
    const { w } = await open();
    const host = w.addMoneyHost();
    expect(host.spares).toBe(SPARE_SERVERS); // or a refusal of the app's own server of Ethereum stops every deposit
    await host.assertCanDeposit();
    expect([m.value, m.beta, w.assertSameNetwork, w.assertNodeStillPinned].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
    expect(m.beta).toHaveBeenCalledWith('CUSDC');
    m.value.mockRejectedValue(new Error('paused'));
    await expect(host.assertCanDeposit()).rejects.toThrow('paused');
    await host.assertCanClaim();
    expect(m.value).toHaveBeenCalledTimes(2);
    w.assertNodeStillPinned.mockRejectedValue(new Error('another node'));
    await expect(host.assertCanClaim()).rejects.toThrow('another node');
  });

  it('counts public and private cUSDC, and Fee Juice exactly', async () => {
    const { w } = await open();
    const host = w.addMoneyHost();
    expect(await host.held()).toBe(4_555_692n);
    expect(w.refresh).toHaveBeenCalledOnce();
    expect(await host.canPay({ l2Gas: 3_000_000, daGas: 50_000 })).toBe(true); // 3M at 10 is exactly 30M
    expect(await host.canPay({ l2Gas: 3_000_001, daGas: 50_000 })).toBe(false);
    w.refreshFeeJuice = async () => ({ balance: 0n, privateBalance: 30_000_000n });
    expect(await host.canPay({ l2Gas: 3_000_000, daGas: 0 })).toBe(true);
    w.maxFeesPerGas = async () => null;
    expect(await host.canPay({ l2Gas: 1, daGas: 1 })).toBe(false); // a fee that is not known is not affordable
  });

  it('a balance that could not be read is not counted from an old one: no limit is worked out on it', async () => {
    const { w } = await open();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    w.refresh = Object.getPrototypeOf(w).refresh; // the real one: this wallet has no node to ask
    await expect(w.addMoneyHost().held()).rejects.toThrow('could not be read');
    expect(w.snapshot.balances[0].privateUnits).toBe(4_000_000n); // the screen keeps the last one
    vi.mocked(console.warn).mockRestore();
  });

  it('once another account is open in this tab, it neither reads its balance nor sends from it', async () => {
    const { w } = await open();
    const host = w.addMoneyHost();
    const { AztecAddress } = await import('@aztec-labs/aztec.js/addresses');
    w.run = vi.fn();
    const mine = w.me;
    for (const now of [AztecAddress.fromNumberUnsafe(5), null]) { // another one, or the wallet closed itself
      w.me = now;
      for (const ask of [() => host.held(), () => host.canPay({ l2Gas: 1, daGas: 1 }), () => host.assertCanDeposit(), () => host.assertCanClaim(), () => host.claimAndShield(1n, {})]) await expect(ask()).rejects.toMatchObject({ reason: 'account' });
    }
    expect(w.run).not.toHaveBeenCalled();
    w.me = mine;
    w.refresh = vi.fn(async () => { w.me = AztecAddress.fromNumberUnsafe(5); }); // it changes while the balance is read
    await expect(host.held()).rejects.toMatchObject({ reason: 'account' });
  });

  it('its secrets are its own: not the ones they come from, and the same every time', async () => {
    const { w } = await open();
    const [a, b, again] = [await w.addMoneyHost().secret(0), await w.addMoneyHost().secret(1), await w.addMoneyHost().secret(0)];
    expect(a).toBe(again);
    expect(new Set([a, b, 11n, 12n]).size).toBe(4);
    expect(JSON.stringify(Object.keys(w.addMoneyHost()))).not.toMatch(/claimSecrets|root|key/i);
  });
});

describe('the last step', () => {
  it('is one transaction: the claim, then the same amount to the private balance of the same account', async () => {
    const { w, me, pins } = await open();
    const ran: any[] = [];
    w.run = async (...a: any[]) => { ran.push(a); return { ok: true }; };
    const { claimInteraction } = await import('@/lib/aztec/add-money/claim');
    const claim = await claimInteraction(w.wallet, pins, { to: me, amount: 9_950_000n, secret: 5n, leafIndex: 1894n });
    await w.addMoneyHost().claimAndShield(9_950_000n, claim);
    const [kind, key, units, , build, , publicFee] = ran[0];
    expect([kind, key, units, publicFee]).toEqual(['add', 'CUSDC', 9_950_000n, true]);
    const payload = await build(w.tokens.get('CUSDC')).request();
    expect(payload.calls.map((c: any) => [c.to.toString(), c.name, c.type])).toEqual([[pins.l2Bridge, 'claim_public', 'public'], [CUSDC, 'transfer_public_to_private', 'private']]);
    expect(payload.calls[0].args.map((x: any) => x.toBigInt())).toEqual([BigInt(ME), 9_950_000n, 5n, 1894n]);
    expect(payload.calls[1].args.map((x: any) => x.toBigInt())).toEqual([BigInt(ME), BigInt(ME), 9_950_000n, 0n]);
  });
});
