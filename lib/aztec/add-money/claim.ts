/**
 * lib/aztec/add-money/claim.ts: the last step, on Aztec. Shield's bridge opens the message with its secret and mints
 * the cUSDC to this account, and in the same transaction the token moves it from the public to the private balance.
 * Both happen or neither does.
 *
 * The artifact of Shield's bridge is not published, so this wallet cannot run its private functions
 * (claim_private). `claim_public` runs on the network, and calling it needs only its signature, below. What that
 * means for privacy: the account and the amount of this deposit are public, on Ethereum and on Aztec. What is spent
 * afterwards is private.
 *
 * Before any money moves, `checkBridge` asks the node to run a claim that must fail, of a message that does not
 * exist, and accepts one answer only: the assertion of Aztec's own message check. A bridge with other code, other
 * arguments, a pause or no such function answers something else, and nothing is deposited.
 */
import { AddMoneyError } from './errors';
import type { ShieldPins } from './pins';

/** claim_public((Field),u128,Field,Field), as in Aztec's reference token bridge and Shield's SDK. */
export const CLAIM_SELECTOR = '0xf858ba0c';
/** Selectors of the two assertions of aztec-nr's public message check (test: equal to the reference artifact's). */
export const MESSAGE_ABSENT = 16882345102269044371n;
export const MESSAGE_CLAIMED = 15130664124905246775n;
/**
 * Gas set aside for the last step, for the check that the account can pay it. The claim alone used 1.18M L2 gas on
 * Aztec's own virtual machine (claim.test.ts); moving it to the private balance, Shield's extra contract and the
 * wallet's 25% margin come on top. The transaction itself is priced by its own simulation, not by this.
 */
export const CLAIM_GAS = { l2Gas: 3_000_000, daGas: 50_000 } as const;

const FIELD = { kind: 'field' } as const;
const CLAIM_ABI = {
  name: 'claim_public', functionType: 'public', isOnlySelf: false, isStatic: false, isInitializer: false,
  parameters: [
    { name: 'to', type: { kind: 'struct', path: 'aztec::protocol_types::address::aztec_address::AztecAddress', fields: [{ name: 'inner', type: FIELD }] }, visibility: 'private' },
    { name: 'amount', type: { kind: 'integer', sign: 'unsigned', width: 128 }, visibility: 'private' },
    { name: 'secret', type: FIELD, visibility: 'private' },
    { name: 'message_leaf_index', type: FIELD, visibility: 'private' },
  ],
  returnTypes: [], errorTypes: {},
};

export interface Claim {
  to: any;
  amount: bigint;
  secret: bigint;
  leafIndex: bigint;
}

/** The call to Shield's bridge, for a transaction of `wallet`. */
export async function claimInteraction(wallet: any, pins: Pick<ShieldPins, 'l2Bridge'>, c: Claim): Promise<any> {
  const [{ ContractFunctionInteraction }, { AztecAddress }, { Fr }] = await Promise.all([import('@aztec-labs/aztec.js/contracts'), import('@aztec-labs/aztec.js/addresses'), import('@aztec-labs/aztec.js/fields')]);
  return new ContractFunctionInteraction(wallet, AztecAddress.fromStringUnsafe(pins.l2Bridge), CLAIM_ABI as never, [c.to, c.amount, new Fr(c.secret), new Fr(c.leafIndex)]);
}

/** claimable: the bridge would pay now. absent: Aztec does not hold this message. claimed: it was paid already. refused: anything else. */
export type ClaimOutcome = 'claimable' | 'absent' | 'claimed' | 'refused';

export interface NodeContext {
  node: any;
  pins: Pick<ShieldPins, 'l2Bridge' | 'l2BridgeClass' | 'l1ChainId' | 'rollupVersion'>;
}

/** Asks the node to run the claim, without sending anything. Throws when the node cannot say. */
export async function claimOutcome({ node, pins }: NodeContext, c: Claim): Promise<ClaimOutcome> {
  const [{ simulateViaNode }, { Gas, GasFees, GasSettings }, { SimulationError }, { Fr }] = await Promise.all([
    import('@aztec-labs/wallet-sdk/base-wallet'), import('@aztec-labs/stdlib/gas'), import('@aztec-labs/stdlib/errors'), import('@aztec-labs/aztec.js/fields'),
  ]);
  const call = await (await claimInteraction(null, pins, c)).getFunctionCall();
  if (call.selector.toString() !== CLAIM_SELECTOR) throw new Error('claim_public has another selector in this build');
  const [fees, latest] = await Promise.all([node.getCurrentMinFees(), node.getBlockData('latest')]);
  const gas = GasSettings.from({ gasLimits: Gas.from(CLAIM_GAS), teardownGasLimits: Gas.empty(), maxFeesPerGas: fees.mul(2), maxPriorityFeesPerGas: GasFees.empty() });
  try {
    await simulateViaNode(node, [call], c.to, { chainId: new Fr(pins.l1ChainId), version: new Fr(pins.rollupVersion) }, gas, latest.header, true, () => Promise.resolve(undefined));
    return 'claimable';
  } catch (e) {
    if (!(e instanceof SimulationError)) throw e;
    const why = (e as unknown as { revertData?: Array<{ toBigInt(): bigint }> }).revertData?.[0]?.toBigInt();
    return why === MESSAGE_ABSENT ? 'absent' : why === MESSAGE_CLAIMED ? 'claimed' : 'refused';
  }
}

/** Shield's bridge runs the pinned code now, and a claim of nothing fails exactly as Aztec's message check fails. */
export async function checkBridge(ctx: NodeContext, me: any): Promise<void> {
  let current: unknown;
  let outcome: ClaimOutcome;
  try {
    const [{ AztecAddress }, { Fr }] = await Promise.all([import('@aztec-labs/aztec.js/addresses'), import('@aztec-labs/aztec.js/fields')]);
    const instance = await ctx.node.getContract(AztecAddress.fromStringUnsafe(ctx.pins.l2Bridge));
    current = instance?.currentContractClassId;
    if (String(current).toLowerCase() !== ctx.pins.l2BridgeClass.toLowerCase()) throw new AddMoneyError('bridge');
    outcome = await claimOutcome(ctx, { to: me, amount: 1n, secret: Fr.random().toBigInt(), leafIndex: 0n });
  } catch (e) {
    throw e instanceof AddMoneyError ? e : new AddMoneyError('probe', e);
  }
  if (outcome !== 'absent') throw new AddMoneyError('probe');
}

/** Whether Aztec holds the message of a deposit yet: in the tree, not only announced by Ethereum. */
export async function messageArrived(node: any, messageHash: string): Promise<boolean> {
  const [{ isL1ToL2MessageReady }, { Fr }] = await Promise.all([import('@aztec-labs/aztec.js/messaging'), import('@aztec-labs/aztec.js/fields')]);
  return isL1ToL2MessageReady(node, Fr.fromHexString(messageHash));
}
