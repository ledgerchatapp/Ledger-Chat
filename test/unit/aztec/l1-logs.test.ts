/**
 * Ethereum's logs when the server of the app refuses them (lib/aztec/l1-logs.ts). The refusals and the empty answers here are the ones
 * that real servers gave on 30 December 2026 (docs/audit/VERIFICATION_2026-12-30_BUSCAR_DEPOSITOS.md). Nothing here touches a network.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPublicClient, custom, encodeAbiParameters, encodeEventTopics, type AbiEvent } from 'viem';
import { mainnet } from 'viem/chains';
import { PORTAL_ABI } from '@/lib/aztec/add-money/deposit';
import { portalLogs } from '@/lib/aztec/fee-juice';
import { GIVE_UP_MS, SILENT_MS, SPARE_BLOCKS, SPARE_SERVERS, WITNESS, askSpare, firstAnswer, withSpares, type LogQuery } from '@/lib/aztec/l1-logs';

afterEach(() => { vi.useRealTimers(); });

const PORTAL = '0x6C34d66633ffc36be2dfddc7b0c652fbb305e74c';
const EVENT = PORTAL_ABI.find((x) => x.type === 'event')!;
const [ME, OTHER] = [`0x${'0a'.repeat(32)}`, `0x${'0b'.repeat(32)}`];
const LATEST = 26_743_724n;
const REFUSED = Object.assign(new Error('ranges over 100 blocks are not supported on free plan'), { name: 'RpcRequestError', code: 35 });
const refuse = async () => { throw REFUSED; };

const deposit = (blockNumber: bigint, to = ME, address: string = PORTAL) => ({ address: address.toLowerCase(), blockNumber, args: { to, amount: 1n } });
/** A server of Ethereum with these deposits, and the witness in every thousandth block. */
function server(deposits: any[], o: { latest?: bigint; witness?: boolean } = {}) {
  const s = {
    asked: [] as any[], latest: o.latest ?? LATEST,
    getBlockNumber: vi.fn(async () => s.latest),
    getLogs: vi.fn(async (q: any): Promise<any[]> => {
      s.asked.push(q);
      const to = q.toBlock ?? s.latest;
      const at = [q.address].flat().map((a: string) => a.toLowerCase());
      const all = [...deposits];
      if (o.witness !== false) for (let b = q.fromBlock - (q.fromBlock % 1000n) + 1000n; b <= to; b += 1000n) all.push(deposit(b, OTHER, WITNESS.address));
      const mine = (l: any) => !q.args || Object.entries(q.args).every(([k, v]) => [v].flat().includes(l.args[k]));
      return all.filter((l) => at.includes(l.address) && l.blockNumber >= q.fromBlock && l.blockNumber <= to && mine(l));
    }),
  };
  return s;
}
const refusing = (error: () => Promise<never> = refuse) => { const s = server([]); s.getLogs.mockImplementation(async (q: any) => { s.asked.push(q); return error(); }); return s; };
const query = (fromBlock: bigint, toBlock?: bigint, args: LogQuery['args'] = { to: ME }): LogQuery => ({ address: PORTAL, event: EVENT, args, fromBlock, ...(toBlock === undefined ? {} : { toBlock }) });
const quick = { pausesMs: [1, 1] };
const blocks = (logs: any[]) => logs.map((l) => l.blockNumber);
const FROM = 26_632_000n; // the window that was refused in run 52768533770
const TO = FROM + SPARE_BLOCKS - 1n;

