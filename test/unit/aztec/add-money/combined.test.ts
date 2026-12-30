/**
 * Two things go wrong at once, or one goes wrong while the person does something else (docs/plan/PROMPT_ANADIR_DINERO.md,
 * Part 5): the disk is full and the last step is due, somebody signs out with a deposit on its way, cancels it in the wallet
 * with this page closed, or opens another account. The laws are the same: what it says of the money is true, what left is
 * found, and nothing is sent twice by itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async () => {}), claimOutcome: vi.fn(), messageArrived: vi.fn(), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { checkBridge, claimOutcome, messageArrived } from '@/lib/aztec/add-money/claim';
import { depositSecret, depositStore, findDeposits, secretHash } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, AddMoneyError } from '@/lib/aztec/add-money/errors';
import { SIGN_MS, alone } from '@/lib/aztec/add-money/patience';
import { ShieldApi, askThroughServer, parseAuthorization } from '@/lib/aztec/add-money/shield-api';
import { AddMoneyWallet, CLAIM_AGAIN_MS, REPLACED_MS, SENT_MS, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { isWalletRecordKey } from '@/lib/aztec/wallet/history';
import { UnconfirmedSendError } from '@/lib/aztec/wallet/unconfirmed';
import { ORIGIN, PORTAL, USDC, memory, openWorld, shieldService, type World } from './world';

vi.setConfig({ testTimeout: 60_000 });
const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
const ROOT = 7n;
const NET = 9_950_000n;
const IN_WALLET = /still in your Ethereum wallet|still there|Nothing was moved|was not made/;
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e?.name}: ${String(e?.message).slice(0, 80)}`));
const named = (name: string) => Promise.reject(Object.assign(new Error('x'), { name }));
/** The minutes that somebody has to answer go by at once; Ethereum's own waits (3 minutes at most) stay as they are. */
const hurry = (from = SIGN_MS) => { const real = globalThis.setTimeout; vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => real(f, (ms ?? 0) >= from && ms !== 180_000 ? 1_000 : ms, ...a)) as any); };

async function setup(over: Partial<AddMoneyHost> = {}, service: Parameters<typeof shieldService>[1] = {}) {
  const w: World = await openWorld();
  const storage = memory();
  const client = w.as(w.person);
  let t = Date.now();
  const host: AddMoneyHost = {
    wallet: {}, node: {}, me, pins: w.pins, newDeposits: true, spares: [], secret: (i) => depositSecret(ROOT, me, i), held: async () => 0n, assertCanDeposit: vi.fn(async () => {}), assertCanClaim: vi.fn(async () => {}), canPay: async () => true,
    claimAndShield: vi.fn(async () => ({})), ...over,
  };
  const l1 = { ...w.pub } as any;
  const shield = shieldService(w, service);
  const make = (s: Pick<Storage, 'getItem' | 'setItem'> = storage) => new AddMoneyWallet(host, l1, s, new ShieldApi(shield.ask), () => t);
  const wallet = make();
  const signer: any = { account: w.person.address, chainId: 1, writeContract: (a: any) => client.writeContract(a), signMessage: (message: string) => client.signMessage({ message }) };
  const deposit = (o: object = {}, from = wallet) => from.deposit({ amount: 10n * USDC, shown: NET, wallet: signer, origin: ORIGIN, ...o });
  const phases = async (from = make()) => (await from.deposits()).map((d) => d.phase);
  /** Somebody else's deposit to this account, with a secret hash read from an earlier one: it is on Ethereum for everybody to see. */
  const gift = async (amount: bigint, index = 0) => {
    const other = new ShieldApi(shield.ask);
    const c = w.as(w.other);
    const p = await other.permission({ l1Address: w.other.address, l2Address: `0x${'22'.repeat(32)}`, origin: ORIGIN, chainId: 1, signMessage: (message) => c.signMessage({ message }) }, 10n * USDC, async () => (await w.pub.getBlock()).timestamp);
    await w.send(w.usdc, w.usdcAbi, 'mint', [w.other.address, 100n * USDC]);
    await w.send(w.usdc, w.usdcAbi, 'approve', [w.portal, 100n * USDC], w.other);
    await w.send(w.portal, PORTAL.abi, 'depositToAztecPublic', [me.toString(), amount, await secretHash(await depositSecret(ROOT, me, index)), p.cleanHands, p.passport], w.other);
  };
  /** The deposit is sent, this device writes it down, and its confirmation never comes: as when the page is closed right then. */
  const sentOnly = async () => {
    const wait = l1.waitForTransactionReceipt;
    let n = 0;
    l1.waitForTransactionReceipt = (a: any) => (++n === 2 ? Promise.reject(new Error('timeout')) : wait(a));
    const why = await reason(deposit());
    l1.waitForTransactionReceipt = wait;
    return why;
  };
  return { w, wallet, make, host, l1, storage, signer, shield, deposit, phases, gift, sentOnly, later: (ms: number) => { t += ms; }, now: () => t };
}

