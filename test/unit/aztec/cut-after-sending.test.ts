// @vitest-environment jsdom
/**
 * The network goes away after a payment has left (26 Dec 2026). The wallet with the library's own node client and its own wait, against a
 * node on this machine that stops answering, answers late or says no. Before, a cut said "failed ... then try again" of a payment that
 * went through, and the second one went through too.
 */
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The library describes an error with Node's own tool when it is there, stack included ("listOnTimeout"): in a browser it is not.
vi.hoisted(() => { (process as unknown as { getBuiltinModule?: unknown }).getBuiltinModule = undefined; });

import { loadLocalActivity, upsertActivity } from '@/lib/aztec/wallet/history';
import { NEVER_ARRIVED_MESSAGE, NEVER_LEFT_MESSAGE, PACE, follow, waitThroughCuts } from '@/lib/aztec/wallet/after-sending';
import { makeNodeFetch } from '@/lib/aztec/wallet/node-fetch';
import { trackNoteReceipts, type Activity, type BalanceBaseline } from '@/lib/aztec/wallet/history';
import { UNCONFIRMED_MESSAGE } from '@/lib/aztec/wallet/unconfirmed';

const HASH = '0x' + '00' + 'ab'.repeat(31), ME = '0x' + '3'.repeat(64);
const ok = (status: string, more = {}) => ({ result: { txHash: HASH, status, ...more } });
const pending = ok('pending'), dropped = ok('dropped');
const block = { transactionFee: '1', blockHash: '0x' + '01'.repeat(32), blockNumber: 7, slotNumber: 7, txIndexInBlock: 0, epochNumber: 1 };
const mined = ok('checkpointed', { executionResult: 'success', ...block }), reverted = ok('checkpointed', { executionResult: 'reverted', ...block });
const refusal = { error: { code: -32702, message: 'Invalid tx: Insufficient fee payer balance' } }, provider = { error: { code: -32603, message: 'Unable to perform request' } };
const twice = { error: { code: -32702, message: 'Invalid tx: Existing nullifier' } };

type Answer = 'cut' | 'lost' | object;
let server: http.Server, url = '', asked: string[] = [], says = 'Failed to fetch';
/** What the node does with the nth question of each kind. "lost": it heard it, and the answer does not arrive. */
let script: (method: 'sendTx' | 'getTxReceipt', nth: number) => Answer = () => 'cut';
const real = globalThis.fetch, pace = { ...PACE };
const count = (m: string) => asked.filter((x) => x === m).length;

