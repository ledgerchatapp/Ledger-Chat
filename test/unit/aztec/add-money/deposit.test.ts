/**
 * Money from Ethereum into Shield's portal (lib/aztec/add-money/deposit.ts), against the portal's own bytecode: what a
 * deposit gives, that nothing leaves the wallet unless every check passed, that a refusal says where the money is,
 * and that a deposit is found again with nothing saved.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Fr } from '@aztec-labs/aztec.js/fields';
import type { Address } from 'viem';
import { DEPOSIT_SECRETS, MAX_HELD, STARTED_MS, depositMessageHash, depositSecret, depositStore, findDeposits, isOpen, runDeposit, secretHash, type DepositContext, type DepositEntry } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, AddMoneyError } from '@/lib/aztec/add-money/errors';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { ORIGIN, PORTAL, USDC, memory, openWorld, portalSays, shieldService, type World } from './world';

// A whole local Ethereum, and Aztec's libraries on first use: slow to start on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const ME = '0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42';
const ROOT = 0x1234567890abcdefn;
const TEN = 10n * USDC;
let w: World;
beforeAll(async () => { w = await openWorld(); }, 60_000);

function setup(world: World = w, over: Partial<DepositContext> = {}, service: Parameters<typeof shieldService>[1] = {}, account = world.person) {
  const shield = shieldService(world, service);
  const api = new ShieldApi(shield.ask);
  const client = world.as(account);
  const storage = memory();
  const writes: any[] = [];
  const steps: string[] = [];
  const who = { l1Address: account.address, l2Address: ME, origin: ORIGIN, chainId: 1, signMessage: (message: string) => client.signMessage({ message }) };
  const ctx: DepositContext = {
    l1: world.pub as any, pins: world.pins, me: ME, secret: (i) => depositSecret(ROOT, ME, i), store: depositStore(storage, ME), held: 0n,
    wallet: { account: account.address, chainId: 1, writeContract: (a) => { writes.push(a); return client.writeContract(a); } },
    assertAllowed: async () => {}, checkBridge: async () => {}, canPayClaim: async () => true,
    permission: (amount, seconds) => api.permission(who, amount, seconds),
    onStep: (s) => steps.push(s), wait: async () => {}, ...over,
  };
  return { ctx, shield, storage, writes, steps, api };
}
const net = (a: bigint) => a - (a * 50n) / 10_000n;
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e.message}`));

describe('a deposit', () => {
  it('moves the exact amount, approves no more, and writes down what will arrive', async () => {
    const { ctx, writes, steps, shield } = setup();
    const before = await w.usdcOf(w.person.address);
    const e = await runDeposit(ctx, TEN, net(TEN));
    expect(e).toMatchObject({ state: 'mined', amount: TEN.toString(), net: net(TEN).toString(), index: 0 });
    expect(await w.usdcOf(w.person.address)).toBe(before - TEN);
    expect(await w.allowanceOf(w.person.address)).toBe(0n);
    expect(writes.map((x) => [x.address, x.functionName, x.value])).toEqual([[w.usdc, 'approve', undefined], [w.portal, 'depositToAztecPublic', undefined]]);
    expect(writes[0].args).toEqual([w.portal, TEN]);
    expect(writes[1].args.slice(0, 2)).toEqual([ME, TEN]);
    expect(steps).toEqual(['checking', 'sign', 'approve', 'approving', 'deposit', 'depositing']);
    expect(shield.paths()).toEqual(['auth/nonce', 'auth/authenticate', 'attestation/poch', 'attestation/passport']);
    // The message Ethereum recorded is the one computed here: that is what makes it claimable.
    expect(BigInt(e.messageHash!)).toBe(await depositMessageHash(w.pins, { to: ME, net: net(TEN), secretHash: await secretHash(await depositSecret(ROOT, ME, 0)), leafIndex: BigInt(e.leafIndex!) }));
  });

  it('is found again on another device with nothing saved, and not by another account', async () => {
    const other = setup();
    expect((await findDeposits(other.ctx)).changed).toBe(1);
    expect(other.ctx.store.list()[0]).toMatchObject({ state: 'mined', amount: TEN.toString(), net: net(TEN).toString() });
    expect(await findDeposits(other.ctx)).toMatchObject({ changed: 0, messages: { size: 1 } }); // once
    const stranger = setup(w, { secret: (i) => depositSecret(99n, ME, i) });
    expect(await findDeposits(stranger.ctx)).toMatchObject({ changed: 0, messages: { size: 0 } }); // someone else's deposit to this address: its secret is not ours
  });

  it('does not start a second one while the first is on its way, and says so', async () => {
    const { ctx, writes } = setup();
    expect(await reason(runDeposit(ctx, TEN, net(TEN)))).toBe('open'); // found on Ethereum first
    expect(writes).toEqual([]);
  });

  it('once claimed, the next one uses another secret', async () => {
    const { ctx } = setup();
    await findDeposits(ctx);
    ctx.store.put({ ...ctx.store.list()[0], state: 'claimed' });
    const e = await runDeposit(ctx, 2n * USDC, net(2n * USDC));
    expect(e.index).toBe(1);
    expect(isOpen(e)).toBe(true);
  });
});

describe('nothing leaves the wallet when', () => {
  let f: World;
  beforeAll(async () => { f = await openWorld(); }, 60_000);
  const refuse = async (over: Partial<DepositContext>, service: Parameters<typeof shieldService>[1] = {}, amount = TEN, shown = net(amount), account?: World['person']) => {
    const s = setup(f, over, service, account);
    const why = await reason(runDeposit(s.ctx, amount, shown));
    expect(s.writes.filter((x) => x.functionName !== 'approve')).toEqual([]);
    return { why, ...s };
  };
  const portalReads = (name: string, value: unknown) => ({ l1: { ...f.pub, readContract: (a: any) => (a.functionName === name ? Promise.resolve(value) : f.pub.readContract(a)) } as any });

  it.each([
    ['another token', 'underlying', '0x00000000000000000000000000000000000000aa', 'portal'],
    ['another bridge on Aztec', 'l2Bridge', `0x${'11'.repeat(32)}`, 'portal'],
    ['another Aztec version', 'rollupVersion', 1n, 'portal'],
    ['another Inbox', 'inbox', '0x00000000000000000000000000000000000000aa', 'portal'],
    ['deposits closed', 'depositsActive', false, 'closed'],
    ['paused', 'paused', true, 'closed'],
    ['an answer that is not a yes', 'depositsActive', undefined, 'closed'],
    ['a fee above the pinned limit', 'feeBasisPoints', 101n, 'fee'],
    ['a fee that is not the rate it states', 'calculateFee', 5n * USDC, 'fee'],
  ])('the portal has %s', async (_n, name, value, expected) => {
    const r = await refuse(portalReads(name, value));
    expect(r.why).toBe(expected);
    expect(r.writes).toEqual([]);
    expect(r.shield.calls).toEqual([]); // and Shield was not even asked
  });

  it('the fee went up since the person saw it', async () => expect((await refuse({}, {}, TEN, net(TEN) + 1n)).why).toBe('fee'));
  it('the wallet is on another network', async () => {
    const s = setup(f);
    expect(await reason(runDeposit({ ...s.ctx, wallet: { ...s.ctx.wallet, chainId: 8453 } }, TEN, net(TEN)))).toBe('chain');
  });
  it('it is less than 1 USDC, or more than this test allows with what is held', async () => {
    expect((await refuse({}, {}, USDC - 1n)).why).toBe('amount');
    expect((await refuse({ held: MAX_HELD - TEN + 1n })).why).toBe('max');
    expect((await refuse({}, {}, MAX_HELD + 1n)).why).toBe('max');
  });
  it('the wallet has too little USDC, or too little ETH', async () => {
    expect((await refuse({}, {}, TEN, net(TEN), f.other)).why).toBe('usdc');
    expect((await refuse({ l1: { ...f.pub, getBalance: async () => 1n } as any })).why).toBe('eth');
  });
  it('new value is paused, the bridge on Aztec does not answer, or the last step could not be paid', async () => {
    const words = 'New private payments and agreements are paused.';
    expect((await refuse({ assertAllowed: async () => { throw new Error(words); } })).why).toBe(`other: ${words}`);
    expect((await refuse({ checkBridge: async () => { throw new AddMoneyError('probe'); } })).why).toBe('probe');
    expect((await refuse({ canPayClaim: async () => false })).why).toBe('juice');
  });
  it('earlier deposits cannot be looked up', async () => expect((await refuse({ l1: { ...f.pub, getLogs: async () => { throw new Error('range'); }, getBlockNumber: async () => { throw new Error('down'); } } as any })).why).toBe('search'));
  it('this device cannot write it down', async () => {
    const s = setup(f);
    const full = depositStore({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } }, ME);
    expect(await reason(runDeposit({ ...s.ctx, store: full }, TEN, net(TEN)))).toBe('record');
    expect(s.writes.map((x) => x.functionName)).toEqual(['approve']);
    const broken = depositStore({ getItem: () => '{"a":1}', setItem: () => {} }, ME);
    expect(await reason(runDeposit({ ...setup(f).ctx, store: broken }, TEN, net(TEN)))).toBe('unreadable');
  });

  it('the permission is for someone else, for less, already used or false: the real portal refuses it', async () => {
    const s = setup(f);
    const good = await s.ctx.permission(TEN, async () => (await f.pub.getBlock()).timestamp);
    const with_ = (p: Partial<typeof good.passport>) => refuse({ permission: async () => ({ ...good, passport: { ...good.passport, ...p } }) });
    expect((await with_({ maxAmount: 100n * USDC })).why).toBe('simulate');
    expect((await with_({ nonce: 77n })).why).toBe('simulate');
    expect((await with_({ deadline: good.passport.deadline + 1n })).why).toBe('simulate');
    expect((await with_({ signature: `0x${'11'.repeat(64)}1b` })).why).toBe('simulate');
  });

  it.each([
    ['the message would not be the one Aztec looks for', (r: any) => [`0x${'22'.repeat(32)}`, r[1], r[2]], 'message'],
    ['the message is for another place in the tree', (r: any) => [r[0], r[1] + 1n, r[2]], 'message'],
    ['less would arrive than was shown', (r: any) => [r[0], r[1], r[2] - 1n], 'fee'],
    ['more would arrive than the message says', (r: any) => [r[0], r[1], r[2] + 1n], 'message'],
  ])('%s', async (_n, change, expected) => {
    const l1 = { ...f.pub, simulateContract: async (a: any) => ({ result: change((await f.pub.simulateContract(a)).result) }) } as any;
    expect((await refuse({ l1 })).why).toBe(expected);
  });

  it('two run at once from this page', async () => {
    const [a, b] = [setup(f), setup(f)];
    const slow = { ...a.ctx, assertAllowed: () => new Promise<void>((_, no) => setTimeout(() => no(new Error('stop')), 30)) };
    const results = await Promise.all([reason(runDeposit(slow, TEN, net(TEN))), reason(runDeposit(b.ctx, TEN, net(TEN)))]);
    expect(results).toEqual(['other: stop', 'tab']);
  });
});

describe('when the wallet or Ethereum does not answer plainly', () => {
  const failing = (f: World, on: string, error: any) => {
    const s = setup(f);
    const real = s.ctx.wallet.writeContract;
    s.ctx.wallet = { ...s.ctx.wallet, writeContract: (a) => (a.functionName === on ? Promise.reject(error) : real(a)) };
    return s;
  };
  let f: World;
  beforeAll(async () => { f = await openWorld(); }, 60_000);

  it('a no to the approval or to the deposit moves nothing, and another can start', async () => {
    const no = Object.assign(new Error('x'), { code: 4001 });
    expect(await reason(runDeposit(failing(f, 'approve', no).ctx, TEN, net(TEN)))).toBe('rejected');
    const s = failing(f, 'depositToAztecPublic', { cause: no });
    expect(await reason(runDeposit(s.ctx, TEN, net(TEN)))).toBe('rejected');
    expect(s.ctx.store.list()[0].state).toBe('failed');
  });

  it('an error that is not a no may hide a deposit: nothing else starts for a while', async () => {
    const s = failing(f, 'depositToAztecPublic', new Error('connection lost'));
    expect(await reason(runDeposit(s.ctx, TEN, net(TEN)))).toBe('unclear');
    expect(s.ctx.store.list()[0].state).toBe('started');
    expect(await reason(runDeposit(s.ctx, TEN, net(TEN)))).toBe('open');
    expect(isOpen(s.ctx.store.list()[0], Date.now() + STARTED_MS + 1)).toBe(false);
  });

  it('a deposit not confirmed in time stays written down, and is found later', async () => {
    const s = setup(f);
    let deposits = 0;
    s.ctx.l1 = { ...f.pub, waitForTransactionReceipt: (a: any) => (s.writes.at(-1).functionName !== 'approve' && ++deposits ? Promise.reject(new Error('timeout')) : f.pub.waitForTransactionReceipt(a)) } as any;
    expect(await reason(runDeposit(s.ctx, TEN, net(TEN)))).toBe('unconfirmed');
    const [sent] = s.ctx.store.list();
    expect(sent.state).toBe('sent');
    expect(sent.l1TxHash).toMatch(/^0x[0-9a-f]{64}$/);
    s.ctx.l1 = f.pub as any;
    expect((await findDeposits(s.ctx)).changed).toBe(1);
    expect(s.ctx.store.list()).toHaveLength(1);
    expect(s.ctx.store.list()[0]).toMatchObject({ id: sent.id, state: 'mined' });
  });

  it('a permission about to expire after a slow approval is asked for again', async () => {
    const fresh = await openWorld();
    const s = setup(fresh);
    const real = s.ctx.permission;
    let asked = 0;
    s.ctx.permission = async (a, t) => { const p = await real(a, t); return ++asked === 1 ? { ...p, passport: { ...p.passport, deadline: await t() + 1n } } : p; };
    expect((await runDeposit(s.ctx, TEN, net(TEN))).state).toBe('mined');
    expect(asked).toBe(2);
  });
});

describe('when the world changes under it', () => {
  let f: World;
  beforeAll(async () => { f = await openWorld(); }, 60_000);

  it('another tab deposits while this one waits for the approval: only one goes out', async () => {
    const s = setup(f);
    const real = s.ctx.wallet.writeContract;
    s.ctx.wallet = { ...s.ctx.wallet, writeContract: async (a) => {
      if (a.functionName === 'approve') s.ctx.store.put({ id: 'other-tab', index: 5, amount: '1000000', net: '995000', state: 'sent', l1TxHash: `0x${'3'.repeat(64)}`, updatedAt: Date.now() });
      return real(a);
    } };
    expect(await reason(runDeposit(s.ctx, TEN, net(TEN)))).toBe('open');
    expect(s.writes.map((x) => x.functionName)).toEqual(['approve']);
  });

  it('Ethereum reorders its last blocks: the deposit gets its new message, and stays one', async () => {
    const s = setup(f);
    const e = await runDeposit(s.ctx, TEN, net(TEN));
    s.ctx.store.put({ ...e, messageHash: `0x${'0'.repeat(63)}9`, leafIndex: '77' }); // as it was before
    expect((await findDeposits(s.ctx)).changed).toBe(1);
    expect(s.ctx.store.list()).toHaveLength(1);
    expect(s.ctx.store.list()[0]).toMatchObject({ id: e.id, messageHash: e.messageHash, leafIndex: e.leafIndex });
  });

  it('a server that invents a deposit, a fee or a transaction changes nothing, and does not break the record', async () => {
    const s = setup(f);
    const [log] = await f.pub.getLogs({ address: f.portal, event: PORTAL.abi.find((x: any) => x.name === 'DepositToAztecPublic') as any, args: { to: ME } } as any) as any[];
    const lies = [
      { ...log, args: { ...log.args, amount: 999_000_000n } }, { ...log, args: { ...log.args, index: 5n } }, { ...log, args: { ...log.args, key: `0x${'4'.repeat(64)}` } },
      { ...log, args: { ...log.args, fee: 2n ** 255n } }, { ...log, transactionHash: '"><script>' }, { ...log, address: '0x00000000000000000000000000000000000000aa' }, { ...log, args: undefined },
    ];
    s.ctx.l1 = { ...f.pub, getLogs: async () => lies } as any;
    expect(await findDeposits(s.ctx)).toMatchObject({ changed: 0, messages: { size: 0 } });
    expect(s.ctx.store.list()).toEqual([]);
  });
});

describe('the record and the secrets', () => {
  const entry: DepositEntry = { id: 'a', index: 0, amount: '1', net: '1', state: 'mined', messageHash: `0x${'1'.repeat(64)}`, leafIndex: '1', updatedAt: 1 };
  it.each<[string, unknown]>([
    ['not a list', { ...entry }], ['an unknown state', [{ ...entry, state: 'x' }]], ['no message', [{ ...entry, messageHash: undefined }]], ['a secret out of range', [{ ...entry, index: DEPOSIT_SECRETS }]],
    ['a negative amount', [{ ...entry, net: '-1' }]], ['a sent one with no hash', [{ ...entry, state: 'sent' }]],
  ])('refuses %s', (_n, v) => {
    expect(() => depositStore({ getItem: () => JSON.stringify(v), setItem: () => {} }, ME).list()).toThrow(ADD_MONEY_MESSAGES.unreadable);
  });
  it('never writes one that could not be read again, and saves the good ones of a broken list', () => {
    const s = memory();
    const store = depositStore(s, ME);
    store.put(entry);
    expect(() => store.put({ ...entry, id: 'b', state: 'sent', l1TxHash: undefined })).toThrow(ADD_MONEY_MESSAGES.record);
    expect(store.list()).toEqual([entry]);
    const [key] = s.data.keys();
    s.data.set(key, JSON.stringify([entry, { id: 'x' }]));
    store.rebuild();
    expect(store.list()).toEqual([entry]);
    expect(s.data.get(`${key}.unreadable`)).toContain('"x"');
  });
  it('a change made from an old state is not written over a newer one', () => {
    const store = depositStore(memory(), ME);
    store.put({ ...entry, state: 'claimed' });
    expect(store.move('a', ['mined'], { state: 'failed' })?.state).toBe('claimed');
    expect(store.move('nobody', ['mined'], { state: 'failed' })).toBeUndefined();
    expect(store.list()[0].state).toBe('claimed');
  });
  it('secrets are stable, all different, and tied to the account', async () => {
    const all = await Promise.all(Array.from({ length: DEPOSIT_SECRETS }, (_, i) => depositSecret(ROOT, ME, i)));
    expect(new Set(all).size).toBe(DEPOSIT_SECRETS);
    expect(await depositSecret(ROOT, ME, 3)).toBe(all[3]);
    expect(await depositSecret(ROOT, new Fr(5n).toString(), 3)).not.toBe(all[3]);
    expect(all).not.toContain(ROOT);
  });
  it('every message that ends a deposit says where the money is', () => {
    for (const [k, m] of Object.entries(ADD_MONEY_MESSAGES)) {
      if (['amount', 'open'].includes(k)) continue;
      expect(m, k).toMatch(/Nothing was moved|still in your Ethereum wallet|still there|looked up here|appears here|Nothing is lost|so it was not made/);
    }
  });
});

describe('what the portal itself enforces (its own bytecode)', () => {
  it('a permission works once, for its owner, and nobody can deposit on someone else\'s behalf', async () => {
    const f = await openWorld();
    const s = setup(f);
    const p = await s.ctx.permission(TEN, async () => (await f.pub.getBlock()).timestamp);
    const hash = await secretHash(1n);
    await f.send(f.usdc, f.usdcAbi, 'approve', [f.portal, 1000n * USDC], f.person);
    await f.send(f.usdc, f.usdcAbi, 'mint', [f.other.address, 1000n * USDC]);
    await f.send(f.usdc, f.usdcAbi, 'approve', [f.portal, 1000n * USDC], f.other);
    const call = (functionName: string, args: unknown[], account: Address) => portalSays(f, functionName, args, account);
    const args = [ME, TEN, hash, p.cleanHands, p.passport];
    expect(await call('depositToAztecPublic', args, f.person.address)).toBe('ok');
    expect(await call('depositToAztecPublic', args, f.other.address)).toBe('InvalidPassportSignature');
    expect(await call('depositToAztecPublic', [ME, TEN + 1n, hash, p.cleanHands, p.passport], f.person.address)).toBe('AmountExceedsLimit');
    expect(await call('depositToAztecPublicFor', [f.person.address, ...args], f.other.address)).toBe('NotTrustedForwarder');
    await f.send(f.portal, PORTAL.abi, 'depositToAztecPublic', args, f.person);
    expect(await call('depositToAztecPublic', args, f.person.address)).toBe('PassportNonceUsed');
  });
});