beforeEach(() => { vi.mocked(messageArrived).mockReset().mockResolvedValue(false); vi.mocked(claimOutcome).mockReset().mockResolvedValue('claimable'); vi.mocked(checkBridge).mockReset().mockResolvedValue(undefined); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('signing out with a deposit on its way', () => {
  it('keeps what this device knows of it, as it keeps the rest of the private wallet\'s record', async () => {
    const s = await setup();
    await s.deposit();
    const [key] = s.storage.data.keys();
    expect(isWalletRecordKey(key)).toBe(true);
  });
});

describe('the disk is full', () => {
  const fill = (s: Awaited<ReturnType<typeof setup>>) => { s.storage.setItem = () => { throw new Error('QuotaExceeded'); }; };
  it('and a deposit is found on Ethereum: it is shown, and can be finished', async () => {
    const s = await setup();
    await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } };
    const phone = s.make(full);
    const [d] = await phone.deposits();
    expect(d?.phase).toBe('ready');
    expect((await phone.finish(d.id)).state).toBe('claimed');
    expect((await phone.deposits()).map((x) => x.phase)).toEqual(['done']);
    expect(s.host.claimAndShield).toHaveBeenCalledOnce();
  });
  it('and another tab, with room, finishes what this one could only remember: it is not offered again here', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    const here = s.make({ getItem: (k: string) => (written ? s.storage.getItem(k) : null), setItem: () => { throw new Error('QuotaExceeded'); } });
    let written = false;
    expect(await s.phases(here)).toEqual(['ready']);
    written = true;
    depositStore(s.storage, me.toString()).put({ ...e, state: 'claimed' });
    expect(await s.phases(here)).toEqual(['done']);
  });
  it('and the last step is due: it is done, and never says that the deposit was not made', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    fill(s);
    expect((await s.wallet.finish(e.id)).state).toBe('claimed');
  });
  it('and the list cannot be read either: it is made again all the same', async () => {
    const s = await setup();
    await s.deposit();
    s.storage.data.set([...s.storage.data.keys()][0], 'broken');
    fill(s);
    const w = s.make();
    await w.rebuild();
    expect(await s.phases(w)).toEqual(['crossing']);
  });
  it('but a new deposit still needs to be written down before it is made', async () => {
    const s = await setup();
    fill(s);
    expect(await reason(s.deposit())).toBe('record');
    expect(await s.w.usdcOf(s.w.person.address)).toBe(1000n * USDC);
  });
});

describe('the last step', () => {
  it('was sent and nobody confirms it for ten minutes: it is not offered again at that very moment', async () => {
    const s = await setup();
    s.host.claimAndShield = vi.fn(async () => { s.later(11 * 60_000); throw new UnconfirmedSendError(`0x${'1'.repeat(64)}`); });
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    await s.wallet.finish(e.id).catch(() => {});
    expect(await s.phases()).toEqual(['sending']);
    expect(await reason(s.wallet.finish(e.id))).toBe('claiming');
    s.later(CLAIM_AGAIN_MS + 1);
    expect(await s.phases()).toEqual(['ready']);
  });
  it('the Fee Juice was spent meanwhile: it says so, and where the money is', async () => {
    const s = await setup({ claimAndShield: async () => { throw new Error('Not enough Fee Juice for this transaction: right now it may cost up to 5 AZTEC. Nothing was sent.'); } });
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    expect(await reason(s.wallet.finish(e.id))).toBe('lastjuice');
    expect(ADD_MONEY_MESSAGES['lastjuice' as keyof typeof ADD_MONEY_MESSAGES]).toMatch(/Nothing is lost/);
    expect(await s.phases()).toEqual(['ready']); // and can be repeated at once
  });
  it('Aztec takes the question and never answers: it stops waiting', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    vi.mocked(s.host.assertCanClaim).mockReturnValue(new Promise(() => {}));
    hurry(60_000);
    expect(await reason(s.wallet.finish(e.id))).toBe('claim');
    vi.mocked(s.host.assertCanClaim).mockResolvedValue(undefined);
    expect(await reason(s.wallet.finish(e.id))).toBe('no error');
  });
});

