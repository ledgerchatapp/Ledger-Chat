/**
 * AZTEC from Ethereum into Fee Juice (lib/aztec/fee-juice-deposits.ts), against Aztec's own portal. It cannot be sent back, so the laws are
 * those of adding money (docs/plan/PROMPT_ANADIR_DINERO.md, Part 2): what it says of the money is true, what left is found, and nothing is
 * sent twice by itself.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEE_DEPOSIT_MESSAGES, FeeDepositError, TAKEN_MS, feeDepositStore, feeMessageHash, feeMessageUsed, runFeeDeposit } from '@/lib/aztec/fee-juice-deposits';
import { REPLACED_MS, SENT_MS } from '@/lib/aztec/deposits/send';
import { STARTED_MS } from '@/lib/aztec/deposits/store';
import { WALLET_MS } from '@/lib/aztec/deposits/patience';
import { WITNESS } from '@/lib/aztec/l1-logs';
import { isWalletRecordKey } from '@/lib/aztec/wallet/history';
import { memory } from '../add-money/world';
import { AZTEC, ME, PORTAL, SHARED, openFees, secretOf } from './world';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => { vi.restoreAllMocks(); });
const IN_WALLET = /still in your Ethereum|still there|Nothing was moved|was not made/;
const why = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof FeeDepositError ? e.reason : `other: ${e?.name}: ${String(e?.message).slice(0, 90)}`));
const named = (name: string) => Promise.reject(Object.assign(new Error('x'), { name }));
/** The time a wallet has to answer goes by at once. */
const hurry = () => { const real = globalThis.setTimeout; vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => real(f, ms === WALLET_MS ? 300 : ms === 30_000 ? 50 : ms, ...a)) as any); };
const states = (d: { store: { list(): Array<{ state: string }> } }) => d.store.list().map((e) => e.state);

describe('a deposit', () => {
  it('approves the exact amount, moves it, and knows the message that Aztec will look for', async () => {
    const s = await openFees();
    const d = s.make();
    const steps: string[] = [];
    const e = await d.deposit(s.l1, s.wallet, 20n * AZTEC, 'own', (x) => steps.push(x));
    expect(steps).toEqual(['checking', 'approving', 'approval-confirming', 'depositing', 'deposit-confirming', 'deposited']);
    expect(s.wallet.writeContract.mock.calls.map(([a]) => [a.functionName, a.args[1]])).toEqual([['approve', 20n * AZTEC], ['depositToAztecPublic', 20n * AZTEC]]);
    expect(await s.aztecOf(s.w.person.address)).toBe(980n * AZTEC);
    // The number Ethereum recorded is the one computed here from nothing but the deposit itself.
    const [log] = await s.w.pub.getLogs({ address: s.portal, event: PORTAL.abi.find((x: any) => x.type === 'event' && x.name === 'DepositToAztecPublic') as any, fromBlock: 0n });
    expect(await feeMessageHash(s.pins, { to: ME, amount: 20n * AZTEC, secretHash: e.secretHash, leafIndex: BigInt(e.leafIndex!) })).toBe(BigInt((log as any).args.key));
    expect(states(d)).toEqual(['mined']);
  });

  it('asks for nothing when it is allowed already, and for twice the gas it needs', async () => {
    const s = await openFees();
    await s.w.send(s.token, s.w.usdcAbi, 'approve', [s.portal, 5n * AZTEC], s.w.person);
    await s.make().deposit(s.l1, s.wallet, 5n * AZTEC);
    const [[call]] = s.wallet.writeContract.mock.calls;
    expect([s.wallet.writeContract.mock.calls.length, call.functionName, call.gas > 100_000n]).toEqual([1, 'depositToAztecPublic', true]);
  });

  it.each([
    ['chain', async (s: any) => { s.wallet.chainId = 11155111; }, AZTEC],
    ['aztec', async () => {}, 2_000n * AZTEC],
    ['amount', async () => {}, 0n],
    ['eth', async (s: any) => { s.l1.getBalance = async () => 1n; }, AZTEC],
    ['network', async (s: any) => { s.l1.getBalance = () => named('HttpRequestError'); }, AZTEC],
    ['network', async (s: any) => { s.l1.estimateFeesPerGas = async () => undefined; }, AZTEC],
  ] as const)('stops before the wallet is asked: %s', async (reason, change, amount) => {
    const s = await openFees();
    await change(s);
    expect(await why(s.make().deposit(s.l1, s.wallet, amount))).toBe(reason);
    expect(s.wallet.writeContract).not.toHaveBeenCalled();
    expect(await s.aztecOf(s.w.person.address)).toBe(1000n * AZTEC);
  });

  it('another portal, or another network behind the same one, is stopped with the AZTEC in the wallet', async () => {
    const s = await openFees({ pins: undefined });
    const d = s.make(memory(), { pins: { ...s.pins, rollupVersion: 1 } });
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('message');
    expect(await s.aztecOf(s.w.person.address)).toBe(1000n * AZTEC);
  });

  it('every sentence says where the AZTEC is, and none comes from a library', async () => {
    const s = await openFees();
    s.l1.simulateContract = () => Promise.reject(Object.assign(new Error('The contract function "depositToAztecPublic" reverted. 0x53…'), { name: 'ContractFunctionExecutionError' }));
    expect(await why(s.make().deposit(s.l1, s.wallet, AZTEC))).toBe('simulate');
    for (const [reason, text] of Object.entries(FEE_DEPOSIT_MESSAGES)) if (!['amount', 'open', 'unconfirmed', 'unclear', 'unreadable', 'search', 'cancelled'].includes(reason)) expect(text, reason).toMatch(IN_WALLET);
  });
});