beforeEach(async () => {
  localStorage.clear(); asked = []; says = 'Failed to fetch'; Object.assign(PACE, { pauseMs: 10, resendMs: 400, droppedS: 0.3, askS: 0.05, resendAnswered: 3 });
  vi.stubGlobal('fetch', (...a: Parameters<typeof fetch>) => real(...a).catch(() => { throw new TypeError(says); }));
  server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      const [call] = [JSON.parse(raw)].flat() as { id: number; method: string }[]; const m = call.method.replace(/^.*_/, '') as 'sendTx'; asked.push(m);
      const a = script(m, count(m)); if (a === 'cut' || a === 'lost') { res.destroy(); return; }
      const { http: code = 200, page, ...body } = a as { http?: number; page?: string }; res.statusCode = code; if (page !== undefined) { res.end(page); return; }
      res.setHeader('content-type', 'application/json');
      const one = { jsonrpc: '2.0', id: call.id, ...body }; res.end(JSON.stringify(raw.startsWith('[') ? [one] : one));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterEach(() => { server.closeAllConnections(); server.close(); vi.unstubAllGlobals(); Object.assign(PACE, pace); });

async function wallet() {
  const { getPrivateWallet } = await import('@/lib/aztec/wallet/client');
  const { createAztecNodeClient, waitForTx } = await import('@aztec-labs/aztec.js/node');
  const { TxHash } = await import('@aztec-labs/aztec.js/tx');
  const { makeFetch } = await import('@aztec-labs/foundation/json-rpc/client');
  const w = getPrivateWallet() as unknown as Record<string, any>;
  w.me = { toString: () => ME }; w.sdk = { waitForTx, TxHash }; w.inflight = 0;
  const patient = makeFetch([0.01], false) as never;
  w.node = createAztecNodeClient(url, { maxBatchSize: 1, fetch: makeNodeFetch({ relay: null, fast: patient, patient, once: makeFetch([], false) as never }) } as never);
  w.loadActivity = async () => loadLocalActivity(ME); w.healConsumedClaim = () => false;
  const hash = TxHash.fromString(HASH), tx = { getTxHash: () => hash };
  w.followed = follow(w.node as object, waitForTx as never, (h) => w.leaving?.(h)); const node = w.followed.node as { sendTx(t: unknown): Promise<unknown> };
  /** As the library does it: it hands the transaction to the node, and gives back its hash. */
  const send = () => w.sendAndWait(async () => { await node.sendTx(tx); return { txHash: hash }; }, 'send-1', 'send').catch((e: Error) => e);
  return { w, node, tx, hash, send, waitForTx };
}
const entry = () => loadLocalActivity(ME)[0];

describe('a payment that left, and then no network', () => {
  it.each(['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'network error'])('goes on waiting through the cut, in the words of each browser: %s', async (words) => {
    says = words; const { send } = await wallet();
    script = (m, n) => (m === 'sendTx' ? { result: null } : n < 2 ? pending : n < 9 ? 'cut' : mined);
    expect((await send()).blockNumber).toBe(7); expect(entry()).toMatchObject({ status: 'settled', txHash: HASH }); expect(entry().error).toBeUndefined();
  });
  it('and through a node that answers with an error of its own', async () => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? { result: null } : n < 4 ? provider : mined);
    await send(); expect(entry().status).toBe('settled');
  });
  it('if the network does not come back in time it is "not confirmed", with its hash, and never "failed"', async () => {
    const { w, send } = await wallet(); const clock = vi.spyOn(Date, 'now'); const start = performance.timeOrigin + performance.now(); clock.mockImplementation(() => start + (count('getTxReceipt') > 6 ? 601_000 : 0));
    script = (m) => (m === 'sendTx' ? { result: null } : 'cut');
    try { const e = await send(); expect(e.message).toBe(UNCONFIRMED_MESSAGE); expect(e.txHash).toBe(HASH); } finally { clock.mockRestore(); }
    expect(entry()).toMatchObject({ status: 'pending', txHash: HASH });
  });
  it('a phone that slept past the end of the wait is asked once more', async () => {
    const { send } = await wallet(); const clock = vi.spyOn(Date, 'now'); const start = performance.timeOrigin + performance.now(); clock.mockImplementation(() => start + (count('getTxReceipt') > 1 ? 3_600_000 : 0));
    script = (m, n) => (m === 'sendTx' ? { result: null } : n < 3 ? 'cut' : mined); try { await send(); } finally { clock.mockRestore(); }
    expect(entry().status).toBe('settled');
  });
});