describe('Aztec takes a question and never answers, before a deposit', () => {
  it.each(['held', 'assertCanDeposit', 'canPay', 'the bridge'] as const)('%s: it stops waiting, nothing moved, and it can be tried again', async (what) => {
    const s = await setup();
    const never = () => new Promise<never>(() => {});
    const good = what === 'the bridge' ? null : s.host[what];
    if (what === 'the bridge') vi.mocked(checkBridge).mockImplementation(never); else (s.host as any)[what] = never;
    hurry(60_000);
    expect(await reason(s.deposit())).toBe('network');
    if (what === 'the bridge') vi.mocked(checkBridge).mockResolvedValue(undefined); else (s.host as any)[what] = good;
    expect(await reason(s.deposit())).toBe('no error');
  });
});

describe('with this page closed', () => {
  it('the person cancels it in the wallet: it is not "on its way" for a day', async () => {
    const s = await setup();
    // Sent, and still waiting for a miner.
    await s.w.provider.request({ method: 'evm_setAutomine', params: [false] });
    const mine = () => s.w.provider.request({ method: 'evm_mine', params: [] });
    const real = s.signer.writeContract;
    s.signer.writeContract = async (a: any) => { const h = await real(a); if (a.functionName === 'approve') await mine(); return h; };
    s.l1.waitForTransactionReceipt = ((wait) => (a: any) => wait({ ...a, timeout: a.timeout ? 200 : undefined }))(s.l1.waitForTransactionReceipt);
    expect(await reason(s.deposit())).toBe('unconfirmed');
    expect(await s.phases()).toEqual(['waiting']);
    // The same number, more gas, to nobody: what "cancel" does in every wallet.
    const nonce = Number(await s.w.provider.request({ method: 'eth_getTransactionCount', params: [s.w.person.address, 'latest'] }));
    const gas = (await s.w.pub.estimateFeesPerGas()).maxFeePerGas! * 20n;
    await s.w.as(s.w.person).sendTransaction({ to: s.w.person.address, value: 0n, nonce, maxFeePerGas: gas, maxPriorityFeePerGas: gas });
    await mine();
    await s.w.provider.request({ method: 'evm_setAutomine', params: [true] });
    const w = s.make();
    expect(await s.phases(w)).toEqual(['waiting']); // one server of the network may be behind the others: not on the first word
    s.later(REPLACED_MS + 1);
    const [d] = await w.deposits();
    expect([d.phase, d.why]).toEqual(['failed', 'cancelled']);
    expect(await reason(s.deposit({}, s.make()))).toBe('no error');
  });
  it('nobody has seen the transaction, as with the wallets that send it in private: it is still waited for', async () => {
    const s = await setup();
    expect(await s.sentOnly()).toBe('unconfirmed');
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = () => named('TransactionReceiptNotFoundError');
    s.l1.getTransaction = () => named('TransactionNotFoundError');
    s.later(3 * 3_600_000);
    expect(await s.phases()).toEqual(['waiting']);
  });
  it('nobody ever saw its number, and the person sent other things meanwhile: that is not a cancellation', async () => {
    const s = await setup();
    s.l1.getTransaction = () => named('TransactionNotFoundError');
    expect(await s.sentOnly()).toBe('unconfirmed');
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = () => named('TransactionReceiptNotFoundError');
    await s.w.as(s.w.person).sendTransaction({ to: s.w.other.address, value: 1n });
    const w = s.make();
    expect(await s.phases(w)).toEqual(['waiting']);
    s.later(REPLACED_MS + 1);
    expect(await s.phases(w)).toEqual(['waiting']);
  });
  it('Ethereum refuses it: it says so, instead of taking it off the screen without a word', async () => {
    const s = await setup();
    expect(await s.sentOnly()).toBe('unconfirmed');
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = async () => ({ status: 'reverted', logs: [] });
    const [d] = await s.make().deposits();
    expect([d?.phase, d?.why]).toEqual(['failed', 'refused']);
    expect(await reason(s.deposit({}, s.make()))).not.toBe('open');
  });
  it('it is given up after a day: it says so for some days, and does not keep another from being made', async () => {
    const s = await setup();
    expect(await s.sentOnly()).toBe('unconfirmed');
    const { getLogs } = s.l1;
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = () => named('TransactionReceiptNotFoundError');
    s.later(SENT_MS + 1);
    const [d] = await s.make().deposits();
    expect([d?.phase, d?.why]).toEqual(['failed', 'unknown']);
    s.later(8 * SENT_MS);
    expect(await s.phases()).toEqual([]);
    s.l1.getLogs = getLogs;
    expect(await s.phases()).toEqual(['crossing']); // and if it appears, it is back
  });
});

