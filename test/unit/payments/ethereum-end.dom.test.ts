// @vitest-environment jsdom
/** A payment on Ethereum that already left (26 Dec 2026): viem's own client against a node that is slow or goes away, and the send sheet. */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createPublicClient, http as viaHttp } from 'viem';
import { mainnet } from 'viem/chains';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CANCELLED_IN_WALLET_MESSAGE, DEPOSIT_UNCONFIRMED_MESSAGE, ETHEREUM_PACE, ETHEREUM_UNCONFIRMED_MESSAGE, ethereumEnd, ethereumReceipt } from '@/lib/payments/ethereum-end';

const HASH = `0x${'ab'.repeat(32)}` as const, OTHER = `0x${'cd'.repeat(32)}`, ME = `0x${'11'.repeat(20)}`, TO = `0x${'22'.repeat(20)}`, pace = { ...ETHEREUM_PACE };
const receipt = (over = {}) => ({ transactionHash: HASH, status: '0x1', logs: [], blockNumber: '0x64', blockHash: OTHER, cumulativeGasUsed: '0x1', gasUsed: '0x1', effectiveGasPrice: '0x1', transactionIndex: '0x0', type: '0x2', from: ME, to: TO, contractAddress: null, logsBloom: '0x', ...over });
const mail = vi.hoisted(() => ({ client: null as unknown, send: vi.fn() }));
vi.mock('wagmi', () => ({
  useAccount: () => ({ address: `0x${'11'.repeat(20)}`, isConnected: true }), useChainId: () => 1, useSwitchChain: () => ({ switchChainAsync: vi.fn(), isPending: false }), usePublicClient: () => mail.client,
  useSendTransaction: () => ({ sendTransactionAsync: mail.send }), useWriteContract: () => ({ writeContractAsync: mail.send }), useBalance: () => ({ data: { value: 10n ** 18n }, refetch: vi.fn() }), useReadContract: () => ({ data: 10n ** 9n, refetch: vi.fn() }),
}));
beforeEach(() => { Object.assign(ETHEREUM_PACE, { forMs: 1_500, pauseMs: 20 }); mail.send.mockReset(); });
afterEach(() => { Object.assign(ETHEREUM_PACE, pace); });

describe('ethereumEnd, with viem itself', () => {
  let server: http.Server, answer: (method: string, n: number) => unknown, n = 0, client: any;
  beforeEach(async () => {
    n = 0; server = http.createServer((q, r) => { let raw = ''; q.on('data', (c) => (raw += c)); q.on('end', () => { const c = JSON.parse(raw) as { id: number; method: string }; const a = answer(c.method, ++n); if (a === 'cut') { r.destroy(); return; } r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ jsonrpc: '2.0', id: c.id, ...(a as object) })); }); });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    client = createPublicClient({ chain: mainnet, transport: viaHttp(`http://127.0.0.1:${(server.address() as { port: number }).port}`, { retryCount: 0 }), pollingInterval: 20, cacheTime: 0 });
  });
  afterEach(() => { server.closeAllConnections(); server.close(); });
  const chain = (m: string, k: number, r: unknown) => (m === 'eth_blockNumber' ? { result: `0x${(100 + k).toString(16)}` } : m === 'eth_getTransactionReceipt' ? r : { result: m === 'eth_getTransactionByHash' ? { hash: HASH, from: ME, to: TO, nonce: '0x1', value: '0x1', input: '0x', type: '0x2', gas: '0x1', blockNumber: null } : null });

  it('goes on through a cut, and through a node that answers with an error', async () => {
    answer = (m, k) => (k < 9 ? 'cut' : k < 14 ? chain(m, k, { error: { code: -32000, message: 'upstream is down' } }) : chain(m, k, { result: receipt() }));
    expect((await ethereumEnd(client, HASH)).end).toBe('in');
  });
  it('nobody knows yet: it says so, and not that it failed', async () => {
    answer = (m, k) => chain(m, k, { result: null }); Object.assign(ETHEREUM_PACE, { forMs: 1 }); expect(pace.forMs).toBe(600_000);
    expect(await ethereumEnd({ waitForTransactionReceipt: (a: object) => client.waitForTransactionReceipt({ ...a, timeout: 100 }) }, HASH)).toEqual({ end: 'unknown' });
  });
  it('Ethereum refused it', async () => { answer = (m, k) => chain(m, k, { result: receipt({ status: '0x0' }) }); expect((await ethereumEnd(client, HASH)).end).toBe('reverted'); });
});