describe('a payment whose answer was lost', () => {
  it('is handed over again, the same one, one request each time, and its end is the one the network gives', async () => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? (n < 6 ? 'lost' : { result: null }) : mined);
    await send(); expect(count('sendTx')).toBe(6); expect(entry().status).toBe('settled');
  });
  it.each([['already spent', twice], ['no fee', refusal], ['a provider', provider], ['a broken answer', { http: 500, page: 'x' }]])('the second copy gets a no (%s) because the first got in, and the receipt cannot be read at first: it is not a failure', async (_n, no) => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? (n < 2 ? 'lost' : no) : n < 4 ? 'cut' : n < 6 ? provider : n < 7 ? dropped : n < 8 ? pending : mined);
    await send(); expect(entry()).toMatchObject({ status: 'settled', blockNumber: 7 });
  });
  it('the first and only copy "was already spent": it may be the same one, sent twice by who is in between', async () => {
    const { send } = await wallet(); script = (m) => (m === 'sendTx' ? twice : mined); await send(); expect(count('sendTx')).toBe(1); expect(entry().status).toBe('settled');
  });
  it('and if the network does not have it, the reason is the one that was given', async () => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? (n < 2 ? 'lost' : refusal) : dropped); expect(await send()).toBeNull(); expect(entry()).toMatchObject({ status: 'failed', txHash: HASH }); expect(entry().error).toMatch(/^Not enough Fee Juice/);
  });
  it('its hash is written down before it leaves, and the screen has it: whoever closes the page then does not lose it', async () => {
    const { w, send } = await wallet(); w.snapshot.activity = [{ id: 'send-1', kind: 'send', status: 'proving', createdAt: 1 }]; let seen: unknown, shown: unknown;
    script = (m) => { if (m === 'sendTx') { seen ??= entry(); shown ??= w.snapshot.activity[0]; } return m === 'sendTx' ? { result: null } : mined; };
    await send(); expect(seen).toMatchObject({ status: 'pending', txHash: HASH }); expect(shown).toMatchObject({ status: 'pending', txHash: HASH });
  });
  it('and if it cannot be written down, it is still sent', async () => {
    const { w, tx, waitForTx } = await wallet(); script = () => ({ result: null }); const node = follow(w.node as object, waitForTx as never, () => { throw new Error('QuotaExceededError'); }).node as { sendTx(t: unknown): Promise<unknown> }; await node.sendTx(tx); expect(asked).toEqual(['sendTx']);
  });
  it('it never arrived: the network does not have it, and the person is told that', async () => {
    const { send } = await wallet(); script = (m) => (m === 'sendTx' ? 'cut' : dropped);
    expect(await send()).toBeNull(); expect(entry()).toMatchObject({ status: 'failed', txHash: HASH, error: NEVER_ARRIVED_MESSAGE });
  });
  it.each([['a page of the hotel', { http: 403, page: '<html>' }], ['the same, as if all were well', { http: 200, page: '<html>' }], ['a provider', provider]])('somebody else answers (%s): it is tried three times, and not for two minutes', async (_n, a) => {
    PACE.resendMs = 60_000; const { send } = await wallet(); script = (m) => (m === 'sendTx' ? a : dropped); await send(); expect(count('sendTx')).toBe(3); expect(entry()).toMatchObject({ status: 'failed', error: NEVER_ARRIVED_MESSAGE });
  });
  describe('with no network at all, by the browser and by the request', () => {
    const none = () => { vi.stubGlobal('fetch', async () => { throw new TypeError(says); }); return vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); };
    it('it says that nothing left, and that is true', async () => {
      const { send } = await wallet(); const line = none(); try { await send(); } finally { line.mockRestore(); } expect(asked).toEqual([]); expect(entry()).toMatchObject({ status: 'failed', error: NEVER_LEFT_MESSAGE });
    });
    it('and it leaves when the network is back', async () => {
      const { send } = await wallet(); script = (m) => (m === 'sendTx' ? { result: null } : mined); const line = none(); setTimeout(() => { line.mockRestore(); vi.stubGlobal('fetch', real); }, 100); await send(); expect(count('sendTx')).toBe(1); expect(entry().status).toBe('settled');
    });
    it('a browser that says so and is wrong stops nothing, and one of the two is not enough to say that nothing left', async () => {
      const { send } = await wallet(); const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      try {
        script = (m) => (m === 'sendTx' ? { result: null } : mined); await send(); expect(entry().status).toBe('settled'); localStorage.clear(); asked = [];
        script = (m) => (m === 'sendTx' ? { http: 502, page: 'x' } : dropped); await send(); expect(entry().error).toBe(NEVER_ARRIVED_MESSAGE);
        line.mockReturnValue(true); localStorage.clear(); script = (m) => (m === 'sendTx' ? 'cut' : dropped); await send(); expect(entry().error).toBe(NEVER_ARRIVED_MESSAGE);
      } finally { line.mockRestore(); }
    });
  });
  it('the second copy was accepted, and the network dropped it later: the first answer has nothing to do with it', async () => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? (n < 2 ? 'lost' : { result: null }) : dropped); await send(); expect(entry().error).toMatch(/^The Aztec network dropped the transaction/);
  });
  it('one request can be two copies on the way (a provider, our relay): a clear no to the first is checked too', async () => {
    const { send } = await wallet(); script = (m, n) => (m === 'sendTx' ? { error: { code: -32702, message: 'Invalid tx: Block header not found' } } : n < 3 ? dropped : n < 5 ? pending : mined);
    await send(); expect(count('sendTx')).toBe(1); expect(entry().status).toBe('settled');
  });
});