describe('the person cancels it in the wallet while this page waits', () => {
  it('it says that this deposit was not made, and not that Ethereum refused it', async () => {
    const s = await setup();
    const wait = s.l1.waitForTransactionReceipt;
    let n = 0;
    s.l1.waitForTransactionReceipt = async (a: any) => (++n === 2 ? { status: 'success', logs: [], transactionHash: `0x${'9'.repeat(64)}` } : wait(a));
    s.l1.getLogs = async () => [];
    expect(await reason(s.deposit())).toBe('cancelled');
  });
  it('the approval takes longer than three minutes: it does not say that it failed', async () => {
    const s = await setup();
    s.l1.waitForTransactionReceipt = () => named('WaitForTransactionReceiptTimeoutError');
    expect(await reason(s.deposit())).toBe('slow');
  });
});

describe('a deposit was sent and nobody confirms it, and the person tries again with no connection', () => {
  it.each(['held', 'assertCanDeposit'] as const)('%s fails: it does not say that the money is still in the Ethereum wallet', async (what) => {
    const s = await setup();
    expect(await s.sentOnly()).toBe('unconfirmed');
    (s.host as any)[what] = () => named('HttpRequestError');
    const why = await reason(s.deposit());
    expect(why).toBe('open');
    expect(ADD_MONEY_MESSAGES[why as 'open']).not.toMatch(IN_WALLET);
  });
  it('another tab sends it while this one asks for the balance, and then the connection fails: the same', async () => {
    const s = await setup();
    const e = await s.deposit();
    const store = depositStore(s.storage, me.toString());
    store.put({ ...e, state: 'claimed' });
    s.host.held = async () => { const { messageHash: _m, leafIndex: _l, ...sent } = { ...e, state: 'sent' as const }; store.put(sent); return 0n; };
    s.host.assertCanDeposit = () => named('HttpRequestError');
    expect(await reason(s.deposit())).toBe('open');
  });
});

describe('another private account is opened in this tab', () => {
  it('while money is asked for one, nothing is done with the other', async () => {
    let open = 'mine';
    const s = await setup({ held: async () => { if (open !== 'mine') throw new AddMoneyError('account' as never); return 0n; } });
    open = 'another';
    expect(await reason(s.deposit())).toBe('account');
  });
});