describe('something goes wrong after the wallet is asked', () => {
  it('the page is closed before Ethereum confirms it: another page shows it, and finds it', async () => {
    const s = await openFees();
    const d = s.make();
    let close = (_: unknown) => {};
    s.l1.waitForTransactionReceipt = ((wait) => { let n = 0; return (a: any) => (++n === 2 ? new Promise((_, no) => { close = no; }) : wait(a)); })(s.l1.waitForTransactionReceipt);
    const first = why(d.deposit(s.l1, s.wallet, 20n * AZTEC));
    await vi.waitFor(() => expect(states(d)).toEqual(['sent']), { timeout: 10_000 });
    close(new Error('this page is gone'));
    await first;
    const after = s.make();
    expect(after.unsettled().map((e) => e.state)).toEqual(['sent']);
    expect(await why(after.deposit({ ...s.w.pub } as any, s.wallet, AZTEC))).toBe('open'); // not a second one
    expect(await after.look({ ...s.w.pub } as any)).toBe(1);
    expect(states(after)).toEqual(['mined']);
  });

  it('the answer of the phone gets lost: Ethereum shows it, and it is not asked for again', async () => {
    const s = await openFees();
    hurry();
    const real = s.wallet.writeContract.getMockImplementation()!;
    s.wallet.writeContract.mockImplementation(async (a: any) => { const h = await real(a); return a.functionName === 'approve' ? h : new Promise(() => {}); });
    expect((await s.make().deposit(s.l1, s.wallet, AZTEC)).state).toBe('mined');
  });

  it('the wallet never answers: it says to open it, and says nothing false of the money', async () => {
    const s = await openFees();
    hurry();
    s.wallet.writeContract.mockImplementation(() => new Promise(() => {}));
    expect(await why(s.make().deposit(s.l1, s.wallet, AZTEC))).toBe('silent');
    const t = await openFees();
    const real = t.wallet.writeContract.getMockImplementation()!;
    t.wallet.writeContract.mockImplementation((a: any) => (a.functionName === 'approve' ? real(a) : new Promise(() => {})));
    expect(await why(t.make().deposit(t.l1, t.wallet, AZTEC))).toBe('unclear');
    expect(FEE_DEPOSIT_MESSAGES.unclear).not.toMatch(IN_WALLET);
    expect(await why(t.make().deposit(t.l1, t.wallet, AZTEC))).toBe('open');
    t.later(STARTED_MS + 1);
    t.wallet.writeContract.mockImplementation(real);
    expect(await why(t.make().deposit(t.l1, t.wallet, AZTEC))).toBe('no error');
  });

  it('the person says no: nothing is left behind, and it can be tried again at once', async () => {
    const s = await openFees();
    const real = s.wallet.writeContract.getMockImplementation()!;
    s.wallet.writeContract.mockImplementation((a: any) => (a.functionName === 'approve' ? real(a) : Promise.reject(Object.assign(new Error('User rejected'), { code: 4001 }))));
    const d = s.make();
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('rejected');
    expect(d.unsettled()).toEqual([]);
    s.wallet.writeContract.mockImplementation(real);
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('no error');
  });

  it('it is cancelled in the wallet with this page closed: it says so in a while, and another one can be made', async () => {
    const s = await openFees();
    const d = s.make();
    const mine = () => s.w.provider.request({ method: 'evm_mine', params: [] });
    await s.w.send(s.token, s.w.usdcAbi, 'approve', [s.portal, 9n * AZTEC], s.w.person);
    await s.w.provider.request({ method: 'evm_setAutomine', params: [false] });
    s.l1.waitForTransactionReceipt = () => named('WaitForTransactionReceiptTimeoutError');
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('unconfirmed');
    await vi.waitFor(() => expect(d.store.list()[0].nonce).toBeDefined());
    const gas = (await s.w.pub.estimateFeesPerGas()).maxFeePerGas! * 20n;
    await s.w.as(s.w.person).sendTransaction({ to: s.w.person.address, value: 0n, nonce: d.store.list()[0].nonce!, maxFeePerGas: gas, maxPriorityFeePerGas: gas });
    await mine();
    await s.w.provider.request({ method: 'evm_setAutomine', params: [true] });
    await d.look(s.l1);
    expect(states(d)).toEqual(['sent']);
    s.later(REPLACED_MS + 1);
    await d.look(s.l1);
    expect(d.unsettled().map((e) => [e.state, e.why])).toEqual([['failed', 'cancelled']]);
    expect(await why(s.make().deposit({ ...s.w.pub } as any, s.wallet, AZTEC))).toBe('no error');
  });

  it('the device has no space: it is not made, and one that is on Ethereum is still shown and used', async () => {
    const s = await openFees();
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } };
    expect(await why(s.make(full).deposit(s.l1, s.wallet, AZTEC))).toBe('record');
    expect(await s.aztecOf(s.w.person.address)).toBe(1000n * AZTEC);
    await s.make().deposit(s.l1, s.wallet, AZTEC);
    const other = s.make(full);
    expect(await other.look(s.l1)).toBe(1);
    expect(await other.claims('own', s.node, s.arrived)).toHaveLength(1);
  });

  it('the list cannot be read: nothing new is made over it, and it is made again from Ethereum', async () => {
    const s = await openFees();
    await s.make().deposit(s.l1, s.wallet, AZTEC);
    const key = [...s.store.data.keys()].find((k) => k.includes('deposits'))!;
    s.store.data.set(key, '{broken');
    const d = s.make();
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('unreadable');
    expect(await d.claims('own', s.node, s.arrived)).toEqual([]); // the wallet goes on: it pays from its balance
    d.rebuild();
    await d.look(s.l1);
    expect(states(d)).toEqual(['mined']);
  });

  it('signing out keeps what is on its way, for the account and for whom this wallet paid', () => {
    for (const k of [`hl.aztec.feejuice.deposits.${ME}`, 'hl.aztec.feejuice.paid.0xabc', `hl.aztec.feejuice.claims.${ME}`]) expect(isWalletRecordKey(k), k).toBe(true);
  });
});