describe('a real no is still a no', () => {
  it.each([['in the answer', refusal], ['with a status of its own', { http: 400, ...refusal }]])('the node refuses it %s', async (_n, no) => {
    const { send } = await wallet(); script = (m) => (m === 'sendTx' ? no : dropped);
    expect(await send()).toBeNull(); expect(count('sendTx')).toBe(1); expect(entry().status).toBe('failed'); expect(entry().error).toMatch(/^Not enough Fee Juice/);
  });
  it('the node could not even read it', async () => {
    const { send } = await wallet(); script = (m) => (m === 'sendTx' ? { error: { code: -32701, message: 'Expected string (data)' } } : dropped); expect(await send()).toBeNull(); expect(count('sendTx')).toBe(1); expect(entry().status).toBe('failed');
  });
  it('the network reverted it, also when its answer had been lost', async () => {
    const { send } = await wallet(); script = (m) => (m === 'sendTx' ? { result: null } : reverted); expect(await send()).toBeNull(); expect(entry().status).toBe('failed'); expect(count('getTxReceipt')).toBe(1);
    localStorage.clear(); asked = []; script = (m, n) => (m === 'sendTx' ? (n < 2 ? 'lost' : twice) : reverted); expect(await send()).toBeNull(); expect(entry().error).toMatch(/rejected the transaction/);
  });
  it('it never left: the proof could not be made, or it could not be written as a request', async () => {
    const { w, node } = await wallet(); expect(await w.sendAndWait(async () => { throw new Error('proving failed'); }, 'send-1', 'send')).toBeNull(); expect(entry()).toMatchObject({ status: 'failed' }); expect(entry().txHash).toBeUndefined(); expect(asked).toEqual([]);
    await expect(node.sendTx({ getTxHash: () => HASH, toJSON: () => { throw new Error('cannot be written'); } })).rejects.toThrow('cannot be written'); expect(asked).toEqual([]);
  });
});

describe('what an earlier version called failed', () => {
  const past = (over: object) => upsertActivity(ME, { id: 'old', kind: 'send', status: 'failed', error: 'Could not reach the node, then try again.', txHash: HASH, createdAt: Date.now() - 3600_000, ...over } as never);
  it('is looked up, and shown as sent if it was', async () => {
    const { w } = await wallet(); past({}); script = () => mined; await w.reconcilePending(); expect(entry()).toMatchObject({ status: 'settled', blockNumber: 7 }); expect(entry().error).toBeUndefined();
  });
  it('is waiting again if the network has it waiting', async () => {
    const { w } = await wallet(); past({}); script = () => pending; await w.reconcilePending(); expect(entry()).toMatchObject({ status: 'pending', late: true }); expect(entry().error).toBeUndefined(); script = () => mined; await w.reconcilePending(); expect(entry()).toMatchObject({ status: 'settled', late: true });
  });
  it('stays as it was if the network does not have it, and is not asked again', async () => {
    const { w } = await wallet(); w.sureItFailed.clear(); past({}); script = () => dropped; await w.reconcilePending(); await w.reconcilePending(); expect(entry()).toMatchObject({ status: 'failed', error: 'Could not reach the node, then try again.' }); expect(asked.length).toBe(1);
    w.sureItFailed.clear(); past({ createdAt: 1, id: 'older' }); asked = []; localStorage.clear(); upsertActivity(ME, { id: 'x', kind: 'send', status: 'failed', txHash: HASH, createdAt: Date.now() - 31 * 24 * 3600_000 } as never); await w.reconcilePending(); expect(asked).toEqual([]);
  });
});

