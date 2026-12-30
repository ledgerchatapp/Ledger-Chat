/**
 * What goes wrong around a deposit (docs/plan/PROMPT_ANADIR_DINERO.md): the network that goes away at each step, a wallet
 * that never answers, a server that answers badly, two tabs, and a record that cannot be read. In every case the person
 * must be told where the money is, a deposit must never disappear from the screen, and nothing is sent twice by itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async () => {}), claimOutcome: vi.fn(), messageArrived: vi.fn(), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { claimOutcome, messageArrived } from '@/lib/aztec/add-money/claim';
import { depositSecret } from '@/lib/aztec/add-money/deposit';
import { AddMoneyError } from '@/lib/aztec/add-money/errors';
import { moneyMoving } from '@/lib/aztec/single-flight';
import { askShield } from '@/lib/aztec/add-money/relay';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { LOOK_MS, SIGN_MS } from '@/lib/aztec/add-money/patience';
import { AddMoneyWallet, SENT_MS, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { UnconfirmedSendError } from '@/lib/aztec/wallet/unconfirmed';
import { ORIGIN, USDC, memory, openWorld, shieldService, type World } from './world';

vi.setConfig({ testTimeout: 60_000 });
const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
const NET = 9_950_000n;
const reason = (p: Promise<unknown>) => p.then(() => 'no error', (e) => (e instanceof AddMoneyError ? e.reason : `other: ${e.name}: ${String(e.message).slice(0, 80)}`));
const offline = () => Promise.reject(Object.assign(new Error('HTTP request failed. URL: https://rpc.example/v2/KEY'), { name: 'HttpRequestError' }));

async function setup(over: Partial<AddMoneyHost> = {}, service: Parameters<typeof shieldService>[1] = {}) {
  const w: World = await openWorld();
  const storage = memory();
  const client = w.as(w.person);
  let t = Date.now();
  const host: AddMoneyHost = {
    wallet: {}, node: {}, me, pins: w.pins, newDeposits: true, spares: [], secret: (i) => depositSecret(7n, me, i), held: async () => 0n, assertCanDeposit: vi.fn(async () => {}), assertCanClaim: vi.fn(async () => {}), canPay: async () => true,
    claimAndShield: vi.fn(async () => ({})), ...over,
  };
  const l1 = { ...w.pub } as any;
  const shield = shieldService(w, service);
  const make = (s = storage) => new AddMoneyWallet(host, l1, s, new ShieldApi(shield.ask), () => t);
  const wallet = make();
  const writes: string[] = [];
  const signer: any = { account: w.person.address, chainId: 1, writeContract: (a: any) => { writes.push(a.functionName); return client.writeContract(a); }, signMessage: (message: string) => client.signMessage({ message }) };
  const deposit = (o: object = {}, from = wallet) => from.deposit({ amount: 10n * USDC, shown: NET, wallet: signer, origin: ORIGIN, ...o });
  return { w, wallet, make, host, l1, storage, signer, writes, shield, deposit, later: (ms: number) => { t += ms; }, now: () => t };
}

beforeEach(() => { vi.mocked(messageArrived).mockReset().mockResolvedValue(false); vi.mocked(claimOutcome).mockReset().mockResolvedValue('claimable'); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
/** The time a wallet has to answer (5 and 10 minutes) goes by at once; Ethereum's own waits (3 minutes at most) stay as they are. */
const hurry = () => { const real = globalThis.setTimeout; vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => real(f, (ms ?? 0) >= SIGN_MS ? 1_000 : ms, ...a)) as any); };