describe('looking on Ethereum', () => {
  it('another device finds it, once; and says how many are new, not how many there are', async () => {
    const s = await openFees();
    await s.make().deposit(s.l1, s.wallet, AZTEC);
    const phone = s.make(memory());
    expect([await phone.look(s.l1), await phone.look(s.l1), states(phone).length]).toEqual([1, 0, 1]);
  });

  it('two deposits with the same secret are two: using one does not hide the other', async () => {
    // As it was until 30 December 2026: a page closed before the confirmation forgot the first one, and the next one took its secret.
    const s = await openFees();
    const lost = s.make(memory());
    const first = await lost.deposit(s.l1, s.wallet, 3n * AZTEC);
    const d = s.make();
    const second = await d.deposit(s.l1, s.wallet, 7n * AZTEC);
    expect(second.secretHash).toBe(first.secretHash);
    s.aztec.arrived.add(first.messageHash!.toLowerCase()).add(second.messageHash!.toLowerCase());
    await s.use(second.messageHash!, await secretOf(0, 'own'));
    await d.look(s.l1);
    expect((await d.claims('own', s.node, s.arrived)).map((c) => [c.claimAmount, c.ready])).toEqual([[String(3n * AZTEC), true]]);
  });

  it('one that a contact paid is found with the secret kept for them', async () => {
    const s = await openFees();
    const d = s.make();
    const { computeSecretHash } = await import('@aztec-labs/aztec.js/crypto');
    const { Fr } = await import('@aztec-labs/aztec.js/fields');
    await s.w.send(s.token, s.w.usdcAbi, 'mint', [s.w.other.address, 50n * AZTEC]);
    await s.deposit(4n * AZTEC, (await computeSecretHash(new Fr(await secretOf(15, 'own')))).toString(), ME, s.w.other);
    expect(await d.look(s.l1)).toBe(1);
    expect(d.store.list()[0]).toMatchObject({ index: 15, amount: String(4n * AZTEC) });
  });

  it('those of somebody else, and what a server invents, are not taken', async () => {
    const s = await openFees();
    await s.deposit(AZTEC, `0x${'11'.repeat(32)}`); // to this account, with a secret that nobody here has
    await s.make(memory()).deposit(s.l1, s.wallet, AZTEC);
    const real = s.l1.getLogs;
    s.l1.getLogs = async (a: any) => {
      const [, log] = await real(a);
      const say = (over: object) => ({ ...log, args: { ...log.args, ...over } });
      return [null, {}, say({ amount: 500n * AZTEC }), say({ index: 77n }), say({ amount: 'x' }), say({ key: `0x${'22'.repeat(32)}` }), { ...log, address: s.token }];
    };
    const d = s.make();
    expect([await d.look(s.l1), states(d)]).toEqual([0, []]);
  });

  it('the server of the app refuses every search: a spare one gives it, and is not told whose it is', async () => {
    const s = await openFees({ shared: () => SHARED });
    await s.make().deposit(s.l1, s.wallet, AZTEC);
    const asked: any[] = [];
    const spare = {
      getBlockNumber: () => s.w.pub.getBlockNumber(),
      getLogs: async (q: any) => { asked.push(q); return [{ address: WITNESS.address, blockNumber: q.fromBlock, args: {} }, ...(await s.w.pub.getLogs({ address: s.portal, event: q.events[0], fromBlock: q.fromBlock, toBlock: q.toBlock }))]; },
    };
    const refusing = { ...s.l1, getLogs: () => named('RpcRequestError') };
    expect(await why(s.make(memory()).look(refusing))).toBe('search');
    const phone = s.make(memory(), { spares: [spare] });
    expect([await phone.look(refusing), states(phone)]).toEqual([1, ['mined']]);
    expect(JSON.stringify(asked, (_, v) => (typeof v === 'bigint' ? String(v) : v)).toLowerCase()).not.toContain(ME.slice(2).toLowerCase());
  });

  it('a server that does not answer: what this device knows stays, and nothing is given up for it', async () => {
    const s = await openFees();
    const d = s.make();
    s.l1.waitForTransactionReceipt = ((wait) => { let n = 0; return (a: any) => (++n === 2 ? named('HttpRequestError') : wait(a)); })(s.l1.waitForTransactionReceipt);
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('unconfirmed');
    s.later(SENT_MS + 1);
    const down = { ...s.l1, getLogs: () => named('HttpRequestError'), getBlockNumber: () => named('HttpRequestError'), getTransactionReceipt: () => named('HttpRequestError'), getTransaction: () => named('HttpRequestError') };
    expect(await why(d.look(down))).toBe('search');
    expect(states(d)).toEqual(['sent']);
  });
});

