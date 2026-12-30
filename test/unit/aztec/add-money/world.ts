/**
 * An Ethereum in memory for the add-money tests: Shield's own portal bytecode (test/fixtures/shield), with doubles of
 * USDC and of Aztec's Inbox, on Hardhat's network; and a Shield service that checks sign-ins and signs permissions
 * with a key of ours. Nothing here touches a public network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createWalletClient, custom, decodeErrorResult, defineChain, encodePacked, keccak256, verifyMessage, type Abi, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { parseSiweMessage } from 'viem/siwe';
import { DEPOSITS_FROM_BLOCK } from '@/lib/aztec/add-money/deposit';
import type { ShieldPins } from '@/lib/aztec/add-money/pins';
import { askShield } from '@/lib/aztec/add-money/relay';
import type { ShieldAsk } from '@/lib/aztec/add-money/shield-api';
import portalJson from '../../../fixtures/shield/TokenPortal.json';
import { KEYS } from '../../gifts/chain';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
/** Chain id 1, because the portal and the wallet both check it. */
const chain = defineChain({ id: 1, name: 'Local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } } });
export const PORTAL = portalJson as unknown as { abi: Abi; bytecode: Hex };
export const ORIGIN = 'https://ledgerchat.org';
export const USDC = 1_000_000n;

let compiled: Record<string, { abi: Abi; bytecode: Hex }> | null = null;
function doubles() {
  if (compiled) return compiled;
  const solc = require('solc') as { compile: (input: string) => string };
  const out = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity', sources: { 'World.sol': { content: fs.readFileSync(path.join(ROOT, 'test/fixtures/shield/World.sol'), 'utf8') } },
    settings: { evmVersion: 'cancun', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } },
  })));
  const bad = (out.errors ?? []).filter((e: any) => e.severity === 'error');
  if (bad.length) throw new Error(bad.map((e: any) => e.formattedMessage).join('\n'));
  compiled = {};
  for (const [name, c] of Object.entries<any>(out.contracts['World.sol'])) compiled[name] = { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` };
  return compiled;
}

export const L2_BRIDGE = '0x023aafff7595c5698625486a010e385144a4a960d268df8ccb205f9134afd775';

/** `l2Bridge` may be deployed once the portal's address is known, as on the real networks. */
export async function openWorld(o: { l2Bridge?: (portal: Address) => Promise<Hex>; feeBps?: bigint } = {}) {
  const { createProvider } = require('hardhat/internal/core/providers/construction') as { createProvider: (c: unknown, n: string) => Promise<{ request: (a: { method: string; params?: unknown[] }) => Promise<any> }> };
  const { resolveConfig } = require('hardhat/internal/core/config/config-resolution') as { resolveConfig: (p: string, c: unknown) => unknown };
  const provider = await createProvider(resolveConfig(path.join(ROOT, 'hardhat.config.js'), { solidity: '0.8.24', networks: { hardhat: { chainId: 1, hardfork: 'cancun' } } }), 'hardhat');
  const transport = custom({ request: (a) => provider.request(a as { method: string }) }, { retryCount: 0 });
  const client = createPublicClient({ chain, transport, pollingInterval: 5 });
  // This chain starts at block 0 and the wallet looks from a real mainnet block on: to whoever asks, block 0 is that one.
  const here = (b?: bigint) => (b === undefined ? undefined : b > DEPOSITS_FROM_BLOCK ? b - DEPOSITS_FROM_BLOCK : 0n);
  const pub = {
    ...client,
    getBlockNumber: async () => (await client.getBlockNumber({ cacheTime: 0 })) + DEPOSITS_FROM_BLOCK,
    getLogs: async (a: any) => (await client.getLogs({ ...a, fromBlock: here(a.fromBlock ?? 0n), toBlock: here(a.toBlock) } as any)).map((l) => ({ ...l, blockNumber: l.blockNumber! + DEPOSITS_FROM_BLOCK })),
  } as unknown as typeof client;
  const [owner, person, other, attester, signer, treasury] = KEYS.map((k) => privateKeyToAccount(k));
  const as = (account: typeof owner) => createWalletClient({ account, chain, transport });
  const deploy = async (c: { abi: Abi; bytecode: Hex }, args: unknown[]): Promise<Address> => {
    const hash = await as(owner).deployContract({ abi: c.abi, bytecode: c.bytecode, args });
    return (await pub.waitForTransactionReceipt({ hash })).contractAddress!;
  };
  const send = async (address: Address, abi: Abi, functionName: string, args: unknown[], account = owner) =>
    pub.waitForTransactionReceipt({ hash: await as(account).writeContract({ address, abi, functionName, args }) });
  const d = doubles();
  const usdc = await deploy(d.TestUSDC, []);
  const inbox = await deploy(d.TestInbox, []);
  const rollup = await deploy(d.TestRollup, [inbox]);
  const registry = await deploy(d.TestRegistry, [rollup]);
  const portal = await deploy(PORTAL, [owner.address, treasury.address, o.feeBps ?? 50n, attester.address, 1n, 2n, signer.address]);
  const l2Bridge = (await o.l2Bridge?.(portal)) ?? L2_BRIDGE;
  await send(portal, PORTAL.abi, 'initialize', [registry, usdc, l2Bridge]);
  await send(usdc, d.TestUSDC.abi, 'mint', [person.address, 1000n * USDC]);

  const pins: ShieldPins = {
    readOn: '2026-12-30', verifiedOnChain: true, l1ChainId: 1, rollupVersion: 2070860440, usdc, l1Portal: portal, inbox, l2Bridge: l2Bridge as Hex,
    l2BridgeClass: '0x28fe903cd306bbc46fd908cc03989601c32368c4694b508499f18516062fefd3', l2Token: '0x30112e52178143b74cf6037d047bbba924f4b0db8aab587a340aacfc6ecb4f38', maxFeeBps: 100, apiUrl: 'https://shield.test',
  };
  const usdcOf = (a: Address) => pub.readContract({ address: usdc, abi: d.TestUSDC.abi, functionName: 'balanceOf', args: [a] }) as Promise<bigint>;
  const allowanceOf = (a: Address) => pub.readContract({ address: usdc, abi: d.TestUSDC.abi, functionName: 'allowance', args: [a, portal] }) as Promise<bigint>;
  return { provider, pub, as, send, deploy, doubles: d, owner, person, other, signer, usdc, inbox, rollup, portal, pins, usdcOf, allowanceOf, usdcAbi: d.TestUSDC.abi };
}
export type World = Awaited<ReturnType<typeof openWorld>>;

/** The portal's own error for a call that must fail, or 'ok'. */
export const portalSays = (w: World, functionName: string, args: unknown[], account: Address): Promise<string> =>
  w.pub.simulateContract({ address: w.portal, abi: PORTAL.abi, functionName, args, account }).then(() => 'ok', (e) => {
    const data = /return data: (0x[0-9a-fA-F]+)/.exec(`${e.message} ${e.details ?? ''} ${e.cause?.message ?? ''} ${e.cause?.details ?? ''}`)?.[1] ?? e.cause?.raw;
    return data ? decodeErrorResult({ abi: PORTAL.abi, data: data as Hex }).errorName : `not decoded: ${e.message}`;
  });

/** Permissions are numbered once for all: the portal takes each number one time. */
let nonce = 1n;

/** Shield's service, as its SDK 0.3.0 uses it. `over` changes one answer. */
export function shieldService(w: World, over: { nonce?: string; poch?: () => Response; passport?: (a: Record<string, unknown>) => Response; seconds?: number; user?: Record<string, string>; auth?: () => Response } = {}) {
  const calls: Array<{ path: string; init: RequestInit; body: any }> = [];
  let sessions = new Map<string, { l1: Address; l2: string }>();
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
  const fetchImpl = async (url: string, init: RequestInit): Promise<Response> => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path: u.pathname, init, body });
    if (u.origin !== w.pins.apiUrl) return json({}, 500);
    if (u.pathname === '/api/auth/nonce') return new Response(over.nonce ?? 'abcDEF1234567890');
    if (u.pathname === '/api/auth/authenticate') {
      if (over.auth) return over.auth();
      const m = parseSiweMessage(body.message);
      const ok = m.domain === 'ledgerchat.org' && m.chainId === 1 && m.nonce === (over.nonce ?? 'abcDEF1234567890') && !!m.address && (await verifyMessage({ address: m.address, message: body.message, signature: body.signature }));
      if (!ok) return json({ error: 'bad signature' }, 401);
      const l2 = m.resources![0].split('/').pop()!;
      const token = `token${sessions.size}aaaaaaaa`;
      sessions.set(token, { l1: m.address!, l2 });
      return json({ success: true, token, user: over.user ?? { id: 'x', l1Address: m.address, l2Address: l2 } });
    }
    const s = sessions.get(String((init.headers as Record<string, string>).Authorization ?? '').replace('Bearer ', ''));
    if (!s) return json({ error: 'sign in' }, 401);
    if (u.pathname === '/api/attestation/poch') return over.poch ? over.poch() : json({ error: 'No clean hands' }, 404);
    if (u.pathname !== '/api/attestation/passport') return json({}, 404);
    const maxAmount = BigInt(body.amount);
    const n = nonce++;
    const deadline = (await w.pub.getBlock()).timestamp + BigInt(over.seconds ?? 1800);
    const digest = keccak256(encodePacked(['address', 'uint256', 'uint256', 'uint256', 'address'], [s.l1, maxAmount, n, deadline, body.portalAddress]));
    const answer = { l1Signature: await w.signer.signMessage({ message: { raw: digest } }), l2Signature: null, nonce: Number(n), maxAmount: String(maxAmount), deadline: String(deadline), threshold: 20 };
    return over.passport ? over.passport(answer) : json(answer);
  };
  // The questions go out exactly as our server writes them (lib/aztec/add-money/relay.ts).
  const ask: ShieldAsk = async (op, p) => {
    const r = await askShield(w.pins, op, p, fetchImpl);
    if (!r) throw new Error(`our server refused ${op}`);
    return r;
  };
  return { ask, fetchImpl, calls, expireSessions: () => { sessions = new Map(); }, paths: () => calls.map((c) => c.path.replace('/api/', '')) };
}

export function memory(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}