describe('a deposit never disappears from the screen', () => {
  it('Aztec does not answer, and the Ethereum server forgot the old logs: a deposit of two days ago is still there', async () => {
    const s = await setup();
    await s.deposit();
    s.later(2 * SENT_MS);
    vi.mocked(messageArrived).mockRejectedValue(new Error('fetch failed'));
    s.l1.getLogs = async () => [];
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
  it('neither Ethereum nor Aztec can say anything of it: no answer is not a no', async () => {
    const s = await setup();
    const e = await s.deposit();
    s.later(2 * SENT_MS);
    vi.mocked(messageArrived).mockRejectedValue(new Error('fetch failed'));
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = () => Promise.reject(Object.assign(new Error('x'), { name: 'TransactionReceiptNotFoundError' }));
    const w = s.make();
    expect((await w.deposits()).map((d) => d.phase)).toEqual(['crossing']);
    expect(await reason(w.finish(e.id))).toBe('claim'); // and not "it has not reached Aztec", which nobody said
  });
  it('one that waits for its last step is before the ones that are done, whenever they were made', async () => {
    const s = await setup();
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    const [key, text] = [...s.storage.data.entries()][0];
    s.storage.data.set(key, JSON.stringify([...JSON.parse(text), { ...e, id: 'newer', state: 'claimed', messageHash: `0x${'2'.repeat(64)}`, updatedAt: s.now() + 1 }]));
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['ready', 'done']);
  });
  it('one that was given up comes back when Ethereum shows it again', async () => {
    const s = await setup();
    await s.deposit();
    const { getLogs, getTransactionReceipt } = s.l1;
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = async () => { throw Object.assign(new Error('x'), { name: 'TransactionReceiptNotFoundError' }); };
    s.later(SENT_MS + 1);
    await s.make().deposits();
    Object.assign(s.l1, { getLogs, getTransactionReceipt });
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
});

describe('the connection goes away', () => {
  it.each(['readContract', 'getBalance', 'estimateFeesPerGas', 'getBlock'])('before anything is sent, in %s: it says so in our words, and nothing moved', async (name) => {
    const s = await setup();
    const real = s.l1[name];
    let on = false;
    s.l1[name] = (a: any) => (on ? offline() : real(a));
    on = true;
    expect(await reason(s.deposit())).toBe('network');
    expect(s.writes).toEqual([]);
  });
  it('while the balance of this wallet is read', async () => {
    const s = await setup({ held: async () => { throw new TypeError('Failed to fetch'); } });
    expect(await reason(s.deposit())).toBe('network');
  });
  it('an old question to the wallet that nobody answered does not make this screen search Ethereum for ever', async () => {
    const s = await setup();
    s.signer.writeContract = async (a: any) => { if (a.functionName === 'approve') return s.w.as(s.w.person).writeContract(a); throw new Error('connection lost'); };
    expect(await reason(s.deposit())).toBe('unclear');
    s.later(3 * SENT_MS);
    const real = s.l1.getLogs;
    let searches = 0;
    s.l1.getLogs = (a: any) => { searches++; return real(a); };
    const w = s.make();
    await w.deposits(); s.later(15_000); await w.deposits(); s.later(15_000); await w.deposits();
    expect(searches).toBe(1);
  });
  it('while it may still appear it is looked for at once, and later only now and then', async () => {
    const s = await setup();
    s.signer.writeContract = async (a: any) => { if (a.functionName === 'approve') return s.w.as(s.w.person).writeContract(a); throw new Error('connection lost'); };
    await reason(s.deposit());
    const real = s.l1.getLogs;
    let searches = 0;
    s.l1.getLogs = (a: any) => { searches++; return real(a); };
    const w = s.make();
    await w.deposits(); s.later(31_000); await w.deposits();
    expect(searches).toBe(2);
    s.later(20 * 60_000); await w.deposits(); s.later(31_000); await w.deposits();
    expect(searches).toBe(3);
  });
});

describe('the wallet does not answer', () => {
  it.each(['sign', 'approve', 'deposit'] as const)('to %s: it stops waiting, and says what to do', async (at) => {
    const s = await setup();
    const never = () => new Promise<never>(() => {});
    const real = s.signer.writeContract;
    if (at === 'sign') s.signer.signMessage = never;
    else s.signer.writeContract = (a: any) => ((a.functionName === 'approve') === (at === 'approve') ? never() : real(a));
    hurry();
    expect(await reason(s.deposit())).toBe(at === 'deposit' ? 'unclear' : 'silent');
    s.signer.signMessage = (message: string) => s.w.as(s.w.person).signMessage({ message });
    s.signer.writeContract = real;
    expect(await reason(s.deposit())).toBe(at === 'deposit' ? 'open' : 'no error'); // only a question that may have been sent keeps the next one waiting
  });
  it('and says yes much later: the deposit is written down all the same', async () => {
    const s = await setup();
    const real = s.signer.writeContract;
    let yes = () => {};
    s.signer.writeContract = (a: any) => (a.functionName === 'approve' ? real(a) : new Promise((ok) => { yes = () => ok(real(a)); }));
    hurry();
    expect(await reason(s.deposit())).toBe('unclear');
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['waiting']);
    yes();
    await vi.waitFor(() => expect(JSON.parse([...s.storage.data.values()][0])[0].l1TxHash).toMatch(/^0x[0-9a-f]{64}$/));
  });
  it.each([
    ['it is on another network', { name: 'ContractFunctionExecutionError', cause: { name: 'ChainMismatchError', message: 'x' } }, 'chain'],
    ['it is locked, or on another account', { code: 4100, message: 'The requested method and/or account has not been authorized' }, 'wallet'],
    ['it already has a question open', { cause: { code: -32002, message: 'Request already pending' } }, 'wallet'],
  ])('%s: nothing was sent, and another try is possible at once', async (_n, error, why) => {
    const s = await setup();
    const real = s.signer.writeContract;
    s.signer.writeContract = (a: any) => (a.functionName === 'approve' ? real(a) : Promise.reject(error));
    expect(await reason(s.deposit())).toBe(why);
    s.signer.writeContract = real;
    expect(await reason(s.deposit())).toBe('no error');
  });
});

describe('an error that does not say whether it was sent', () => {
  it.each([['the number that wallets use for "busy" and servers for "no answer in time"', { code: -32002, message: 'request timed out' }], ['the wallet disconnected', { code: 4900, message: 'Disconnected' }], ['nothing', undefined]])('%s: it counts as sent until Ethereum says', async (_n, error) => {
    const s = await setup();
    const real = s.signer.writeContract;
    s.signer.writeContract = (a: any) => (a.functionName === 'approve' ? real(a) : Promise.reject(error));
    expect(await reason(s.deposit())).toBe('unclear');
    expect(await reason(s.deposit())).toBe('open');
  });
});

describe('once the wallet has sent it, nothing says that it did not', () => {
  const afterSending = async (break_: (s: Awaited<ReturnType<typeof setup>>) => void) => {
    const s = await setup();
    const real = s.signer.writeContract;
    s.signer.writeContract = async (a: any) => { const hash = await real(a); if (a.functionName !== 'approve') break_(s); return hash; };
    return s;
  };
  it('the connection goes away right then: it is looked up, and found', async () => {
    let down = false;
    const s = await afterSending(() => { down = true; });
    const wait = s.l1.waitForTransactionReceipt;
    s.l1.waitForTransactionReceipt = (a: any) => (down ? offline() : wait(a));
    expect(await reason(s.deposit())).toBe('unconfirmed');
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
  it('this device cannot write any more: the deposit goes on, and Ethereum shows it', async () => {
    const s = await afterSending((x) => { x.storage.setItem = () => { throw new Error('QuotaExceeded'); }; });
    expect(await reason(s.deposit())).toBe('no error');
    expect((await s.make(memory()).deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
  it('a part of the page cannot be downloaded: not "nothing was sent"', async () => {
    let broken = false;
    const s = await setup({ secret: async (i) => { if (broken) throw new TypeError('Failed to fetch dynamically imported module'); return depositSecret(7n, me, i); } });
    const real = s.signer.writeContract;
    s.signer.writeContract = async (a: any) => { const hash = await real(a); broken = a.functionName !== 'approve'; return hash; };
    expect(await reason(s.deposit())).toBe('unconfirmed');
  });
  it('the wallet sent it and its answer got lost: Ethereum shows it, and the screen does not wait for the wallet', async () => {
    const s = await setup();
    const real = s.signer.writeContract;
    s.signer.writeContract = async (a: any) => { const hash = await real(a); return a.functionName === 'approve' ? hash : new Promise(() => {}); };
    const wait = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => wait(f, ms === LOOK_MS ? 20 : ms, ...a)) as any);
    expect(await reason(s.deposit())).toBe('no error');
    expect((await s.wallet.deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
  it.each([['nothing', undefined], ['a number of its own', 'batch-17'], ['a short one', '0x12']])('a wallet that answers with %s instead of a transaction does not break the list for ever', async (_n, answer) => {
    const s = await setup();
    const real = s.signer.writeContract;
    s.signer.writeContract = async (a: any) => { const hash = await real(a); return a.functionName === 'approve' ? hash : answer; };
    expect(await reason(s.deposit())).toBe('unclear');
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
});

describe('a server that never stops answering', () => {
  it('is cut off: our server does not keep reading what Shield sends', async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({ pull(c) { sent++; if (sent > 500) c.close(); else c.enqueue(new Uint8Array(1024)); } });
    await expect(askShield({ apiUrl: 'https://shield.test', l1Portal: `0x${'1'.repeat(40)}` }, 'nonce', {}, async () => new Response(endless))).rejects.toThrow('too much');
    expect(sent).toBeLessThan(30);
  });
  it('an answer cut in the middle of a letter is still read whole', async () => {
    const bytes = new TextEncoder().encode('{"a":"ñ"}');
    const parts = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes.slice(0, 7)); c.enqueue(bytes.slice(7)); c.close(); } });
    expect(await askShield({ apiUrl: 'https://shield.test', l1Portal: `0x${'1'.repeat(40)}` }, 'nonce', {}, async () => new Response(parts))).toEqual({ status: 200, text: '{"a":"ñ"}' });
  });
});

describe('the clock of this device is wrong', () => {
  it('it was a year ahead and somebody set it right: neither a new deposit nor the last step waits a year', async () => {
    const YEAR = 365 * SENT_MS;
    const s = await setup({ claimAndShield: vi.fn(async () => { throw new UnconfirmedSendError(`0x${'1'.repeat(64)}`); }) });
    s.later(YEAR);
    const e = await s.deposit();
    vi.mocked(messageArrived).mockResolvedValue(true);
    await s.wallet.finish(e.id).catch(() => {});
    s.later(-YEAR);
    expect((await s.make().deposits()).map((d) => d.phase)).toEqual(['ready']);
    const t = await setup();
    t.later(YEAR);
    const real = t.signer.writeContract;
    t.signer.writeContract = (a: any) => (a.functionName === 'approve' ? real(a) : Promise.reject(new Error('connection lost')));
    expect(await reason(t.deposit())).toBe('unclear');
    t.later(-YEAR);
    t.signer.writeContract = real;
    expect(await reason(t.deposit({}, t.make()))).toBe('no error');
  });
});

describe('Shield keeps an authorization that was not used', () => {
  it('but one that the portal refused, or that a deposit may have used, is not offered again', async () => {
    let given = 0;
    const s = await setup({}, { passport: (a) => { given++; return new Response(JSON.stringify(a)); } });
    const real = s.l1.simulateContract;
    s.l1.simulateContract = () => Promise.reject(new Error('execution reverted'));
    expect(await reason(s.deposit())).toBe('simulate');
    s.l1.simulateContract = real;
    const write = s.signer.writeContract;
    s.signer.writeContract = (a: any) => (a.functionName === 'approve' ? write(a) : Promise.reject(new Error('connection lost')));
    expect(await reason(s.deposit())).toBe('unclear');
    s.later(16 * 60_000);
    s.signer.writeContract = write;
    expect(await reason(s.deposit())).toBe('no error');
    expect(given).toBe(3);
  });
  it('a second try after a no uses the same one, and does not ask for another that Shield would hold back', async () => {
    let given = 0;
    const s = await setup({}, { passport: (a) => (++given === 1 ? new Response(JSON.stringify(a)) : new Response('{"reason":"pending_hold"}', { status: 403 })) });
    const real = s.signer.writeContract;
    s.signer.writeContract = () => Promise.reject(Object.assign(new Error('x'), { code: 4001 }));
    expect(await reason(s.deposit())).toBe('rejected');
    s.signer.writeContract = real;
    expect(await reason(s.deposit())).toBe('no error');
  });
});

describe('the record of this device', () => {
  it('cannot be read: the deposits are still found on Ethereum, and the last step can be done', async () => {
    const s = await setup();
    await s.deposit();
    const key = [...s.storage.data.keys()][0];
    s.storage.data.set(key, '{"broken":');
    vi.mocked(messageArrived).mockResolvedValue(true);
    const w = s.make();
    expect(await reason(w.deposits())).toBe('unreadable');
    await w.rebuild();
    const [d] = await w.deposits();
    expect(d.phase).toBe('ready');
    expect((await w.finish(d.id)).state).toBe('claimed');
    expect([...s.storage.data.values()]).toContain('{"broken":'); // kept aside, for whoever has to look at it
  });
  it('a slow answer about an old state does not undo a newer one', async () => {
    const s = await setup();
    const e = await s.deposit();
    s.later(2 * SENT_MS);
    s.l1.getLogs = async () => [];
    s.l1.getTransactionReceipt = () => Promise.reject(Object.assign(new Error('x'), { name: 'TransactionReceiptNotFoundError' }));
    let answer: ((_: boolean) => void) | null = null;
    vi.mocked(messageArrived).mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    const slow = s.wallet.deposits();
    await vi.waitFor(() => expect(answer).not.toBeNull());
    const other = s.make();
    vi.mocked(messageArrived).mockResolvedValue(true);
    expect((await other.finish(e.id)).state).toBe('claimed');
    answer!(false); // asked before, answered after
    await slow;
    expect((await other.deposits()).map((d) => d.phase)).toEqual(['done']);
  });
});

describe('while the person is in another app, signing', () => {
  it('this page counts as moving money: it does not load again by itself, nor does the private wallet close', async () => {
    const s = await setup();
    const real = s.signer.writeContract;
    const during: boolean[] = [];
    s.signer.writeContract = (a: any) => { during.push(moneyMoving()); return real(a); };
    expect(await reason(s.deposit())).toBe('no error');
    expect([...during, moneyMoving()]).toEqual([true, true, false]);
  });
});

describe('two tabs', () => {
  it('only one deposits at a time, from the first question on', async () => {
    const held = new Set<string>();
    vi.stubGlobal('navigator', { locks: { request: async (name: string, _o: object, fn: (l: object | null) => Promise<unknown>) => {
      if (held.has(name)) return fn(null);
      held.add(name);
      try { return await fn({ name }); } finally { held.delete(name); }
    } } });
    try {
      const s = await setup();
      vi.resetModules();
      const other = await import('@/lib/aztec/add-money/wallet'); // another tab: the same storage and locks, another memory
      let go: (() => void) | null = null;
      const real = s.signer.signMessage;
      s.signer.signMessage = (m: string) => new Promise((ok) => { go = () => ok(real(m)); });
      const first = reason(s.deposit());
      await vi.waitFor(() => expect(go).not.toBeNull(), 10_000);
      const tab = new other.AddMoneyWallet(s.host, s.l1, s.storage, new ShieldApi(s.shield.ask) as any);
      const second = await tab.deposit({ amount: 10n * USDC, shown: NET, wallet: { ...s.signer, signMessage: real }, origin: ORIGIN }).then(() => 'no error', (e) => e.reason);
      expect(second).toBe('tab');
      go!();
      expect(await first).toBe('no error');
      expect(s.writes).toEqual(['approve', 'depositToAztecPublic']);
    } finally { vi.unstubAllGlobals(); }
  });
});
