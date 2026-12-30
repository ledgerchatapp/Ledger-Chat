/**
 * The long question before every deposit: which ones are on Ethereum already. The server of the app needs 11 seconds for it
 * (30 December 2026) and it grows every day, so here it is slow, refuses long ranges, and breaks halfway.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async () => {}), claimOutcome: vi.fn(async () => 'claimable'), messageArrived: vi.fn(async () => false), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { messageArrived } from '@/lib/aztec/add-money/claim';
import { DEPOSITS_FROM_BLOCK as START, depositSecret } from '@/lib/aztec/add-money/deposit';
import { AGAIN_BLOCKS, DepositSearch, FROM_THE_START_MS, WHOLE_MS, WINDOW } from '@/lib/aztec/add-money/search';
import { ShieldApi } from '@/lib/aztec/add-money/shield-api';
import { WITNESS } from '@/lib/aztec/l1-logs';
import { ARRIVED_MS, AddMoneyWallet, type AddMoneyHost } from '@/lib/aztec/add-money/wallet';
import { ORIGIN, USDC, memory, openWorld, shieldService } from './world';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

/** An Ethereum with deposits in some blocks, and what a server of it does with a question. */
function chain(blocks: bigint[], latest: bigint) {
  const c = {
    blocks: [...blocks], latest, asked: [] as Array<[bigint, bigint | undefined]>,
    /** Before it answers: throws to refuse, waits to be slow. */
    before: async (_from: bigint, _to?: bigint): Promise<void> => {},
    getBlockNumber: async () => c.latest,
    getLogs: async ({ fromBlock, toBlock }: any) => {
      c.asked.push([fromBlock, toBlock]);
      await c.before(fromBlock, toBlock);
      return c.blocks.filter((b) => b >= fromBlock && b <= (toBlock ?? c.latest)).map((blockNumber) => ({ blockNumber }));
    },
  };
  return c;
}
/** What Reown and most free servers do: no more than 10,000 blocks at a time. */
const short = (c: ReturnType<typeof chain>) => { c.before = async (from, to) => { if ((to ?? c.latest) - from > 10_000n) throw new Error('block range too large'); }; };
const FAR = START + 164_000n; // as on 30 December 2026
const search = (c: ReturnType<typeof chain>, now = () => 1_000) => new DepositSearch(c, { address: '0x', event: {}, args: {} }, START, now);
const seen = (logs: any[]) => logs.map((l) => l.blockNumber - START);