describe('what can pay a fee', () => {
  it('waits for Aztec, then can be used; used, it is not offered; and it is written down only when that cannot be undone', async () => {
    const s = await openFees();
    const d = s.make();
    const e = await d.deposit(s.l1, s.wallet, AZTEC);
    const offered = async (w = d) => (await w.claims('own', s.node, s.arrived)).map((c) => c.ready);
    expect(await offered()).toEqual([false]);
    s.aztec.arrived.add(e.messageHash!.toLowerCase());
    expect(await offered()).toEqual([true]);
    await s.use(e.messageHash!, await secretOf(0, 'own'), ['latest']);
    expect([await offered(), states(d)]).toEqual([[], ['mined']]);
    s.aztec.used.latest.clear(); // Aztec undid the block
    expect(await offered()).toEqual([true]);
    await s.use(e.messageHash!, await secretOf(0, 'own'));
    expect([await offered(), states(d)]).toEqual([[], ['used']]);
    // Another device never offers it either: until now every payment there failed on it, one after another.
    const phone = s.make(memory());
    await phone.look(s.l1);
    expect(await offered(phone)).toEqual([]);
  });

  it('it says "used" of the same ones that Aztec\'s own wallet refuses to claim again', async () => {
    // The lookup that its PXE makes before a claim (contract_function_simulator/oracle/protocol_oracle_registry.ts), against the same node.
    const [{ computeFeeJuiceMessageNullifier, lookUpL1ToL2MessageWitness }, { ProtocolContractAddress }, { Fr }] = await Promise.all([import('@aztec-labs/stdlib/messaging'), import('@aztec-labs/aztec.js/protocol'), import('@aztec-labs/aztec.js/fields')]);
    const [hash, other, secret] = [Fr.random(), Fr.random(), 1234n];
    const theirs = async (h: typeof hash, n: any) => (await lookUpL1ToL2MessageWitness({ ...n, getL1ToL2MessageMembershipWitness: async () => [1n, {}] } as any, h, { contractAddress: ProtocolContractAddress.FeeJuice, nullifier: await computeFeeJuiceMessageNullifier(h, new Fr(secret)) }, 'latest')).type;
    let written = '';
    await theirs(hash, { findLeavesIndexes: async (_: string, __: number, [n]: any[]) => { written = n.toString(); return [undefined]; } });
    const node = { findLeavesIndexes: async (_: string, __: number, [n]: any[]) => [n.toString() === written ? { data: 1n } : undefined] };
    for (const h of [hash, other]) expect(await feeMessageUsed(node, h.toString(), secret, 'latest')).toBe((await theirs(h, node)) === 'nullified');
    expect(await feeMessageUsed(node, hash.toString(), secret, 'latest')).toBe(true);
  });

  it('one that a transaction of this device took is not offered to the next one, and comes back if it was not used', async () => {
    const s = await openFees();
    const d = s.make();
    const e = await d.deposit(s.l1, s.wallet, AZTEC);
    s.aztec.arrived.add(e.messageHash!.toLowerCase());
    expect(d.take(e.messageHash!.toUpperCase().replace('0X', '0x'))).toBe(true);
    expect(await d.claims('own', s.node, s.arrived)).toEqual([]);
    s.later(TAKEN_MS + 1);
    expect(await d.claims('own', s.node, s.arrived)).toHaveLength(1);
    expect(d.take(`0x${'99'.repeat(32)}`)).toBe(false);
  });

  it('Aztec does not say whether it was used: it is offered, as always, and a payment that fails on it says so', async () => {
    const s = await openFees();
    const d = s.make();
    const e = await d.deposit(s.l1, s.wallet, AZTEC);
    s.aztec.arrived.add(e.messageHash!.toLowerCase());
    s.node.findLeavesIndexes.mockRejectedValue(new Error('no such method'));
    expect((await d.claims('own', s.node, s.arrived)).map((c) => c.ready)).toEqual([true]);
  });

  it('there is no last deposit: after every secret was used once, they are used again', async () => {
    const s = await openFees({ secrets: 4, reserved: 3 });
    const d = s.make();
    const used: number[] = [];
    for (let i = 0; i < 5; i++) {
      const e = await d.deposit(s.l1, s.wallet, AZTEC);
      used.push(e.index!);
      if (i !== 1) d.store.move(e.id, ['mined'], { state: 'used' });
    }
    expect(used).toEqual([0, 1, 2, 0, 0]); // never 3, which is for contacts, and not 1 while it is on its way
  });

  it('those for private fees are apart, and are found again too', async () => {
    const s = await openFees({ shared: () => SHARED });
    await s.make().deposit(s.l1, s.wallet, 2n * AZTEC, 'private');
    const phone = s.make(memory());
    expect(await phone.look(s.l1)).toBe(1);
    expect((await phone.claims('private', s.node, s.arrived)).map((c) => [c.recipient, c.claimAmount])).toEqual([[SHARED, String(2n * AZTEC)]]);
    expect(await phone.claims('own', s.node, s.arrived)).toEqual([]);
    expect(await s.make(memory(), { shared: () => null }).look(s.l1)).toBe(0);
  });
});

