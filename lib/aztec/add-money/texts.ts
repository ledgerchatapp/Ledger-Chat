/**
 * lib/aztec/add-money/texts.ts: every sentence a person can read while adding money, in one list, so that
 * test/unit/aztec/add-money/texts.test.ts can hold each one to a translation in every language.
 */
import type { AddMoneyStep } from './deposit';
import { ADD_MONEY_MESSAGES } from './errors';

export const ADD_MONEY_TEXT = {
  title: 'Add money',
  subtitle: 'From Revolut or an exchange, as cUSDC',
  connect: 'Connect your Ethereum wallet',
  connectWhy: 'The money arrives first in your own Ethereum wallet. Then one button moves it to this private wallet. Ledger Chat never holds it and charges nothing.',
  network: 'Switch to Ethereum mainnet',

  first: 'Send USDC to your Ethereum wallet',
  revolutBuy: 'In Revolut, open Crypto and buy USDC.',
  revolutSend: 'Choose Send, paste this address and choose the network Ethereum. On another network it does not arrive here.',
  revolutEth: 'You also need a little ETH for the Ethereum fee. Send it the same way.',
  address: 'Your Ethereum address',
  qr: 'QR code of your Ethereum address',
  showQr: 'Show QR code',
  hideQr: 'Hide QR code',
  showAddress: 'Show my address',
  hideAddress: 'Hide my address',
  inWallet: 'In your Ethereum wallet',
  unread: 'Your Ethereum wallet could not be read. Trying again.',
  watching: 'This updates by itself when the money arrives.',

  second: 'Move it to this private wallet',
  fee: 'Fee taken by Shield',
  gas: 'Ethereum fee, at most about',
  gasHint: 'For both steps. You usually pay less.',
  receive: 'You receive',
  receiveHint: 'cUSDC is issued by human.tech through its Shield bridge, for USDC kept on Ethereum.',
  ack: 'I understand that this deposit is public: my Ethereum address, this Aztec account and the amount. What I spend afterwards from the private balance is private. Shield checks my Ethereum address before it accepts the deposit; that question goes through the server of Ledger Chat, which does not keep it. This is an early network, no independent firm has audited this, and the money could be lost: I only add what I can afford to lose.',
  button: 'Add to my private wallet',
  tick: 'Tick the box to go on.',
  tooLittle: 'At least 1 USDC',
  tooMuch: 'At most 100 cUSDC in this wallet while this is a test',
  noUsdc: 'Your Ethereum wallet does not hold that much USDC',
  noEth: 'Your Ethereum wallet needs a little more ETH for the Ethereum fee',
  noJuice: 'The last step on Aztec is paid with Fee Juice, and this wallet does not hold enough.',
  addJuice: 'Add Fee Juice',
  openShield: 'Open Shield',
  verify: 'Verify my document',
  verifyHint: 'You do it once, on their page, with this same Ethereum wallet. Then come back here.',

  offline: 'No connection. Nothing is lost: a deposit on its way goes on by itself, and this screen updates when the connection comes back.',
  reading: 'Reading your balances and the fee of Shield…',
  searching: 'Looking on Ethereum for deposits you made before. It may take a minute.',
  notRead: 'Something this needs could not be read, so the button stays closed. Trying again by itself.',
  tryNow: 'Try again',
  noSigner: 'This page cannot reach your Ethereum wallet. Open it and check that it is on this account, or connect it again.',
  openWallet: 'If your Ethereum wallet does not open by itself, open it: the request waits there.',
  late: 'It is taking longer than usual. Nothing is lost: the money waits for this wallet, and the last step can be done on any device.',
  rebuild: 'Look for my deposits on Ethereum',

  onItsWay: 'A deposit is on its way. You can make another one when it arrives.',
  sent: 'Ethereum confirmed it. It reaches Aztec in 15 to 50 minutes. You can close this page: nothing is lost.',
  list: 'Your deposits',
  waiting: 'Waiting for Ethereum',
  crossing: 'On its way to Aztec',
  ready: 'Arrived on Aztec: one step left',
  sending: 'Moving it to your private balance',
  done: 'In your wallet',
  notMade: 'Not made',
  refused: 'Ethereum refused it. Your USDC is still in your Ethereum wallet.',
  cancelled: 'It was cancelled or replaced in your Ethereum wallet.',
  unknown: 'Ethereum does not know it any more, so it was probably not made. Look at the history of your Ethereum wallet. If it appears, it comes back here.',
  finish: 'Finish the deposit',
  finishing: 'Making the proof on this device. Keep this page open…',
  added: 'Done. The money is in your private balance.',
  notHere: 'cUSDC is not in this wallet right now. It is open only to members of the closed beta.',
} as const;

export const ADD_MONEY_STEP_TEXT: Record<AddMoneyStep, string> = {
  checking: 'Checking both contracts and your balances…',
  sign: 'Sign in to Shield in your Ethereum wallet. It is a signature, not a payment…',
  approve: 'Approve this exact amount in your Ethereum wallet…',
  approving: 'Waiting for the approval on Ethereum…',
  deposit: 'Confirm the deposit in your Ethereum wallet…',
  depositing: 'Waiting for the deposit on Ethereum. Do not make another one…',
};

export const ALL_ADD_MONEY_TEXTS: readonly string[] = [...Object.values(ADD_MONEY_TEXT), ...Object.values(ADD_MONEY_STEP_TEXT), ...Object.values(ADD_MONEY_MESSAGES)];