describe('ethereumEnd and the words of each step', () => {
  const ends = (o: { reason?: string; status?: string }) => ({ waitForTransactionReceipt: async (a: { onReplaced(x: object): void }) => { if (o.reason) a.onReplaced({ reason: o.reason }); return { status: o.status ?? 'success', transactionHash: OTHER, logs: [] }; } });
  it('replaced in the wallet by another one: it did not pay; with a higher fee, it did', async () => {
    expect(await ethereumEnd(ends({ reason: 'cancelled' }), HASH)).toEqual({ end: 'cancelled' }); expect(await ethereumEnd(ends({ reason: 'replaced' }), HASH)).toEqual({ end: 'cancelled' });
    expect(await ethereumEnd(ends({ reason: 'repriced' }), HASH)).toMatchObject({ end: 'in', receipt: { transactionHash: OTHER } });
  });
  it('a step throws what is known, and nothing else', async () => {
    const w = { reverted: 'R', unknown: DEPOSIT_UNCONFIRMED_MESSAGE }; Object.assign(ETHEREUM_PACE, { forMs: 0 });
    expect((await ethereumReceipt(ends({}), HASH, w)).transactionHash).toBe(OTHER); await expect(ethereumReceipt(ends({ status: 'reverted' }), HASH, w)).rejects.toThrow(/^R$/); await expect(ethereumReceipt(ends({ reason: 'cancelled' }), HASH, w)).rejects.toThrow(CANCELLED_IN_WALLET_MESSAGE);
    await expect(ethereumReceipt({ waitForTransactionReceipt: async () => { throw new Error('Timed out while waiting'); } }, HASH, w)).rejects.toThrow(DEPOSIT_UNCONFIRMED_MESSAGE);
  });
  it('no other place waits for a receipt by its own', () => {
    for (const f of ['components/chat/NativeCryptoSendModal.tsx', 'lib/portal/l1.ts']) expect(readFileSync(f, 'utf8'), f).not.toContain('waitForTransactionReceipt(');
    expect(readFileSync('lib/aztec/fee-juice.ts', 'utf8').match(/l1\.waitForTransactionReceipt\(/g)).toBeNull();
  });
  it('the person reads those words, and not a guess about them', async () => {
    const { humanError } = await import('@/lib/aztec/wallet/client'); const m = await import('@/lib/payments/ethereum-end');
    for (const x of [m.ETHEREUM_UNCONFIRMED_MESSAGE, m.DEPOSIT_UNCONFIRMED_MESSAGE, m.APPROVAL_UNCONFIRMED_MESSAGE]) expect(humanError(new Error(x))).toBe(x);
  });
});

describe('the sheet that sends on Ethereum', () => {
  let root: Root, box: HTMLElement; const onSent = vi.fn(), onClose = vi.fn();
  const open = async (wait: (a: { onReplaced(x: object): void }) => Promise<unknown>) => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; onSent.mockReset(); mail.send.mockResolvedValue(HASH);
    mail.client = { estimateGas: async () => 21000n, estimateFeesPerGas: async () => ({ maxFeePerGas: 1n }), getBalance: async () => 10n ** 18n, readContract: async () => 10n ** 9n, waitForTransactionReceipt: wait };
    const { NativeCryptoSendModal } = await import('@/components/chat/NativeCryptoSendModal'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
    await act(async () => { root.render(createElement(NativeCryptoSendModal, { isOpen: true, recipientAddress: TO, presetAmount: '0.1', onSent, onClose } as never)); });
  };
  const button = () => [...box.querySelectorAll('button')].find((b) => /^Send|Waiting|Checking|Confirm/.test(b.textContent!.trim()))!;
  const press = async () => { await act(async () => { button().click(); await new Promise((ok) => setTimeout(ok, 120)); }); };
  afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

  it('nobody knows yet: it says not to send it again, and does not', async () => {
    Object.assign(ETHEREUM_PACE, { forMs: 30 }); await open(async () => { throw new Error('Timed out while waiting for transaction'); }); await press();
    expect(box.querySelector('[role=alert]')!.textContent).toContain(ETHEREUM_UNCONFIRMED_MESSAGE); expect(button().disabled).toBe(true); await press(); expect(mail.send).toHaveBeenCalledTimes(1); expect(onSent).not.toHaveBeenCalled();
  });
  it('cancelled in the wallet: the chat is not told that it was paid, and it can be sent', async () => {
    await open(async (a) => { a.onReplaced({ reason: 'cancelled' }); return { status: 'success', transactionHash: OTHER, logs: [] }; }); await press();
    expect(box.querySelector('[role=alert]')!.textContent).toContain(CANCELLED_IN_WALLET_MESSAGE); expect(onSent).not.toHaveBeenCalled(); expect(button().disabled).toBe(false);
  });
  it('with its fee raised: the chat gets the hash of the one that went in', async () => {
    await open(async (a) => { a.onReplaced({ reason: 'repriced' }); return { status: 'success', transactionHash: OTHER, logs: [] }; }); await press(); expect(onSent).toHaveBeenCalledTimes(1); expect(onSent.mock.calls[0][0]).toBe(OTHER);
  });
});