describe('what an old payment does to the balance when it is found', () => {
  const token = 'CUSDC' as never; const found = { id: 'old', kind: 'send', token, amount: '100', status: 'settled', late: true, createdAt: 1 } as Activity;
  const read = (before: string, now: bigint, activity: Activity[], floors?: Record<string, { units: string; at: number }>) => trackNoteReceipts({ base: { balances: { CUSDC: before }, accounted: [], ...(floors ? { floors } : {}) }, balances: [{ key: token, privateUnits: now }], activity, emitsEvents: () => false, now: 9e12 });
  it('is not taken for money received, whether its fall had been read or not', () => {
    expect(read('900', 900n, [found]).receipts).toEqual([]); expect(read('1000', 900n, [found]).receipts).toEqual([]); expect(read('900', 900n, [found], { CUSDC: { units: '1000', at: 9e12 - 1 } }).receipts).toEqual([]);
    expect(read('1000', 900n, [found]).baseline.floors).toBeUndefined(); expect(read('900', 950n, [found], { CUSDC: { units: '1000', at: 9e12 - 1 } }).receipts).toEqual([]); expect(read('900', 900n, [found]).baseline.accounted).toEqual(['old']);
  });
  it('nor when the wallet opens while it is still reading its notes', () => {
    const step = (base: BalanceBaseline, now: bigint, activity: Activity[], at: number) => trackNoteReceipts({ base, balances: [{ key: token, privateUnits: now }], activity, emitsEvents: () => false, now: at }); const start = { balances: { CUSDC: '900' }, accounted: [] };
    for (const gap of [0n, 500n]) {
      const one = step(start, gap, [found], 9e12); expect(one.receipts).toEqual([]); expect(step(one.baseline, 900n, [found], 9e12 + 1).receipts, `gap ${gap}`).toEqual([]);
      const before = step(start, gap, [], 9e12), then = step(before.baseline, gap, [found], 9e12 + 1); expect(step(then.baseline, 900n, [found], 9e12 + 2).receipts, `gap seen before ${gap}`).toEqual([]);
    }
  });
  it('and real income is still seen, and an unexplained fall too', () => {
    expect(read('900', 950n, [found]).receipts.map((r) => r.amount)).toEqual(['50']); expect(read('1000', 700n, [found]).baseline.floors?.CUSDC.units).toBe('1000');
    expect(read('1000', 950n, [{ ...found, late: undefined }]).receipts.map((r) => r.amount)).toEqual(['50']);
  });
  it('and it is marked when it is found', async () => {
    const { w } = await wallet(); upsertActivity(ME, { id: 'old', kind: 'send', status: 'failed', txHash: HASH, createdAt: Date.now() - 1000 } as never); script = () => mined; await w.reconcilePending(); expect(entry().late).toBe(true);
    localStorage.clear(); upsertActivity(ME, { id: 'p', kind: 'send', status: 'pending', txHash: HASH, createdAt: Date.now() } as never); await w.reconcilePending(); expect(entry().status).toBe('settled'); expect(entry().late).toBeUndefined();
  });
});

describe('agreements and new contracts, where the library waits by itself', () => {
  it('their wait goes through a cut, and gives back what the library gives', async () => {
    const { w, node, tx, hash } = await wallet();
    const lib = { sendTx: vi.fn(async (_p: unknown, _o: { wait?: unknown }): Promise<Record<string, unknown>> => { await node.sendTx(tx); return { txHash: hash, offchainEffects: ['x'] }; }) }; const inner = lib.sendTx;
    const x = waitThroughCuts(lib, 'NO_WAIT', w.followed.wait);
    script = (m, n) => (m === 'sendTx' ? { result: null } : n < 6 ? 'cut' : ok('proposed', { executionResult: 'success', ...block }));
    const r = await x.sendTx({}, { from: 1, wait: { timeout: 900 } }); expect((r.receipt as { blockNumber: number }).blockNumber).toBe(7); expect(r.offchainEffects).toEqual(['x']); expect(inner.mock.calls[0][1]).toEqual({ from: 1, wait: 'NO_WAIT' });
    expect(await x.sendTx({}, { wait: 'NO_WAIT' })).toEqual({ txHash: hash, offchainEffects: ['x'] });
  });
});