describe('an Ethereum server that answers, and badly', () => {
  it('is an hour behind: its word on what there is and what time it is does not count, and nothing is signed for it', async () => {
    const s = await setup();
    const real = s.l1.getBlock;
    s.l1.getBlock = async () => { const b = await real(); return { ...b, timestamp: b.timestamp - 3_600n }; };
    const ask = async (op: any, p: any) => ({ ...(await s.shield.ask(op, p)), at: Date.now() }); // our server says what time it is
    const w = new AddMoneyWallet(s.host, s.l1, s.storage, new ShieldApi(ask));
    expect(await reason(s.deposit({}, w))).toBe('network');
    expect(await s.w.allowanceOf(s.w.person.address)).toBe(0n);
    s.l1.getBlock = real;
    expect(await reason(s.deposit({}, w))).toBe('no error');
  });
  it('with this device\'s clock right and that server behind, the text that is signed carries the right time', async () => {
    const s = await setup();
    const signed: string[] = [];
    const at = Date.now();
    const api = new ShieldApi(async (op, p) => ({ ...(await s.shield.ask(op, p)), at }), () => at);
    await api.permission({ l1Address: s.w.person.address, l2Address: me.toString(), origin: ORIGIN, chainId: 1, signMessage: (m) => { signed.push(m); return s.signer.signMessage(m); } }, 1_000_000n, async () => BigInt(Math.floor(at / 1000)) - 300n).catch(() => {});
    expect(Math.abs(Date.parse(/Issued At: (\S+)/.exec(signed[0])![1]) - at)).toBeLessThan(1_000);
  });
  it('fails in the words of its library: ours are shown, and not those', async () => {
    const s = await setup();
    const real = s.l1.readContract;
    const error = Object.assign(new Error('The contract function "underlying" returned no data ("0x").'), { name: 'ContractFunctionExecutionError', shortMessage: 'The contract function "underlying" returned no data ("0x").' });
    for (const f of ['underlying', 'balanceOf', 'allowance']) {
      s.l1.readContract = (a: any) => (a.functionName === f ? Promise.reject(error) : real(a));
      expect(await reason(s.deposit()), f).toBe('network');
    }
    expect(await reason(s.wallet.quote(10n * USDC))).toBe('no error');
    s.l1.readContract = () => Promise.reject(error);
    expect(await reason(s.wallet.quote(10n * USDC))).toBe('network');
  });
  it('or the private wallet, answers with nothing: it does not say "cannot read properties of undefined"', async () => {
    const s = await setup({ held: async () => (undefined as any).balance });
    expect(await reason(s.deposit())).toBe('network');
  });
  it('knows no transaction, and says it with nothing at all: the deposits are shown', async () => {
    const s = await setup();
    expect(await s.sentOnly()).toBe('unconfirmed');
    s.l1.getLogs = async () => [];
    s.l1.getTransaction = async () => null;
    s.l1.getTransactionReceipt = async () => null;
    expect(await s.phases()).toEqual(['waiting']);
  });
});

describe('Shield lowers its fee between the look and the signature', () => {
  it('it is the fee that changed, and not a deposit that Aztec would not know', async () => {
    const s = await setup();
    const real = s.l1.readContract;
    s.l1.readContract = async (a: any) => (a.functionName === 'calculateFee' ? 100_000n : real(a)); // it was 1% when it was read
    expect(await reason(s.deposit({ shown: 9_900_000n }))).toBe('fee');
  });
});

describe('what our own server refuses', () => {
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  it.each([
    [451, { code: 'GEO_RESTRICTED' }, 'place'], [403, { code: 'PERSONHOOD_REQUIRED' }, 'document'], [403, { error: 'Forbidden' }, 'session'], [401, { code: 'NO_SESSION' }, 'session'],
    [404, { error: 'Adding money is not open.' }, 'paused'], [429, { error: 'Too many tries.' }, 'service'], [502, { error: 'x' }, 'service'],
  ])('%i %j reads as what it is', async (status, body, why) => {
    answer(status, body);
    const s = await setup();
    const api = new ShieldApi(askThroughServer);
    expect(await reason(api.permission({ l1Address: s.w.person.address, l2Address: me.toString(), origin: ORIGIN, chainId: 1, signMessage: s.signer.signMessage }, 1_000_000n, async () => 1n))).toBe(why);
    expect(ADD_MONEY_MESSAGES[why as keyof typeof ADD_MONEY_MESSAGES]).toMatch(IN_WALLET);
  });
});

