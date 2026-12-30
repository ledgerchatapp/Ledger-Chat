/**
 * An Ethereum in memory for the Fee Juice deposits: Aztec's own Inbox and FeeJuicePortal (@aztec-foundation/l1-artifacts, the bytecode that
 * mainnet has), with the double of the token that adding money uses; and an Aztec that knows which messages arrived and which were used.
 * The Inbox must be the real one: it treats this portal unlike any other, and with a double of it a wrong message passed every test.
 */
import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import type { Abi, Hex } from 'viem';
import { FeeDeposits, feeMessageUsed, type FeeDepositsHost, type FeePins } from '@/lib/aztec/fee-juice-deposits';
import { memory, openWorld } from '../add-money/world';

const artifact = (name: string) => { const json = JSON.parse(fs.readFileSync(path.resolve(`node_modules/@aztec-foundation/l1-artifacts/l1-contracts/out/${name}.sol/${name}.json`), 'utf8')); return { abi: json.abi as Abi, bytecode: json.bytecode.object as Hex }; };
export const PORTAL = artifact('FeeJuicePortal');
const INBOX = artifact('Inbox');
export const ME = '0x1cf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42';
export const SHARED = '0x2bf28fb5c786f5d7587c3a97790cef3d5e4dc453d485efd0b463cb1a8e81fe42';
export const AZTEC = 10n ** 18n;
export const secretOf = async (i: number, kind: 'own' | 'private') => BigInt(1000 + i) + (kind === 'own' ? 0n : 500n);

export async function openFees(over: Partial<FeeDepositsHost> = {}) {
  const w = await openWorld();
  const token = await w.deploy(w.doubles.TestUSDC, []);
  const inbox = await w.deploy(INBOX, [w.rollup, token, 2070860440n, 1024n]);
  const portal = (await w.pub.readContract({ address: inbox, abi: INBOX.abi, functionName: 'getFeeAssetPortal' })) as Hex; // the Inbox deploys it
  await w.send(token, w.usdcAbi, 'mint', [w.person.address, 1000n * AZTEC]);
  const pins: FeePins = { portal, token, l1ChainId: 1, rollupVersion: 2070860440 };
  const client = w.as(w.person);
  const wallet = { account: w.person.address, chainId: 1, writeContract: vi.fn((a: any) => client.writeContract(a)) };
  const l1 = { ...w.pub } as any;
  let t = Date.now();
  /** What Aztec has: the messages that arrived, and the numbers of what was used, at each tip of its chain. */
  const aztec = { arrived: new Set<string>(), used: { latest: new Set<string>(), proven: new Set<string>() } };
  const node: any = { findLeavesIndexes: vi.fn(async (tip: 'latest' | 'proven', _tree: number, [n]: any[]) => [aztec.used[tip].has(n.toString()) ? { data: 1n } : undefined]) };
  const arrived = async (h: string) => aztec.arrived.has(h.toLowerCase());
  const make = (storage: Pick<Storage, 'getItem' | 'setItem'> = store, o: Partial<FeeDepositsHost> = {}) => new FeeDeposits({ me: ME, storage, secrets: 16, reserved: 15, secret: secretOf, shared: () => null, spares: [], pins, now: () => t, ...over, ...o });
  const store = memory();
  /** Somebody else's deposit for this account, or this person's from another device. */
  const deposit = async (amount: bigint, secretHash: string, to = ME, from = w.person) => {
    await w.send(token, w.usdcAbi, 'approve', [portal, amount], from);
    await w.send(portal, PORTAL.abi, 'depositToAztecPublic', [to, amount, secretHash], from);
  };
  /** Uses a deposit on Aztec, as a transaction that pays with it does. */
  const use = async (messageHash: string, secret: bigint, tips: Array<'latest' | 'proven'> = ['latest', 'proven']) => {
    for (const tip of tips) await feeMessageUsed({ findLeavesIndexes: async (_: string, __: number, [n]: any[]) => { aztec.used[tip].add(n.toString()); return [undefined]; } }, messageHash, secret, tip);
  };
  const aztecOf = (a: `0x${string}`) => w.pub.readContract({ address: token, abi: w.usdcAbi, functionName: 'balanceOf', args: [a] }) as Promise<bigint>;
  return { w, token, portal, pins, wallet, l1, node, arrived, aztec, make, store, deposit, use, aztecOf, later: (ms: number) => { t += ms; } };
}
