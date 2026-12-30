/**
 * lib/aztec/add-money/pins.ts: every Shield value that adding money uses, in one place, read from
 * deployments/aztec-mainnet.json → shield.pins.
 *
 * Shield (human.tech) is the bridge that issues cUSDC. Strict: a value with the wrong shape, a chain or a
 * rollup version other than the network we pin, a token that is not the registered cUSDC, or a fee above 5%
 * makes the whole entry null. `verifiedOnChain` is true only while the values are the ones read on
 * Ethereum and Aztec (test/live/add-money-preflight.live.test.ts reads them again); without it nothing uses them (flag.ts).
 */
import registry from '../../../deployments/aztec-mainnet.json';

export interface ShieldPins {
  readOn: string;
  verifiedOnChain: boolean;
  l1ChainId: number;
  rollupVersion: number;
  usdc: `0x${string}`;
  l1Portal: `0x${string}`;
  inbox: `0x${string}`;
  /** Shield's bridge on Aztec, and the class it must be running. */
  l2Bridge: `0x${string}`;
  l2BridgeClass: `0x${string}`;
  /** cUSDC. */
  l2Token: `0x${string}`;
  /** The largest fee, in hundredths of a percent, at which this build still deposits. */
  maxFeeBps: number;
  apiUrl: string;
}

/** USDC on Ethereum and cUSDC on Aztec both have six decimals. */
export const USDC_DECIMALS = 6;

const addr20 = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v) && BigInt(v) !== 0n;
const field32 = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v) && BigInt(v) !== 0n;

export function shieldPins(reg: unknown = registry): ShieldPins | null {
  const r = reg as { network?: { l1ChainId?: unknown; rollupVersion?: unknown }; plannedTokens?: unknown; tokens?: unknown; shield?: { pins?: unknown } } | null;
  const p = r?.shield?.pins as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object') return null;
  if (typeof p.readOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.readOn)) return null;
  if (typeof p.verifiedOnChain !== 'boolean') return null;
  if (typeof p.l1ChainId !== 'number' || p.l1ChainId !== r?.network?.l1ChainId) return null;
  if (typeof p.rollupVersion !== 'number' || p.rollupVersion !== r?.network?.rollupVersion) return null;
  if (!addr20(p.usdc) || !addr20(p.l1Portal) || !addr20(p.inbox)) return null;
  if (!field32(p.l2Bridge) || !field32(p.l2BridgeClass) || !field32(p.l2Token)) return null;
  if (!Number.isInteger(p.maxFeeBps) || (p.maxFeeBps as number) < 0 || (p.maxFeeBps as number) > 500) return null;
  if (typeof p.apiUrl !== 'string' || !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(p.apiUrl)) return null;
  // The money must become the cUSDC this wallet already shows, whichever list of the registry names it.
  const listed = [...(Array.isArray(r?.tokens) ? r.tokens : []), ...(Array.isArray(r?.plannedTokens) ? r.plannedTokens : [])] as Array<{ symbol?: unknown; address?: unknown }>;
  const token = p.l2Token.toLowerCase();
  if (!listed.some((t) => t?.symbol === 'cUSDC' && String(t.address).toLowerCase() === token)) return null;
  return {
    readOn: p.readOn,
    verifiedOnChain: p.verifiedOnChain,
    l1ChainId: p.l1ChainId,
    rollupVersion: p.rollupVersion,
    usdc: p.usdc,
    l1Portal: p.l1Portal,
    inbox: p.inbox,
    l2Bridge: p.l2Bridge,
    l2BridgeClass: p.l2BridgeClass,
    l2Token: p.l2Token,
    maxFeeBps: p.maxFeeBps as number,
    apiUrl: p.apiUrl,
  };
}