describe('an agreement whose invitation is already in the chat', () => {
  it('says that no money moved only when that is known', async () => {
    const { fundingFailed } = await import('@/lib/aztec/chat-agreements'); const { FundingAfterPostError } = await import('@/lib/aztec/agreement-order');
    const post = vi.fn(async () => {}); const late = new FundingAfterPostError(new Error(`Timeout waiting for ${HASH}`)), no = new FundingAfterPostError(new Error('Balance too low'));
    expect((await fundingFailed(late, true, post) as Error).message).toBe(UNCONFIRMED_MESSAGE); expect(post).not.toHaveBeenCalled();
    expect(await fundingFailed(no, false, post)).toBe(no); expect(post).not.toHaveBeenCalled(); expect(await fundingFailed(no, true, post)).toBe(no); expect(post).toHaveBeenCalledTimes(1);
    expect(readFileSync('lib/aztec/chat-agreements.ts', 'utf8')).toContain('throw await fundingFailed(err, invitePosted, r.post);');
  });
});

describe('every way out of the wallet goes through here', () => {
  const src = (f: string) => readFileSync(f, 'utf8');
  it('the wallet of the library is made with the followed node, and nobody waits with the bare function', () => {
    const c = src('lib/aztec/wallet/client.ts');
    expect(c).toContain('follow(this.node, sdk.waitForTx, (hash) => this.leaving?.(hash))'); expect(c).toContain('sdk.EmbeddedWallet.create(followed.node, {'); expect(c).toContain('this.wallet = waitThroughCuts(embedded, sdk.NO_WAIT, followed.wait);');
    expect(c.match(/this\.wallet = /g)!.length).toBe(c.match(/this\.wallet = (waitThroughCuts\(|null)/g)!.length); expect(c).not.toMatch(/\.waitForTx\(/);
    expect(c.match(/this\.leaving = \(hash\) => \{\s+upsertActivity\(/g)!.length).toBe(2); expect(c.match(/finally \{\n\s+this\.leaving = null;/g)!.length).toBe(2);
  });
  it('"dropped" is believed after half a minute, and the library is told so', async () => {
    expect(pace).toEqual({ resendMs: 120_000, resendAnswered: 3, pauseMs: 3_000, askS: 2, droppedS: 30 });
    const w = vi.fn(async () => 'in'); expect(await follow({}, w, () => {}).wait(HASH, { timeout: 600 })).toBe('in'); expect((w.mock.calls as unknown[][])[0][2]).toEqual({ interval: PACE.askS, ignoreDroppedReceiptsFor: PACE.droppedS, timeout: 600 });
  });
  it('a payment that the last read found is not told as failed, nor one that is still on its way', () => {
    const c = src('lib/aztec/wallet/client.ts').split('await this.refreshQuietly();\n    if (!receipt) {')[1].slice(0, 700);
    expect(c).toMatch(/if \(now\?\.status === 'settled'\) return \{ txHash: now\.txHash, blockNumber: now\.blockNumber \};\s+if \(now\?\.status === 'pending' && now\.txHash\) throw new UnconfirmedSendError\(now\.txHash\);/);
    const i = src('components/zk/ZkInvoiceModal.tsx'); expect(i.match(/isPaying \|\| maybePaid/g)!.length).toBe(2); expect(i).toMatch(/if \(isUnconfirmedError\(err\)\) \{ setMaybePaid\(true\); setPayError\(__t\(UNCONFIRMED_MESSAGE\)\); \}\s+else if/);
  });
});