describe('Shield\'s authorization', () => {
  it('for ten serves for eight: a smaller second try is not held back half an hour', async () => {
    let given = 0;
    const s = await setup({}, { passport: (a) => (++given === 1 ? new Response(JSON.stringify(a)) : new Response('{"reason":"pending_hold"}', { status: 403 })) });
    const real = s.signer.writeContract;
    s.signer.writeContract = () => Promise.reject(Object.assign(new Error('x'), { code: 4001 }));
    expect(await reason(s.deposit())).toBe('rejected');
    s.signer.writeContract = real;
    expect(await reason(s.deposit({ amount: 8n * USDC, shown: 7_960_000n }))).toBe('no error');
  });
  it('is not lent to another Ethereum wallet', async () => {
    const s = await setup();
    s.signer.writeContract = () => Promise.reject(Object.assign(new Error('x'), { code: 4001 }));
    await reason(s.deposit());
    await s.w.send(s.w.usdc, s.w.usdcAbi, 'mint', [s.w.other.address, 100n * USDC]);
    const c = s.w.as(s.w.other);
    const asked = s.shield.calls.length;
    expect(await reason(s.deposit({ wallet: { account: s.w.other.address, chainId: 1, writeContract: (a: any) => c.writeContract(a), signMessage: (message: string) => c.signMessage({ message }) } }))).toBe('no error');
    expect(s.shield.calls.length).toBeGreaterThan(asked);
  });
});

describe('somebody else deposits to this account, with a secret hash they read on Ethereum', () => {
  it('next to nothing: it is ours, and it does not keep the person from adding money', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    await s.wallet.finish(e.id);
    vi.mocked(messageArrived).mockResolvedValue(false);
    await s.gift(1n);
    expect((await s.make().deposits()).map((d) => [d.phase, d.net])).toEqual([['crossing', '1'], ['done', String(NET)]]);
    expect(await reason(s.deposit({}, s.make()))).toBe('no error');
  });
  it('the same amount, while ours waits for a miner: both are found', async () => {
    const s = await setup();
    const { getLogs } = s.l1;
    s.l1.getLogs = async () => [];
    expect(await s.sentOnly()).toBe('unconfirmed');
    await s.gift(10n * USDC);
    s.l1.getLogs = async (a: any) => (await getLogs(a)).slice(-1); // theirs is there first
    await s.make().deposits();
    s.l1.getLogs = getLogs;
    s.later(SENT_MS / 24);
    expect(await s.phases()).toEqual(['crossing', 'crossing']);
  });
});

describe('two answers at the same time', () => {
  it('a search that began before the last step does not undo it', async () => {
    const s = await setup();
    const e = await s.deposit();
    const store = depositStore(s.storage, me.toString());
    const { messageHash: _m, leafIndex: _l, ...sent } = { ...e, state: 'sent' as const };
    store.put(sent); // as this device had it before Ethereum confirmed it
    // The search reads the list, and before it writes, another tab confirms this very deposit and finishes it.
    const list = store.list;
    let first = true;
    const slow = { ...store, list: () => { const was = list(); if (first) { first = false; queueMicrotask(() => store.put({ ...e, state: 'claimed' })); } return was; } };
    await findDeposits({ l1: s.l1, pins: s.w.pins, me: me.toString(), secret: s.host.secret, store: slow });
    expect(store.list().map((x) => x.state)).toEqual(['claimed']);
  });
  it('the list of this device breaks while the wallet is asked: the deposit goes on', async () => {
    const s = await setup();
    const real = s.signer.writeContract;
    const wait = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => wait(f, ms === 30_000 ? 5 : ms, ...a)) as any);
    s.signer.writeContract = async (a: any) => {
      if (a.functionName === 'approve') return real(a);
      s.storage.data.set([...s.storage.data.keys()][0], 'broken by another tab');
      await new Promise((r) => { wait(r, 60); });
      return real(a);
    };
    expect(await reason(s.deposit())).toBe('no error');
  });
});

describe('a browser whose locks do not work', () => {
  it.each(['SecurityError', 'InvalidStateError'])('%s: it goes on without them', async (name) => {
    vi.stubGlobal('navigator', { locks: { request: () => named(name) } });
    expect(await alone('x', 'tab', async () => 'done')).toBe('done');
  });
  it('an error of the work itself is not taken for one of the locks, and the work is not done twice', async () => {
    vi.stubGlobal('navigator', { locks: { request: async (_n: string, _o: object, fn: (l: object) => unknown) => fn({}) } });
    let n = 0;
    expect(await reason(alone('x', 'tab', async () => { n++; throw new AddMoneyError('eth'); }))).toBe('eth');
    expect(n).toBe(1);
  });
});

