/**
 * The last step (lib/aztec/add-money/claim.ts) on Aztec's own public virtual machine: a deposit made through Shield's
 * real portal bytecode is claimed as cUSDC's exact class, once, by nobody else and for no other amount; and the check
 * made before any money moves tells a bridge that would pay from one that would not.
 * What is not Shield's own here: the bridge on Aztec (avm.ts). Its class and its answer to the same check are read on
 * the real network by test/live/add-money-preflight.live.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { CLAIM_GAS, CLAIM_SELECTOR, MESSAGE_ABSENT, MESSAGE_CLAIMED, checkBridge, claimInteraction, claimOutcome } from '@/lib/aztec/add-money/claim';
import { DEPOSITS_FROM_BLOCK, depositMessageHash, depositSecret, depositStore, runDeposit, type DepositEntry } from '@/lib/aztec/add-money/deposit';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { WITNESS } from '@/lib/aztec/l1-logs';
import { STANDARDS_TOKEN_CLASS_ID } from '@/lib/aztec/standards-token';
import { openAztec, referenceBridge } from './avm';
import { ORIGIN, USDC, memory, openWorld, shieldService, type World } from './world';

// A whole local Ethereum, and Aztec's libraries on first use: slow to start on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
const other = AztecAddress.fromNumberUnsafe(777);
const ROOT = 0x1234567890abcdefn;
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e.message}`));

// The native machine is not built for Windows.
describe.skipIf(process.platform === 'win32')('from Ethereum to cUSDC', () => {
  let az: Awaited<ReturnType<typeof openAztec>>;
  let w: World;
  let bridge: any;
  let e: DepositEntry;
  const claimOf = async (over: Partial<{ to: any; amount: bigint; secret: bigint; leafIndex: bigint }> = {}) => ({ to: me, amount: BigInt(e.net), secret: await depositSecret(ROOT, me, e.index), leafIndex: BigInt(e.leafIndex!), ...over });
  const ctx = () => ({ node: az.node, pins: { ...w.pins, l2BridgeClass: bridge.currentContractClassId.toString() } });

  beforeAll(async () => {
    az = await openAztec();
    w = await openWorld({ l2Bridge: async (portal) => { bridge = await az.deployBridge(portal); return bridge.address.toString(); } });
    const client = w.as(w.person);
    const api = new ShieldApi(shieldService(w).ask);
    e = await runDeposit({
      l1: w.pub as any, pins: w.pins, me: me.toString(), secret: (i) => depositSecret(ROOT, me, i), store: depositStore(memory(), me.toString()), held: 0n,
      wallet: { account: w.person.address, chainId: 1, writeContract: (a) => client.writeContract(a) }, assertAllowed: async () => {}, canPayClaim: async () => true,
      checkBridge: () => checkBridge(ctx(), me), // the real check, before the real deposit
      permission: (amount, s) => api.permission({ l1Address: w.person.address, l2Address: me.toString(), origin: ORIGIN, chainId: 1, signMessage: (message) => client.signMessage({ message }) }, amount, s),
    }, 50n * USDC, 49_750_000n);
  }, 180_000);
  afterAll(async () => { await az?.close(); });

  it('the token is cUSDC\'s class on Alpha', () => expect(az.tokenClass).toBe(STANDARDS_TOKEN_CLASS_ID));

  it('before it arrives there is nothing to claim; then this claim, and no other, pays', async () => {
    expect(await claimOutcome(ctx(), await claimOf())).toBe('absent');
    await az.deliver(e.messageHash!);
    expect(await claimOutcome(ctx(), await claimOf())).toBe('claimable');
    expect(await claimOutcome(ctx(), await claimOf({ to: other }))).toBe('absent'); // the message names the account
    expect(await claimOutcome(ctx(), await claimOf({ amount: BigInt(e.amount) }))).toBe('absent'); // the amount before the fee
    expect(await claimOutcome(ctx(), await claimOf({ amount: BigInt(e.net) + 1n }))).toBe('absent');
    expect(await claimOutcome(ctx(), await claimOf({ secret: 5n }))).toBe('absent');
    expect(await claimOutcome(ctx(), await claimOf({ leafIndex: 1n }))).toBe('absent');
    expect(await az.balance(me)).toBe(0n); // asking pays nothing
  });

  it('pays the amount after the fee, once, and fits in the gas set aside', async () => {
    const c = await claimOf();
    const call = await (await claimInteraction(null, w.pins, c)).getFunctionCall();
    const r = await az.run(other, bridge.address, 'claim_public', [me, c.amount, new Fr(c.secret), new Fr(c.leafIndex)]); // even sent by someone else
    expect(call.args).toHaveLength(4);
    expect(await az.balance(me)).toBe(49_750_000n);
    expect(await az.balance(other)).toBe(0n);
    expect(r.gasUsed.totalGas.l2Gas).toBeLessThan(CLAIM_GAS.l2Gas / 2);
    expect(await claimOutcome(ctx(), c)).toBe('claimed');
  });

  it('the check before a deposit passes this bridge and refuses every other', async () => {
    const { bridgeAnswers } = await import('../../../live/add-money-checks');
    expect(await bridgeAnswers(az.node, ctx().pins)).toContain('answers as expected');
    expect(await reason(checkBridge(ctx(), me))).toBe('no error');
    expect(await reason(checkBridge({ ...ctx(), pins: { ...ctx().pins, l2BridgeClass: w.pins.l2BridgeClass } }, me))).toBe('bridge'); // another class
    expect(await reason(checkBridge({ ...ctx(), pins: { ...ctx().pins, l2Bridge: other.toString() as `0x${string}` } }, me))).toBe('bridge'); // nothing there
    // A contract with no such function: here, the token itself.
    const wrong = { ...ctx(), pins: { ...ctx().pins, l2Bridge: az.cusdc.address.toString(), l2BridgeClass: az.tokenClass as `0x${string}` } };
    expect(await claimOutcome(wrong, await claimOf())).toBe('refused');
    expect(await reason(checkBridge(wrong, me))).toBe('probe');
    // A node that is down, or that says a claim of nothing would pay.
    expect(await reason(checkBridge({ ...ctx(), node: { ...az.node, simulatePublicCalls: async () => { throw new Error('fetch failed'); } } }, me))).toBe('probe');
    expect(await reason(checkBridge({ ...ctx(), node: { ...az.node, simulatePublicCalls: async () => ({ debugLogs: [] }) } }, me))).toBe('probe');
  });
});

// The questions asked of the real networks (test/live/add-money-checks.ts), asked here of ones that answer well and badly.
describe('the live questions', () => {
  it('Ethereum: pass on this portal and its deposits, and fail on another or on a message that does not match', async () => {
    const f = await openWorld();
    const { appServerRemembers, portalAnswers, pastDepositsMatch, knownDepositsMatch } = await import('../../../live/add-money-checks');
    expect(await portalAnswers(f.pub, f.pins)).toContain('50 USDC give 49.75 cUSDC');
    await expect(portalAnswers(f.pub, { ...f.pins, l1Portal: f.person.address })).rejects.toThrow('no code');
    await expect(portalAnswers(f.pub, { ...f.pins, inbox: f.usdc })).rejects.toThrow(AddMoneyError);
    expect((await pastDepositsMatch(f.pub, f.pins)).seen).toBe(0);
    const client = f.as(f.person);
    const api = new ShieldApi(shieldService(f).ask);
    await runDeposit({
      l1: f.pub as any, pins: f.pins, me: me.toString(), secret: (i) => depositSecret(ROOT, me, i), store: depositStore(memory(), me.toString()), held: 0n,
      wallet: { account: f.person.address, chainId: 1, writeContract: (a) => client.writeContract(a) }, assertAllowed: async () => {}, canPayClaim: async () => true, checkBridge: async () => {},
      permission: (amount, s) => api.permission({ l1Address: f.person.address, l2Address: me.toString(), origin: ORIGIN, chainId: 1, signMessage: (message) => client.signMessage({ message }) }, amount, s),
    }, 5n * USDC, 4_975_000n);
    expect((await pastDepositsMatch(f.pub, f.pins)).seen).toBe(1);
    await expect(pastDepositsMatch(f.pub, { ...f.pins, l2Bridge: `0x${'11'.repeat(32)}` })).rejects.toThrow('is not the one computed here');
    // The same by its block, as on mainnet: right, with another bridge, and with a node that forgot it.
    const { blockNumber } = (await f.pub.getLogs({ address: f.pins.l1Portal as `0x${string}`, fromBlock: 0n })).at(-1)!; // before it, the portal's own beginning
    expect((await knownDepositsMatch(f.pub, f.pub, f.pins, [blockNumber!])).recent).toBe(1);
    await expect(knownDepositsMatch(f.pub, f.pub, { ...f.pins, l2Bridge: `0x${'11'.repeat(32)}` }, [blockNumber!])).rejects.toThrow('is not the one computed here');
    await expect(knownDepositsMatch(f.pub, { getLogs: async () => [] }, f.pins, [blockNumber!])).rejects.toThrow('and there is one');
    // And as the app asks for them, twice.
    const one = { block: blockNumber!, to: me.toString() };
    expect(await appServerRemembers(f.pub, f.pins, one)).toMatch(/\(1\) in \d+ ms \(1 questions\); and again in \d+ ms \(1 questions\)$/);
    await expect(appServerRemembers({ ...f.pub, getLogs: async () => [] }, f.pins, one)).rejects.toThrow('nobody could deposit');
  }, 60_000);

  it('a spare server of Ethereum: passes only when a page may read it, it has the old deposits, and gives most of what it is asked', async () => {
    const { spareAnswers } = await import('../../../live/add-money-checks');
    const known = { block: 26_550_509n, to: `0x${'0a'.repeat(32)}` };
    const pins = { ...(await openWorld()).pins };
    const page = (origin: string | null, status = 204) => (async () => new Response(null, { status, headers: { ...(origin ? { 'access-control-allow-origin': origin } : {}), 'access-control-allow-headers': 'Content-Type' } })) as unknown as typeof fetch;
    let asked = 0;
    const spare = (answers: (n: number) => boolean, deposits: any[] = []) => ({ url: 'https://spare.test', getBlockNumber: async () => DEPOSITS_FROM_BLOCK + 90_000n, getLogs: async (q: any) => { if (!answers(asked++)) throw new Error('timeout'); return [{ address: WITNESS.address, blockNumber: q.toBlock, args: {} }, ...deposits]; } });
    const secretHash = `0x${'0b'.repeat(32)}`;
    const key = await depositMessageHash(pins, { to: known.to, net: 1n, secretHash, leafIndex: 3n });
    const one = [{ address: pins.l1Portal, blockNumber: known.block, transactionHash: '0x', args: { to: known.to, amount: 1n, fee: 0n, secretHash, key, index: 3n } }];
    expect(await spareAnswers(spare(() => true, one), pins, known, ORIGIN, page('*'))).toContain('20 of 20 windows');
    asked = 0;
    expect(await spareAnswers(spare((n) => n % 4 !== 3, one), pins, known, ORIGIN, page(ORIGIN))).toMatch(/15 of 20 windows.*the others: timeout/);
    await expect(spareAnswers(spare(() => true, one), pins, known, ORIGIN, page(null))).rejects.toThrow('does not let a page read it');
    await expect(spareAnswers(spare(() => true, one), pins, known, ORIGIN, page('*', 403))).rejects.toThrow('does not let a page read it');
    await expect(spareAnswers(spare(() => true), pins, known, ORIGIN, page('*'))).rejects.toThrow('and there is one (it said none)');
    asked = 0;
    await expect(spareAnswers(spare((n) => n === 0, one), pins, known, ORIGIN, page('*'))).rejects.toThrow('Replace it');
  }, 60_000);

  it('Shield: pass only with a clean nonce and a refusal of who did not sign in', async () => {
    const { serviceAnswers } = await import('../../../live/add-money-checks');
    const pins = { apiUrl: 'https://shield.test', l1Portal: '0x6c34d66633ffc36be2dfddc7b0c652fbb305e74c' } as any;
    const server = (nonce: string, status = 401) => async (u: string) => (u.endsWith('/nonce') ? new Response(nonce) : new Response('{}', { status }));
    expect(await serviceAnswers(pins, server('abcDEF1234567890'))).toContain('asks for the sign-in');
    await expect(serviceAnswers(pins, server('<html>'))).rejects.toThrow('nonce');
    await expect(serviceAnswers(pins, server('abcDEF1234567890', 200))).rejects.toThrow('not 401');
  });
});

describe('what is pinned about the claim', () => {
  it('the selector and the two assertions are those of the reference bridge', async () => {
    const [{ FunctionSelector }, { loadContractArtifact }] = await Promise.all([import('@aztec-labs/stdlib/abi'), import('@aztec-labs/aztec.js/abi')]);
    const artifact: any = loadContractArtifact(referenceBridge);
    const fn = [...artifact.functions, ...artifact.nonDispatchPublicFunctions].find((f: any) => f.name === 'claim_public');
    expect((await FunctionSelector.fromNameAndParameters(fn)).toString()).toBe(CLAIM_SELECTOR);
    const call = await (await claimInteraction(null, { l2Bridge: other.toString() as `0x${string}` }, { to: me, amount: 5n, secret: 6n, leafIndex: 7n })).getFunctionCall();
    expect(call.selector.toString()).toBe(CLAIM_SELECTOR);
    expect(call.args.map((x: any) => x.toBigInt())).toEqual([me.toBigInt(), 5n, 6n, 7n]);
    expect([call.type, call.isStatic]).toEqual(['public', false]);
    const text = (n: bigint) => fn.errorTypes[n.toString()].string;
    expect(text(MESSAGE_ABSENT)).toBe('Tried to consume nonexistent L1-to-L2 message');
    expect(text(MESSAGE_CLAIMED)).toBe('L1-to-L2 message is already nullified');
  });
});