describe('looking for the deposits on Ethereum', () => {
  it('a server that takes any range is asked once, and the next time for the last blocks only', async () => {
    const c = chain([START, START + 100_000n], FAR);
    const s = search(c);
    expect(seen(await s.read())).toEqual([0n, 100_000n]);
    expect(c.asked).toEqual([[START, undefined]]);
    c.latest += 50n;
    c.blocks.push(c.latest);
    expect(seen(await s.read())).toEqual([0n, 100_000n, 164_050n]);
    expect(c.asked).toEqual([[START, undefined], [FAR + 1n - AGAIN_BLOCKS, undefined]]);
  });

  it('one that refuses it is asked in windows that leave no block out, and never again for the whole', async () => {
    const edges = [0n, WINDOW - 1n, WINDOW, 4n * WINDOW - 1n, 4n * WINDOW, 163_999n, 164_000n].map((b) => START + b);
    const c = chain(edges, FAR);
    short(c);
    const s = search(c);
    expect((await s.read()).map((l) => l.blockNumber)).toEqual(edges);
    expect(c.asked.length).toBe(1 + 19);
    c.latest += 30_000n; // the device slept for days
    await s.read();
    expect(c.asked.slice(20).every(([from, to]) => (to ?? c.latest) - from < WINDOW)).toBe(true);
  });

  it('one that takes its time with it is not waited for: the client of the app would give up and start over', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const c = chain([START + 5n], FAR);
    c.before = async (from, to) => { if ((to ?? c.latest) - from > 10_000n) await new Promise(() => {}); };
    const read = search(c).read();
    await vi.advanceTimersByTimeAsync(WHOLE_MS);
    vi.useRealTimers();
    expect(seen(await read)).toEqual([5n]);
  });

  it('a connection that is lost halfway goes on from there', async () => {
    const c = chain([START + 1n, START + 100_000n], FAR);
    short(c);
    const { before } = c;
    let left = 1 + 11;
    c.before = async (from, to) => { if (left-- <= 0) throw new Error('fetch failed'); return before(from, to); };
    const s = search(c);
    await expect(s.read()).rejects.toThrow('fetch failed');
    left = Infinity;
    const from = c.asked.length;
    expect(seen(await s.read())).toEqual([1n, 100_000n]);
    expect(c.asked[from][0]).toBe(START + 11n * WINDOW - AGAIN_BLOCKS); // two rounds of four were read, and three windows of the next
  });

  it('one window that is refused does not undo those before it, nor hide a deposit in it behind those that were read after', async () => {
    const c = chain([START + 1n, START + 5n * WINDOW, START + 6n * WINDOW], FAR);
    short(c);
    const { before } = c;
    let bad = true;
    c.before = async (from, to) => { if (bad && from === START + 5n * WINDOW) throw new Error('ranges over 100 blocks are not supported on free plan'); return before(from, to); };
    const s = search(c);
    await expect(s.read()).rejects.toThrow('ranges over 100 blocks');
    bad = false;
    const from = c.asked.length;
    expect(seen(await s.read())).toEqual([1n, 5n * WINDOW, 6n * WINDOW]);
    expect(c.asked[from][0]).toBe(START + 5n * WINDOW - AGAIN_BLOCKS);
  });

  it('two at a time: the second waits for the first, and still sees what came meanwhile', async () => {
    const c = chain([START + 1n], FAR);
    let open = () => {};
    const gate = new Promise<void>((r) => { open = r; });
    c.before = () => gate;
    const s = search(c);
    const [first, second] = [s.read(), s.read()];
    await new Promise((r) => { setTimeout(r, 10); });
    expect(c.asked.length).toBe(1);
    const answer = c.getLogs;
    c.getLogs = async (q: any) => { c.latest = FAR + 1n; c.blocks = [START + 1n, FAR + 1n]; return answer(q); }; // mined after the first question
    open();
    await first;
    expect(seen(await second)).toEqual([1n, 164_001n]);
  });

  it('Ethereum undoes its last blocks: what is not there any more is not said to be', async () => {
    const c = chain([START + 1n, FAR], FAR);
    const s = search(c);
    expect(seen(await s.read())).toEqual([1n, 164_000n]);
    c.blocks = [START + 1n, FAR + 2n];
    c.latest = FAR + 3n;
    expect(seen(await s.read())).toEqual([1n, 164_002n]);
  });

  it('a server that forgot its old logs is not believed for ever, nor one that is an hour behind', async () => {
    let now = 1_000;
    const c = chain([], FAR);
    const s = search(c, () => now);
    expect(await s.read()).toEqual([]);
    c.blocks = [START + 1n];
    expect(await s.read()).toEqual([]);
    now += FROM_THE_START_MS + 1;
    expect(seen(await s.read())).toEqual([1n]);
    c.latest = FAR - AGAIN_BLOCKS - 1n;
    await expect(s.read()).rejects.toMatchObject({ reason: 'search' });
  });

  it('a clock set back starts from the beginning, and does not wait for it to catch up', async () => {
    let now = 5 * FROM_THE_START_MS;
    const c = chain([], FAR);
    const s = search(c, () => now);
    await s.read();
    c.blocks = [START + 1n];
    now = 1_000;
    expect(seen(await s.read())).toEqual([1n]);
  });
});

