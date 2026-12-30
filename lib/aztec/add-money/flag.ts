/**
 * lib/aztec/add-money/flag.ts: whether the wallet may offer adding money at all. Fails closed.
 *
 * Both, or nothing:
 *   - NEXT_PUBLIC_ADD_MONEY is "on", or "finish": no new deposit, and the ones on their way can still be finished.
 *     Anything else is off, and off is the default; fixed at build time;
 *   - deployments/aztec-mainnet.json → shield.pins parse and are verifiedOnChain.
 * It opens nothing that is closed elsewhere: a deposit also asks the closed beta, exits-only mode and the
 * network checks, every time (deposit.ts, client.ts addMoneyHost).
 */
import registry from '../../../deployments/aztec-mainnet.json';
import { shieldPins, type ShieldPins } from './pins';

export type AddMoneyBlock = 'flag-off' | 'pins-missing' | 'pins-unverified';

export function addMoneyAvailability(
  flag: string | undefined = process.env.NEXT_PUBLIC_ADD_MONEY,
  reg: unknown = registry,
): { ok: true; pins: ShieldPins; newDeposits: boolean } | { ok: false; reason: AddMoneyBlock } {
  if (flag !== 'on' && flag !== 'finish') return { ok: false, reason: 'flag-off' };
  const pins = shieldPins(reg);
  if (!pins) return { ok: false, reason: 'pins-missing' };
  if (!pins.verifiedOnChain) return { ok: false, reason: 'pins-unverified' };
  return { ok: true, pins, newDeposits: flag === 'on' };
}