describe('what this device kept until 30 December 2026', () => {
  const old = (messageHash: string, over = {}) => ({ recipient: ME, claimAmount: String(5n * AZTEC), secretIndex: 2, messageHash, messageLeafIndex: '4', l1TxHash: `0x${'aa'.repeat(32)}`, createdAt: 1_700_000_000_000, ...over });
  it('comes along, once, and one that cannot be read does not stop the others', async () => {
    const s = await openFees();
    const key = `hl.aztec.feejuice.claims.${ME}`;
    s.store.setItem(key, JSON.stringify([old(`0x${'01'.repeat(32)}`), old(`0x${'02'.repeat(32)}`, { messageLeafIndex: '5' })]));
    const d = s.make();
    await d.bringOld();
    await d.bringOld();
    expect(d.store.list().map((e) => [e.state, e.index, e.amount])).toEqual([['mined', 2, String(5n * AZTEC)], ['mined', 2, String(5n * AZTEC)]]);
    expect(s.store.getItem(key)).toBe('[]');
    s.store.setItem(key, JSON.stringify([old('not a hash'), old(`0x${'03'.repeat(32)}`, { messageLeafIndex: '6' })]));
    await d.bringOld();
    expect(d.store.list()).toHaveLength(3);
    expect(JSON.parse(s.store.getItem(key)!)).toHaveLength(2); // kept: it was not all taken
    s.store.setItem(key, '{broken');
    await expect(d.bringOld()).resolves.toBeUndefined();
  });
});

