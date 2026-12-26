/**
 * The private wallet reaches the Aztec node even when the direct route fails (Safari "Load failed",
 * a rate-limited public endpoint, an extension blocking the host), through a relay that is not an
 * open proxy. lib/aztec/wallet/node-fetch.ts, lib/aztec/node-relay.ts, app/api/aztec/node/route.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isTransientNodeError, makeNodeFetch, oneCopy, walletNodeClientOptions, type RpcFetch } from '@/lib/aztec/wallet/node-fetch';
import { relayResponseHeaders, relayUpstreams, validateRelayBody, RELAY_MAX_BATCH } from '@/lib/aztec/node-relay';

const DIRECT = 'https://aztec-mainnet.drpc.org';
const RELAY = 'https://ledgerchat.org/api/aztec/node';
const ok = (host: string) => ({ response: { result: host }, headers: new Headers() });

function routes(fail: Set<string>, err = new Error(`Error fetching from host ${DIRECT}: Load failed`)) {
  const calls: string[] = [];
  const f: RpcFetch = async (host) => {
    calls.push(host);
    if (fail.has(host)) throw err;
    return ok(host);
  };
  return { calls, f };
}

describe('node fetch: direct first, relay when the direct route fails', () => {
  it('uses the direct route when it works, and never touches the relay', async () => {
    const { calls, f } = routes(new Set());
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f });
    expect((await fetch(DIRECT, {})).response.result).toBe(DIRECT);
    expect(calls).toEqual([DIRECT]);
  });

  it('falls back to the relay on a network failure, then stays on it for a while', async () => {
    const fail = new Set([DIRECT]);
    const { calls, f } = routes(fail);
    let t = 0;
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f, now: () => t, stickyMs: 1000 });
    expect((await fetch(DIRECT, {})).response.result).toBe(RELAY);
    expect((await fetch(DIRECT, {})).response.result).toBe(RELAY);
    expect(calls).toEqual([DIRECT, RELAY, RELAY]);
    // After the sticky window the direct route is tried again.
    fail.clear();
    t = 2000;
    expect((await fetch(DIRECT, {})).response.result).toBe(DIRECT);
  });

  it('goes back to the direct route when the relay is down too', async () => {
    const fail = new Set([DIRECT]);
    const { f } = routes(fail);
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f, now: () => 0 });
    await fetch(DIRECT, {});
    fail.clear();
    fail.add(RELAY);
    expect((await fetch(DIRECT, {})).response.result).toBe(DIRECT);
  });

  it('a relay that refuses (signed out, turned off) never hides the direct failure', async () => {
    const calls: string[] = [];
    const direct = new Error(`Error fetching from host ${DIRECT}: Load failed`);
    const f: RpcFetch = async (host) => {
      calls.push(host);
      if (host === DIRECT) throw direct;
      throw new Error('Authentication required.');
    };
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f, now: () => 0 });
    await expect(fetch(DIRECT, {})).rejects.toThrow(/Load failed/);
    // Not stuck on the refusing relay: the next call tries the direct route first again.
    await expect(fetch(DIRECT, {})).rejects.toThrow(/Load failed/);
    expect(calls).toEqual([DIRECT, RELAY, DIRECT, RELAY]);
  });

  it('a node error that comes back through the relay is reported as it is', async () => {
    const f: RpcFetch = async (host) => {
      if (host === DIRECT) throw new TypeError('Load failed');
      throw new Error('Invalid params: tx not found');
    };
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f });
    await expect(fetch(DIRECT, {})).rejects.toThrow(/Invalid params/);
  });

  it('does not reroute an answer from the node itself (a JSON-RPC error)', async () => {
    const { calls, f } = routes(new Set([DIRECT]), new Error('Invalid params: tx not found'));
    const fetch = makeNodeFetch({ relay: RELAY, fast: f, patient: f });
    await expect(fetch(DIRECT, {})).rejects.toThrow(/Invalid params/);
    expect(calls).toEqual([DIRECT]);
  });

  it('without a relay it is the plain patient fetch', async () => {
    const patient = vi.fn(async (h: string) => ok(h));
    const fetch = makeNodeFetch({ relay: null, fast: vi.fn(), patient });
    await fetch(DIRECT, {});
    expect(patient).toHaveBeenCalledTimes(1);
  });

  it('a transaction that is being followed leaves once each time, by the route that worked last (after-sending.ts)', async () => {
    const tx = {}, body = [{ method: 'aztec_sendTx', params: [tx] }], fail = new Set([DIRECT]), { calls, f } = routes(fail), retried = vi.fn(async (h: string) => ok(h)); oneCopy.add(tx);
    const fetch = makeNodeFetch({ relay: RELAY, fast: retried, patient: retried, once: f, now: () => 0 });
    await expect(fetch(DIRECT, body)).rejects.toThrow('Load failed'); expect(calls).toEqual([DIRECT]); expect((await fetch(DIRECT, body)).response.result).toBe(RELAY); expect(calls).toEqual([DIRECT, RELAY]);
    fail.add(RELAY).delete(DIRECT); await expect(fetch(DIRECT, body)).rejects.toThrow(); expect((await fetch(DIRECT, body)).response.result).toBe(DIRECT); expect(calls).toEqual([DIRECT, RELAY, RELAY, DIRECT]); expect(retried).not.toHaveBeenCalled();
    await fetch(DIRECT, [{ method: 'aztec_sendTx', params: [{}] }]); await fetch(DIRECT, { method: 'aztec_getNodeInfo', params: [] }); expect(retried).toHaveBeenCalledTimes(2); expect(calls).toHaveLength(4);
  });
  it('what shares the batch with it keeps its retries, and each answer goes to its question', async () => {
    const tx = {}, a = { id: 1, method: 'aztec_getNodeInfo', params: [] }, b = { id: 2, method: 'aztec_sendTx', params: [tx] }, c = { id: 3, method: 'aztec_getBlock', params: [] }; oneCopy.add(tx); let fail = true;
    const say = (x: string) => vi.fn(async (_h: string, body: unknown) => ({ response: (body as { id: number }[]).map((q) => ({ id: q.id, result: x })).reverse(), headers: new Headers({ v: x }) })), patient = say('asked'), sent = say('sent');
    const fetch = makeNodeFetch({ relay: null, fast: patient, patient, once: async (h, body) => { if (fail) throw new Error('Load failed'); return sent(h, body); } });
    const lost = await fetch(DIRECT, [a, b, c]); expect(patient.mock.calls[0][1]).toEqual([a, c]); expect(lost.response.map((r: { id: number }) => r.id)).toEqual([1, 2, 3]); expect(lost.response[1].error).toMatchObject({ code: -32000, message: 'Load failed' }); expect(lost.response[1].error.data).toBeInstanceOf(Error); expect(lost.response[0].result).toBe('asked');
    fail = false; const r = await fetch(DIRECT, [a, b, c]); expect(sent.mock.calls[0][1]).toEqual([b]); expect(r.response.map((x: { result: string }) => x.result)).toEqual(['asked', 'sent', 'asked']); expect(r.headers.get('v')).toBe('asked');
    // The reads fail, or answer something that is not a list: the transaction, which was taken, does not pay for it.
    for (const bad of [async () => { throw new Error('Load failed'); }, async () => ({ response: { message: 'busy' }, headers: new Headers() })]) { const x = await makeNodeFetch({ relay: null, fast: bad as never, patient: bad as never, once: sent })(DIRECT, [a, b, c]); expect(x.response[1]).toEqual({ id: 2, result: 'sent' }); expect(x.response[0].error.data).toBeInstanceOf(Error); expect(x.response[2].id).toBe(3); }
  });
  it('the wallet has that fetch with and without a relay, and it does not try twice', async () => {
    const tx = {}; oneCopy.add(tx); const net = vi.fn(async () => { throw new TypeError('Load failed'); }); vi.stubGlobal('fetch', net);
    try { for (const relay of [true, false]) { const o = await walletNodeClientOptions(3, { relay }); expect(o.maxBatchSize).toBe(3); net.mockClear(); await expect(o.fetch!(DIRECT, [{ method: 'aztec_sendTx', params: [tx] }])).rejects.toThrow('Load failed'); expect(net).toHaveBeenCalledTimes(1); } } finally { vi.unstubAllGlobals(); }
  });

  it('knows the browsers\' words for a failed request', () => {
    for (const m of ['Load failed', 'Failed to fetch', 'NetworkError when attempting to fetch resource.', 'The network connection was lost.', 'Too Many Requests', 'Error fetching from host https://x: boom', '503 Service Unavailable']) {
      expect(isTransientNodeError(new TypeError(m))).toBe(true);
    }
    for (const m of ['Invalid params', 'Assertion failed: Balance too low', 'existing nullifier']) {
      expect(isTransientNodeError(new Error(m))).toBe(false);
    }
  });
});

describe('node relay: not an open proxy', () => {
  const call = (method: string, extra: Record<string, unknown> = {}) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [], ...extra });

  it('accepts public aztec_ node calls and small batches', () => {
    expect(validateRelayBody(call('aztec_getNodeInfo'))).toEqual({ ok: true, calls: 1 });
    const batch = JSON.stringify([1, 2, 3].map((id) => ({ jsonrpc: '2.0', id, method: 'aztec_getBlockNumber', params: [] })));
    expect(validateRelayBody(batch)).toEqual({ ok: true, calls: 3 });
  });

  it('refuses other namespaces, bad shapes and big batches', () => {
    for (const m of ['nodeAdmin_setConfig', 'eth_sendRawTransaction', 'aztec_', 'aztec_get-x', 'debug_trace', '__proto__']) {
      expect(validateRelayBody(call(m)).ok).toBe(false);
    }
    expect(validateRelayBody('not json').ok).toBe(false);
    expect(validateRelayBody('[]').ok).toBe(false);
    expect(validateRelayBody('"aztec_getNodeInfo"').ok).toBe(false);
    expect(validateRelayBody(call('aztec_getNodeInfo', { jsonrpc: '1.0' })).ok).toBe(false);
    expect(validateRelayBody(call('aztec_getNodeInfo', { params: 'x' })).ok).toBe(false);
    expect(validateRelayBody(call('aztec_getNodeInfo', { id: { a: 1 } })).ok).toBe(false);
    const big = JSON.stringify(Array.from({ length: RELAY_MAX_BATCH + 1 }, (_, id) => ({ jsonrpc: '2.0', id, method: 'aztec_getBlockNumber' })));
    expect(validateRelayBody(big).ok).toBe(false);
  });

  it('takes the upstream from server configuration only, never with credentials', () => {
    expect(relayUpstreams({ NEXT_PUBLIC_AZTEC_NETWORK: 'alpha' })).toEqual(['https://aztec-mainnet.drpc.org']);
    expect(relayUpstreams({ NEXT_PUBLIC_AZTEC_NETWORK: 'alpha', NEXT_PUBLIC_AZTEC_NODE_URL: 'https://node.example/' })).toEqual(['https://node.example']);
    expect(
      relayUpstreams({ AZTEC_NODE_RELAY_UPSTREAMS: 'https://a.example, ftp://b.example, https://u:p@c.example, http://aztec-node:8080, https://a.example' }),
    ).toEqual(['https://a.example', 'http://aztec-node:8080']);
  });

  it('passes back only the body type and the node\'s version headers', () => {
    const h = relayResponseHeaders(new Headers({ 'content-type': 'application/json', 'set-cookie': 'a=b', 'x-aztec-rollup-version': '6', server: 'x' }));
    expect(h.get('set-cookie')).toBeNull();
    expect(h.get('server')).toBeNull();
    expect(h.get('x-aztec-rollup-version')).toBe('6');
    expect(h.get('cache-control')).toBe('no-store');
  });

  it('the route forwards no client header, needs a session and has its own rate bucket', async () => {
    const { isPublicPath } = await import('@/middleware');
    expect(isPublicPath('/api/aztec/node')).toBe(false);
    const root = path.resolve(__dirname, '../../..');
    const route = fs.readFileSync(path.join(root, 'app/api/aztec/node/route.ts'), 'utf8');
    expect(route).toMatch(/headers: \{ 'content-type': 'application\/json', accept: 'application\/json' \}/);
    expect(route).toMatch(/redirect: 'error'/);
    expect(route).not.toMatch(/req\.headers\.get\('(cookie|authorization)'\)/);
    const mw = fs.readFileSync(path.join(root, 'middleware.ts'), 'utf8');
    expect(mw).toMatch(/const relay = pathname === '\/api\/aztec\/node';/);
  });
});
