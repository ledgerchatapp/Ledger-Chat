/**
 * The questions a real deposit depends on, asked with the wallet's own code and without sending anything.
 * test/live/add-money-preflight.live.test.ts asks the real networks and Shield; test/unit/aztec/add-money/claim.test.ts
 * asks the ones in memory, so that the questions themselves are tested.
 */
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { checkBridge } from '@/lib/aztec/add-money/claim';
import { PORTAL_ABI, depositMessageHash, readPortal } from '@/lib/aztec/add-money/deposit';
import type { ShieldPins } from '@/lib/aztec/add-money/pins';
import { askShield } from '@/lib/aztec/add-money/relay';
import { isSafeNonce } from '@/lib/aztec/add-money/shield-api';
import { portalLogs } from '@/lib/aztec/fee-juice';

/** Shield put its portal on Ethereum on 2 November 2026. */
const PORTAL_SINCE = 26_325_000n;

/** The portal has code, the pinned values, is open, and says what 50 USDC give. */
export async function portalAnswers(l1: any, pins: ShieldPins): Promise<string> {
  const code = await l1.getCode({ address: pins.l1Portal });
  if (!code || code === '0x') throw new Error('no code at the portal');
  const q = await readPortal(l1, pins, 50_000_000n);
  return `portal ${pins.l1Portal}: ${(code.length - 2) / 2} bytes, open, 50 USDC give ${Number(q.net) / 1e6} cUSDC`;
}

/** Every public deposit made so far, by anyone, has the message this wallet computes. */
export async function pastDepositsMatch(l1: any, pins: ShieldPins): Promise<{ seen: number; line: string }> {
  const event = PORTAL_ABI.find((x) => x.type === 'event')!;
  const logs = await portalLogs(l1, { address: pins.l1Portal, event, args: {}, fromBlock: PORTAL_SINCE }).catch((cause: unknown) => {
    // The same question the app asks before every deposit: with such a server nobody could deposit.
    throw new Error('this Ethereum server does not give old logs. Use another one: ETH_RPC_URL here, NEXT_PUBLIC_ETH_RPC_URL in the app', { cause });
  });
  for (const { args: a, transactionHash } of logs) {
    const mine = await depositMessageHash(pins, { to: a.to, net: BigInt(a.amount), secretHash: a.secretHash, leafIndex: BigInt(a.index) });
    if (mine !== BigInt(a.key)) throw new Error(`the message of ${transactionHash} is not the one computed here`);
  }
  return { seen: logs.length, line: `public deposits on Ethereum: ${logs.length}, all with the message this wallet computes` };
}

/** Shield's bridge on Aztec runs the pinned class and answers a claim of nothing as Aztec's own message check does. */
export async function bridgeAnswers(node: any, pins: ShieldPins): Promise<string> {
  await checkBridge({ node, pins }, AztecAddress.fromFieldUnsafe(Fr.random()));
  return `bridge ${pins.l2Bridge}: class ${pins.l2BridgeClass}, claim_public answers as expected`;
}

/** Shield's service answers our server: a nonce, and that a question with no sign-in is refused as one. */
export async function serviceAnswers(pins: ShieldPins, fetchImpl?: (url: string, init: RequestInit) => Promise<Response>): Promise<string> {
  const nonce = await askShield(pins, 'nonce', {}, fetchImpl);
  if (nonce?.status !== 200 || !isSafeNonce(nonce.text.trim())) throw new Error(`nonce: ${nonce?.status}`);
  const refused = await askShield(pins, 'passport', { token: 'not-a-sign-in', amount: '1000000' }, fetchImpl);
  if (refused?.status !== 401) throw new Error(`a question with no sign-in was answered ${refused?.status}, not 401`);
  return `${pins.apiUrl}: gives a nonce, and asks for the sign-in`;
}