describe('a question that the server of the app refuses', () => {
  it('is answered by a spare one, with every deposit of this person from the first block to the last', async () => {
    const mine = [FROM, FROM + 4_000n, TO];
    const spare = server([...mine.map((b) => deposit(b)), deposit(FROM - 1n), deposit(TO + 1n), deposit(FROM + 7n, OTHER)]);
    expect(blocks(await withSpares(refusing(), [spare], quick).getLogs(query(FROM, TO)))).toEqual(mine);
  });

  it('is not sent to anybody else when the server of the app answers, also when it says that there are none', async () => {
    const [app, spare] = [server([deposit(FROM)]), server([])];
    const l1 = withSpares(app, [spare], quick);
    expect(blocks(await l1.getLogs(query(FROM, TO)))).toEqual([FROM]);
    expect(await l1.getLogs(query(FROM + 1n, TO))).toEqual([]);
    expect(spare.getLogs).not.toHaveBeenCalled();
    expect(spare.getBlockNumber).not.toHaveBeenCalled();
  });

  it('the spare one is not told whose deposits are looked for', async () => {
    const spare = server([deposit(FROM)]);
    await withSpares(refusing(), [spare], quick).getLogs(query(FROM, TO));
    expect(spare.asked).toEqual([{ address: [PORTAL, WITNESS.address], events: [EVENT, WITNESS.event], fromBlock: FROM, toBlock: TO }]);
    expect(JSON.stringify(spare.asked, (_, v) => (typeof v === 'bigint' ? String(v) : v)).toLowerCase()).not.toContain('0a0a');
  });

  it('a filter with several values, or with one that says nothing, lets through the same as the server would', async () => {
    const third = `0x${'0c'.repeat(32)}`;
    const spare = server([deposit(FROM), deposit(FROM + 1n, OTHER), deposit(FROM + 2n, third), deposit(FROM + 3n, ME, '0x' + '11'.repeat(20))]);
    const l1 = withSpares(refusing(), [spare], quick);
    expect(blocks(await l1.getLogs(query(FROM, TO, { to: [ME, third.toUpperCase().replace('0X', '0x')] })))).toEqual([FROM, FROM + 2n]);
    expect(blocks(await l1.getLogs(query(FROM, TO, { to: undefined })))).toEqual([FROM, FROM + 1n, FROM + 2n]);
    expect(blocks(await l1.getLogs({ ...query(FROM, TO), args: undefined }))).toEqual([FROM, FROM + 1n, FROM + 2n]);
  });

  it('with no end, a deposit in a block that came after the question is there too', async () => {
    const spare = server([deposit(LATEST + 1n)], { latest: LATEST + 1n });
    expect(blocks(await withSpares(refusing(), [spare], quick).getLogs(query(LATEST - 300n)))).toEqual([LATEST + 1n]);
  });

  it('a short one is asked for with as many blocks as a long one, and gives only its own', async () => {
    const spare = server([deposit(LATEST - 5_000n), deposit(LATEST - 10n)]);
    expect(blocks(await withSpares(refusing(), [spare], quick).getLogs(query(LATEST - 300n, LATEST)))).toEqual([LATEST - 10n]);
    expect(spare.asked[0].fromBlock).toBe(LATEST - SPARE_BLOCKS + 1n);
  });

  it('one that is longer than anybody gives goes once to the server of the app, and to nobody else', async () => {
    const [app, spare] = [refusing(), server([])];
    await expect(withSpares(app, [spare], quick).getLogs(query(FROM, FROM + SPARE_BLOCKS))).rejects.toBe(REFUSED);
    expect(app.asked.length).toBe(1);
    expect(spare.getLogs).not.toHaveBeenCalled();
  });
});

describe('«there are none» is not taken from a spare server that does not know', () => {
  it.each([
    ['one that forgot its old logs and answers with an empty list', () => server([], { witness: false })],
    ['one that is behind', () => server([], { latest: TO - 1n })],
    ['one that answers with nothing (rpc.sentio.xyz)', () => { const s = server([]); s.getLogs.mockResolvedValue(null as any); return s; }],
    ['one that says so (rpc.flashbots.net: pruned history unavailable)', () => refusing(async () => { throw new Error('pruned history unavailable'); })],
  ])('%s: the next one is asked', async (_, bad) => {
    const good = server([deposit(FROM)]);
    expect(blocks(await withSpares(refusing(), [bad(), good], quick).getLogs(query(FROM, TO)))).toEqual([FROM]);
    // With nobody else, it is an error and never an empty list.
    await expect(withSpares(refusing(), [bad()], quick).getLogs(query(FROM, TO))).rejects.toBe(REFUSED);
  });

  it('nor from the server of the app when it answers with nothing at all', async () => {
    const app = server([]);
    app.getLogs.mockResolvedValue(undefined as any);
    expect(blocks(await withSpares(app, [server([deposit(FROM)])], quick).getLogs(query(FROM, TO)))).toEqual([FROM]);
    await expect(withSpares(app, [refusing()], quick).getLogs(query(FROM, TO))).rejects.toThrow('not a list of logs');
  });
});

