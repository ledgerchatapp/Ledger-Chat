/**
 * lib/aztec/fee-juice-texts.ts: what a person reads while their AZTEC goes into Fee Juice, in their own wallet (components/zk/ZkBridgePortal.tsx)
 * and in the page that a contact opens (FeeSponsor.tsx): the same words in both. In one list so that
 * test/unit/aztec/fee-juice/texts.test.ts holds each one to a translation: until 30 December 2026 four of them had none. What it says
 * when it fails is FEE_DEPOSIT_MESSAGES (fee-juice-deposits.ts).
 */
import { ADD_MONEY_TEXT } from './add-money/texts';
import type { BridgeStep } from './fee-juice';

export const FEE_STEP_TEXT: Record<BridgeStep, string> = {
  checking: 'Checking your AZTEC and ETH balances',
  approving: 'Approve the exact amount in your wallet',
  'approval-confirming': 'Waiting for the approval on Ethereum',
  depositing: 'Confirm the deposit in your wallet',
  'deposit-confirming': 'Depositing on Ethereum. Waiting for the block',
  deposited: 'Deposited on Ethereum',
};

/** Of one that was not made in the end, and why. The last two are of every deposit. */
export const FEE_DEPOSIT_WHY = { refused: 'Ethereum refused it. Your AZTEC is still in your Ethereum wallet.', cancelled: ADD_MONEY_TEXT.cancelled, unknown: ADD_MONEY_TEXT.unknown } as const;

const FEE_PLAN_TEXT: Record<string, string> = { claim: 'Arrived deposit', balance: 'Your Fee Juice', 'wait-claim': 'Waiting for deposit', 'top-up': 'Add more Fee Juice', none: 'Add Fee Juice' };
/** What pays the next fee. */
export const feePlanText = (plan: string): string => FEE_PLAN_TEXT[plan] ?? FEE_PLAN_TEXT.none;

export const ALL_FEE_TEXTS: readonly string[] = [...Object.values(FEE_STEP_TEXT), ...Object.values(FEE_DEPOSIT_WHY), ...Object.values(FEE_PLAN_TEXT)];