describe('any answer at all', () => {
  const junk = fc.anything({ maxDepth: 2, withBigInt: false });
  it('of Shield ends in one of our sentences, and never in a permission that is not one', async () => {
    const s = await setup();
    const part = fc.oneof(junk, fc.constantFrom('10000000', '99999999999', `0x${'11'.repeat(65)}`, 0, -1, 1e21, '0x', null));
    await fc.assert(fc.asyncProperty(fc.integer({ min: 200, max: 599 }), fc.oneof(junk, fc.record({ l1Signature: part, nonce: part, maxAmount: part, deadline: part, reason: part, token: part, user: part })), async (status, body) => {
      const text = JSON.stringify(body) ?? '';
      const api = new ShieldApi(async (op) => (op === 'nonce' ? { status: 200, text: 'abcDEF1234567890' } : { status, text }));
      const e = await api.permission({ l1Address: s.w.person.address, l2Address: me.toString(), origin: ORIGIN, chainId: 1, signMessage: async () => `0x${'11'.repeat(65)}` }, 10n * USDC, async () => 1_000n).catch((x) => x);
      if (e instanceof Error) expect(e, text).toBeInstanceOf(AddMoneyError);
      else { const p = e.passport.signature === '0x' ? e.cleanHands : e.passport; expect(p.maxAmount >= 10n * USDC && p.deadline >= 1_180n && /^0x[0-9a-f]{130}$/i.test(p.signature), text).toBe(true); }
    }), { numRuns: 400 });
    expect(() => parseAuthorization(null, 1n, 1n)).toThrow(AddMoneyError);
  });
  it('of an Ethereum server to "which deposits are there" neither breaks the list nor invents one', async () => {
    const s = await setup();
    const hash = await secretHash(await depositSecret(ROOT, me, 0));
    const part = fc.oneof(junk, fc.constantFrom(me.toString(), hash, 1n, -1n, '5', `0x${'0'.repeat(64)}`));
    const event = fc.record({ address: fc.constantFrom(s.w.portal, '0x00'), transactionHash: fc.oneof(junk, fc.constant(`0x${'1'.repeat(64)}`)), args: fc.oneof(junk, fc.record({ to: fc.constant(me.toString()), secretHash: fc.constant(hash), amount: part, fee: part, index: part, key: part })) });
    await fc.assert(fc.asyncProperty(fc.array(event, { maxLength: 3 }), async (logs) => {
      const store = depositStore(memory(), me.toString());
      expect((await findDeposits({ l1: { ...s.l1, getLogs: async () => logs } as any, pins: s.w.pins, me: me.toString(), secret: s.host.secret, store })).changed).toBe(0);
      expect(store.list()).toEqual([]);
    }), { numRuns: 60 });
  });
  it('in the saved list: it is read whole or said to be unreadable, and it can always be made again', () => {
    const entry = { id: 'a', index: 0, amount: '1', net: '1', state: 'mined', messageHash: `0x${'1'.repeat(64)}`, leafIndex: '1', updatedAt: 1 };
    fc.assert(fc.property(fc.oneof(fc.string(), fc.json(), fc.array(fc.oneof(junk, fc.constant(entry), fc.record({ ...Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, fc.oneof(junk, fc.constant(v))])) }))).map((v) => JSON.stringify(v) ?? '')), (text) => {
      const s = memory();
      const store = depositStore(s, me.toString());
      store.put(entry as any);
      s.data.set([...s.data.keys()][0], text);
      let list: unknown[] | null = null;
      try { list = store.list(); } catch (e) { expect((e as AddMoneyError).reason).toBe('unreadable'); }
      if (list) for (const e of list as any[]) expect(typeof e.id === 'string' && BigInt(e.net) > 0n).toBe(true);
      store.rebuild();
      expect(Array.isArray(store.list())).toBe(true);
    }), { numRuns: 500 });
  });
});
