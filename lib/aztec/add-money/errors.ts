/**
 * lib/aztec/add-money/errors.ts: every sentence that adding money can fail with. None may leave the person
 * unsure where the money is, and none comes from a server: Shield's answers are mapped to these words.
 */
export const ADD_MONEY_MESSAGES = {
  amount: 'Enter an amount of at least 1 USDC.',
  max: 'While this is a test, at most 100 cUSDC can be in this wallet through this route. Nothing was moved.',
  chain: 'Switch your Ethereum wallet to Ethereum mainnet. Nothing was moved.',
  portal: 'The Shield contract on Ethereum is not the one this build was checked with. Nothing was moved.',
  bridge: 'The Shield contract on Aztec is not the one this build was checked with. Nothing was moved.',
  probe: 'The Shield contract on Aztec did not answer as it should, so money sent now might not arrive. Nothing was moved.',
  paused: 'Adding money is paused. Deposits already on their way can still be finished. Nothing was moved.',
  closed: 'Shield is closed to new deposits right now. Try again later. Nothing was moved.',
  fee: 'Shield changed its fee since you saw this amount. Look at the new amount and start again. Nothing was moved.',
  usdc: 'Your Ethereum wallet does not hold enough USDC. Nothing was moved.',
  eth: 'Your Ethereum wallet does not hold enough ETH for the Ethereum fee. Nothing was moved.',
  juice: 'This private wallet does not hold enough Fee Juice for the last step on Aztec. Add some first. Nothing was moved.',
  network: 'The connection failed before the deposit was sent. Your USDC is still in your Ethereum wallet. Check your connection and try again.',
  silent: 'Your Ethereum wallet did not answer. Open it and look for a request that is waiting there, then try again. Your USDC is still in your Ethereum wallet.',
  wallet: 'Your Ethereum wallet did not take the request. Unlock it, check that it is on this same account and that no other request is waiting there, then try again. Your USDC is still in your Ethereum wallet.',
  account: 'This private wallet was closed, or another account is open in it. Open the one this started from and look here again. Nothing is lost.',
  document: 'Adding money asks for your verified document. Verify it in Ledger Chat first. Nothing was moved.',
  place: 'Adding money is not available in the country you are in. Nothing was moved.',
  tab: 'Another deposit is being made right now, in this tab or in another one. Answer it in your Ethereum wallet, or wait a few minutes. Nothing was moved.',
  unreadable: 'The list of deposits on this device cannot be read, so no new one can be made. Nothing is lost: the list can be made again from Ethereum.',
  search: 'Your earlier deposits could not be looked up on Ethereum, which is also how a deposit is found again. Nothing was moved.',
  record: 'This device could not record the deposit, so it was not made. Your USDC is still in your Ethereum wallet.',
  open: 'A deposit is still on its way. Wait until it arrives before making another.',
  session: 'Sign in to Ledger Chat again and repeat it. Your USDC is still in your Ethereum wallet.',
  signin: 'Shield did not accept the sign-in. Your USDC is still in your Ethereum wallet.',
  service: 'Shield does not answer right now. Try again in a few minutes. Your USDC is still in your Ethereum wallet.',
  answer: 'Shield sent an authorization this build cannot accept. Your USDC is still in your Ethereum wallet.',
  passport: 'Shield asks for a Human Passport score before it accepts this wallet. Your USDC is still in your Ethereum wallet.',
  identity: 'Shield asks for an identity check for this amount. Your USDC is still in your Ethereum wallet.',
  daily: 'This is over what Shield accepts from this wallet today. Your USDC is still in your Ethereum wallet.',
  monthly: 'This is over what Shield accepts from this wallet this month. Your USDC is still in your Ethereum wallet.',
  hold: 'Shield is still holding an earlier authorization for this wallet. Try again in about half an hour. Your USDC is still in your Ethereum wallet.',
  refused: 'Shield does not accept deposits from this wallet. Your USDC is still in your Ethereum wallet.',
  approval: 'The approval did not go through. Your USDC is still in your Ethereum wallet.',
  slow: 'Ethereum has not confirmed the approval yet. It moves no money. Try again in a few minutes. Your USDC is still in your Ethereum wallet.',
  message: 'The deposit would not have been claimable on Aztec, so it was stopped. Your USDC is still in your Ethereum wallet.',
  rejected: 'You declined it in your Ethereum wallet. Your USDC is still there.',
  simulate: 'Ethereum would refuse this deposit. Your USDC is still in your Ethereum wallet.',
  reverted: 'Ethereum refused the deposit. Your USDC is still in your Ethereum wallet.',
  cancelled: 'This deposit was cancelled or replaced in your Ethereum wallet, so it was not made. Look at its history before making another one.',
  unconfirmed: 'The deposit was sent, and Ethereum has not confirmed it yet. Do not make another one: it is looked up here.',
  unclear: 'Your Ethereum wallet did not say whether it sent the deposit. Look at its history before trying again. If it was sent, it appears here.',
  crossing: 'The money has not reached Aztec yet. Nothing is lost: this step can be done later, on any device.',
  lastjuice: 'The last step is paid with Fee Juice, and this wallet does not hold enough now. Add some, then finish the deposit here. Nothing is lost: the money waits on Aztec.',
  claiming: 'The last step was already sent from this device. Give it a few minutes before trying again. Nothing is lost.',
  claim: 'The last step did not go through. Nothing is lost: the money waits on Aztec and only this wallet can receive it. Try again.',
} as const;

export type AddMoneyReason = keyof typeof ADD_MONEY_MESSAGES;

export class AddMoneyError extends Error {
  constructor(readonly reason: AddMoneyReason, readonly cause?: unknown) {
    super(ADD_MONEY_MESSAGES[reason]);
    this.name = 'AddMoneyError';
  }
}

/** The person said no in the wallet, however the wallet words it. */
export const declined = (e: any): boolean =>
  !!e && (e.code === 4001 || e.name === 'UserRejectedRequestError' || /user (rejected|denied)/i.test(String(e.shortMessage ?? e.message ?? '')) || declined(e.cause));