describe('the wallet, with a search that takes long', () => {
  const me = AztecAddress.fromStringUnsafe('0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42');
  beforeEach(() => { vi.mocked(messageArrived).mockReset().mockResolvedValue(false); });
  async function setup() {
    const w = await openWorld();
    const storage = memory();
    const client = w.as(w.person);
    const host: AddMoneyHost = { wallet: {}, node: {}, me, pins: w.pins, newDeposits: true, spares: [], secret: (i) => depositSecret(7n, me, i), held: async () => 0n, assertCanDeposit: async () => {}, assertCanClaim: async () => {}, canPay: async () => true, claimAndShield: async () => ({}) };
    const l1 = { ...w.pub } as any;
    const make = (s: Pick<Storage, 'getItem' | 'setItem'> = storage) => new AddMoneyWallet(host, l1, s, new ShieldApi(shieldService(w).ask));
    const signer: any = { account: w.person.address, chainId: 1, writeContract: (a: any) => client.writeContract(a), signMessage: (message: string) => client.signMessage({ message }) };
    const deposit = (from = make()) => from.deposit({ amount: 10n * USDC, shown: 9_950_000n, wallet: signer, origin: ORIGIN });
    return { w, l1, host, make, deposit };
  }

  it('what this device knows is there at once', async () => {
    const s = await setup();
    await s.deposit();
    s.l1.getLogs = () => new Promise(() => {});
    const w = s.make();
    void w.deposits();
    expect((await w.known()).map((d) => d.phase)).toEqual(['crossing']);
  });

  describe('the server of the app refuses every search, as on 30 December 2026', () => {
    const refusal = Object.assign(new Error('ranges over 100 blocks are not supported on free plan'), { name: 'RpcRequestError', code: 35 });
    /** This Ethereum as a spare server gives it: with everybody's Fee Juice in it, and `more`. */
    const spareOf = (w: Awaited<ReturnType<typeof openWorld>>, more: (logs: any[]) => any[] = (l) => l) => ({
      getBlockNumber: () => w.pub.getBlockNumber(),
      getLogs: async (q: any) => [{ address: WITNESS.address, blockNumber: q.fromBlock, args: {} }, ...more(await w.pub.getLogs({ address: q.address[0], event: q.events[0], fromBlock: q.fromBlock, toBlock: q.toBlock } as any))],
    });
    const refused = async (more?: (logs: any[]) => any[]) => {
      const s = await setup();
      s.l1.getLogs = async () => { throw refusal; };
      return { ...s, lend: () => { s.host.spares = [spareOf(s.w, more)]; } };
    };

    it('before, nobody could deposit; with a spare one the deposit is made, and it is found on another device', async () => {
      const s = await refused();
      await expect(s.deposit()).rejects.toMatchObject({ reason: 'search' });
      expect(await s.w.usdcOf(s.w.person.address)).toBe(1000n * USDC);
      s.lend();
      await s.deposit();
      expect(await s.w.usdcOf(s.w.person.address)).toBe(990n * USDC);
      expect((await s.make(memory()).deposits()).map((d) => d.phase)).toEqual(['crossing']);
      // Not even from another device, that knows nothing of the first one.
      await expect(s.deposit(s.make(memory()))).rejects.toMatchObject({ reason: 'open' });
    });

    it('a spare one that makes deposits up is not believed', async () => {
      const s = await refused((logs) => logs.flatMap((l) => [l, { ...l, args: { ...l.args, amount: 99_000_000n } }, { ...l, args: { ...l.args, key: `0x${'12'.repeat(32)}` } }]));
      s.lend();
      await s.deposit();
      expect((await s.make(memory()).deposits()).map((d) => d.net)).toEqual(['9950000']);
    });
  });

  it('a list that is asked for again meanwhile does not begin the search again', async () => {
    const s = await setup();
    await s.deposit();
    const real = s.l1.getLogs;
    let whole = 0;
    let open = () => {};
    const gate = new Promise<void>((r) => { open = r; });
    s.l1.getLogs = async (a: any) => { if (a.fromBlock === START) whole++; await gate; return real(a); };
    s.l1.getBlockNumber = async () => START + 5_000n; // far enough for the last blocks not to be all of them
    const w = s.make(memory());
    const asked = [w.deposits(), w.deposits(), w.deposits()];
    open();
    for (const list of await Promise.all(asked)) expect(list.map((d) => d.phase)).toEqual(['crossing']);
    expect(whole).toBe(1);
  });

  it('Aztec never says whether it arrived: the list is there all the same, with the deposit on its way', async () => {
    const s = await setup();
    await s.deposit();
    vi.mocked(messageArrived).mockImplementation(() => new Promise(() => {}));
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: any, ms?: number, ...a: any[]) => real(f, ms === ARRIVED_MS ? 20 : ms, ...a)) as any);
    const w = s.make();
    expect((await w.known()).map((d) => d.phase)).toEqual(['crossing']);
    expect((await w.deposits()).map((d) => d.phase)).toEqual(['crossing']);
  });
});