describe('when nobody answers', () => {
  it('all of them are asked again twice, and one that is back answers', async () => {
    const [app, spare] = [refusing(), refusing()];
    let rounds = 0;
    app.getLogs.mockImplementation(async () => { if (++rounds < 3) throw REFUSED; return [deposit(FROM)]; });
    expect(blocks(await withSpares(app, [spare], quick).getLogs(query(FROM, TO)))).toEqual([FROM]);
    expect([rounds, spare.asked.length]).toEqual([3, 2]);
  });

  it('it ends, with the error of the server of the app: it says whether the connection was lost', async () => {
    const [app, spare] = [refusing(), refusing(async () => { throw new Error('another one'); })];
    await expect(withSpares(app, [spare, spare], quick).getLogs(query(FROM, TO))).rejects.toBe(REFUSED);
    expect([app.asked.length, spare.asked.length]).toEqual([3, 6]);
  });

  it('after a long time there is no other round', async () => {
    let now = 0;
    const app = refusing(async () => { now += GIVE_UP_MS + 1; throw REFUSED; });
    await expect(withSpares(app, [refusing()], { ...quick, now: () => now }).getLogs(query(FROM, TO))).rejects.toBe(REFUSED);
    expect(app.asked.length).toBe(1);
  });
});

describe('a server that is silent', () => {
  it('is not waited for: a spare one is asked, and the first answer counts, whoever gives it', async () => {
    vi.useFakeTimers();
    let answer = (_: string) => {};
    const spare = vi.fn(() => new Promise<string>(() => {}));
    const got = firstAnswer([() => new Promise<string>((r) => { answer = r; }), spare], SILENT_MS);
    await vi.advanceTimersByTimeAsync(SILENT_MS - 1);
    expect(spare).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(spare).toHaveBeenCalledTimes(1);
    answer('late, and good');
    expect(await got).toBe('late, and good');
  });

  it('every one of them is asked once and no more, however they fail', async () => {
    vi.useFakeTimers();
    const after = (ms: number, e: string) => vi.fn(() => new Promise<never>((_, no) => { setTimeout(() => no(new Error(e)), ms); }));
    const asks = [after(SILENT_MS * 3, 'first'), after(10, 'second'), after(SILENT_MS + 10, 'third')];
    const got = firstAnswer(asks, SILENT_MS).catch((e) => e.message);
    await vi.advanceTimersByTimeAsync(SILENT_MS * 4);
    expect(await got).toBe('first');
    expect(asks.map((a) => a.mock.calls.length)).toEqual([1, 1, 1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('nobody else is asked once there is an answer', async () => {
    vi.useFakeTimers();
    const other = vi.fn(async () => 'other');
    expect(await firstAnswer([async () => 'yes', other], SILENT_MS)).toBe('yes');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(SILENT_MS * 2);
    expect(other).not.toHaveBeenCalled();
    // Nor when one that was silent fails after another has answered.
    const late = () => new Promise<string>((_, no) => { setTimeout(() => no(new Error('late')), SILENT_MS + 100); });
    const got = firstAnswer([late, async () => 'yes', other], SILENT_MS);
    await vi.advanceTimersByTimeAsync(SILENT_MS * 3);
    expect(await got).toBe('yes');
    expect(other).not.toHaveBeenCalled();
  });
});

describe('with the library that the app uses', () => {
  const log = (event: AbiEvent, address: string, blockNumber: bigint, args: Record<string, unknown>) => ({
    address, blockNumber: `0x${blockNumber.toString(16)}`, blockHash: OTHER, transactionHash: OTHER, transactionIndex: '0x0', logIndex: '0x0', removed: false,
    topics: encodeEventTopics({ abi: [event], eventName: event.name, args } as any), data: encodeAbiParameters(event.inputs.filter((i) => !i.indexed), event.inputs.filter((i) => !i.indexed).map((i) => args[i.name!]) as any),
  });
  it('the question has both events, and only the deposits come back, with their fields', async () => {
    const asked: any[] = [];
    const raw = [
      log(EVENT as AbiEvent, PORTAL.toLowerCase(), FROM, { to: ME, amount: 9_950_000n, fee: 50_000n, secretHash: OTHER, key: OTHER, index: 7n }),
      log(WITNESS.event as AbiEvent, WITNESS.address.toLowerCase(), FROM + 1n, { to: `0x${'0c'.repeat(20)}`, value: 1n }),
    ];
    const client = createPublicClient({ chain: mainnet, transport: custom({ request: async ({ method, params }: any) => { asked.push(params); return method === 'eth_blockNumber' ? `0x${LATEST.toString(16)}` : raw; } }) });
    const logs = await askSpare({ getLogs: (q) => client.getLogs(q), getBlockNumber: () => client.getBlockNumber({ cacheTime: 0 }) }, query(FROM, TO), TO);
    expect(logs.map((l) => l.args)).toEqual([{ to: ME, amount: 9_950_000n, fee: 50_000n, secretHash: OTHER, key: OTHER, index: 7n }]);
    expect(asked[1][0]).toMatchObject({ address: [PORTAL, WITNESS.address], fromBlock: `0x${FROM.toString(16)}`, toBlock: `0x${TO.toString(16)}` });
    expect(asked[1][0].topics[0].length).toBe(2);
  });

  it('the client of the app keeps all that it had, and without spares it is the same one', () => {
    const app = createPublicClient({ chain: mainnet, transport: custom({ request: async () => '0x1' }) });
    const [sure, plain] = [withSpares(app, SPARE_SERVERS), { getLogs: 0, getBlockNumber: 0 }];
    expect(sure.getLogs).not.toBe(app.getLogs);
    expect({ ...sure, ...plain }).toEqual({ ...app, ...plain });
    expect(withSpares(app, [])).toBe(app);
  });
});

describe('who uses it', () => {
  it('the searches for Fee Juice, Oxide and portal deposits go on when one window is refused', async () => {
    const app = server([deposit(LATEST - 20_000n), deposit(LATEST - 100n)]);
    const answer = app.getLogs.getMockImplementation()!;
    app.getLogs.mockImplementation(async (q: any) => { if ((q.toBlock ?? LATEST) - q.fromBlock > 10_000n || q.toBlock === LATEST - 2n * SPARE_BLOCKS) throw REFUSED; return answer(q); });
    const ask = { address: PORTAL, event: EVENT, args: { to: ME }, fromBlock: LATEST - 50_000n };
    await expect(portalLogs(app, ask)).rejects.toBe(REFUSED);
    expect(blocks(await portalLogs(withSpares(app, [server([deposit(LATEST - 20_000n)])], quick), ask)).sort()).toEqual([LATEST - 20_000n, LATEST - 100n]);
  });

  it('for Fee Juice the witness comes from the same contract, and is not taken for a deposit', async () => {
    const portal = WITNESS.address;
    const mine = { ...deposit(LATEST - 100n), address: portal, eventName: 'DepositToAztecPublic' };
    const paidOut = { address: portal, eventName: WITNESS.event.name, blockNumber: LATEST - 50n, args: { to: ME, value: 1n } };
    const spare = { getBlockNumber: async () => LATEST, getLogs: async () => [mine, paidOut] };
    const q = { address: portal, event: { type: 'event', name: 'DepositToAztecPublic' }, fromBlock: LATEST - 1_000n };
    expect(await askSpare(spare, { ...q, args: { to: ME } }, LATEST)).toEqual([mine]);
    expect(await askSpare(spare, q, LATEST)).toEqual([mine]);
  });

  it('the open wallet lends them to its three deposits, and the page that pays a contact has them too', () => {
    const wallet = readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(wallet.match(/spares: SPARE_SERVERS,/g)?.length).toBe(3);
    expect(readFileSync('components/zk/FeeSponsor.tsx', 'utf8')).toContain('feeSearch(withSpares(l1, SPARE_SERVERS),');
  });

  it('they are of three companies, and none is one that the server of the app may go to', () => {
    const hosts = SPARE_SERVERS.map((s) => new URL(s.url).hostname.split('.').slice(-2).join('.'));
    expect(new Set([...hosts, 'walletconnect.org', 'cloudflare-eth.com', 'drpc.org']).size).toBe(hosts.length + 3);
    expect(hosts.length).toBeGreaterThanOrEqual(3);
    expect(SPARE_SERVERS.every((s) => s.url.startsWith('https://') && !/key|token/i.test(s.url))).toBe(true);
  });
});