describe('two at once', () => {
  it('two tabs, or two taps, make one deposit', async () => {
    const s = await openFees();
    const d = s.make();
    const both = await Promise.all([why(d.deposit(s.l1, s.wallet, AZTEC)), why(s.make().deposit(s.l1, s.wallet, AZTEC))]);
    expect(both.sort()).toEqual(['no error', 'tab']);
    expect(await s.aztecOf(s.w.person.address)).toBe(999n * AZTEC);
  });
  it('another tab deposited while the approval waited: this one stops', async () => {
    const s = await openFees();
    const d = s.make();
    const real = s.wallet.writeContract.getMockImplementation()!;
    s.wallet.writeContract.mockImplementation(async (a: any) => {
      const h = await real(a);
      feeDepositStore(s.store, ME).put({ id: 'other-tab', recipient: ME, secretHash: `0x${'44'.repeat(32)}`, index: 1, amount: '1', state: 'sent', l1TxHash: `0x${'55'.repeat(32)}`, updatedAt: Date.now() });
      return h;
    });
    expect(await why(d.deposit(s.l1, s.wallet, AZTEC))).toBe('open');
    expect(s.wallet.writeContract).toHaveBeenCalledOnce(); // the approval
  });
});

describe('paying a contact\'s fees', () => {
  it('the same record, the same laws: one on its way to that account holds the next one, and not one to somebody else', async () => {
    const s = await openFees();
    const { feeSearch, paidFeesStore } = await import('@/lib/aztec/fee-juice-deposits');
    const store = paidFeesStore(s.store, s.w.person.address);
    const order = (recipient: string) => ({ recipient, secretHash: `0x${'11'.repeat(32)}`, amount: AZTEC });
    const ctx = (to: string, l1 = s.l1) => ({ l1, pins: s.pins, store, search: feeSearch(l1, s.pins, [to], 26_578_000n), ours: async () => [order(to)] });
    const slow = { ...s.l1, waitForTransactionReceipt: ((wait) => { let n = 0; return (a: any) => (++n === 2 ? named('WaitForTransactionReceiptTimeoutError') : wait(a)); })(s.l1.waitForTransactionReceipt) };
    expect(await why(runFeeDeposit(ctx(ME, slow), s.wallet, s.w.person.address, order(ME)))).toBe('unconfirmed');
    expect(await why(runFeeDeposit(ctx(ME), s.wallet, s.w.person.address, order(ME)))).toBe('open');
    expect(await why(runFeeDeposit(ctx(SHARED), s.wallet, s.w.person.address, order(SHARED)))).toBe('no error');
  });

  it('what somebody else paid with the same link is not said to be this wallet\'s, and what this one paid is', async () => {
    const s = await openFees();
    const { findFeeDeposits, feeSearch, paidFeesStore } = await import('@/lib/aztec/fee-juice-deposits');
    const secretHash = `0x${'11'.repeat(32)}`;
    await s.w.send(s.token, s.w.usdcAbi, 'mint', [s.w.other.address, 50n * AZTEC]);
    await s.deposit(4n * AZTEC, secretHash, ME, s.w.other);
    await s.deposit(6n * AZTEC, secretHash, ME);
    const store = paidFeesStore(s.store, s.w.person.address);
    await findFeeDeposits({ l1: s.l1, pins: s.pins, store, by: s.w.person.address, search: feeSearch(s.l1, s.pins, [ME], 26_578_000n), ours: async () => [{ recipient: ME, secretHash }] });
    expect(store.list().map((e) => e.amount)).toEqual([String(6n * AZTEC)]);
  });
});

describe('what is asked of the real networks (test/live/add-money-checks.ts)', () => {
  it('passes with the real portal, and not with another formula, no deposits, or an Aztec that says yes to everything', async () => {
    const { feeDepositsMatch, feeUseIsAnswered } = await import('../../../live/add-money-checks');
    const s = await openFees();
    await expect(feeDepositsMatch(s.l1, s.pins, 0n)).rejects.toThrow('there are always some');
    await s.make().deposit(s.l1, s.wallet, AZTEC);
    expect(await feeDepositsMatch(s.l1, s.pins, 0n)).toMatch(/the last 1, all with .* finds its own \(1\)/);
    const blind = { ...s.l1, getLogs: (q: any) => (q.args ? [] : s.l1.getLogs(q)) };
    await expect(feeDepositsMatch(blind, s.pins, 0n)).rejects.toThrow('does not find');
    await expect(feeDepositsMatch(s.l1, { ...s.pins, rollupVersion: 1 }, 0n)).rejects.toThrow('is not the one computed here');
    expect(await feeUseIsAnswered(s.node)).toContain('proven');
    await expect(feeUseIsAnswered({ findLeavesIndexes: async () => [{ data: 1n }] })).rejects.toThrow('nobody made');
  });
});
