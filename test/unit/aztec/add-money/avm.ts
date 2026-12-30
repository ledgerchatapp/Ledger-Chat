/**
 * An Aztec in memory for the last step: Aztec's own public virtual machine and state trees (the ones the nodes of the
 * network run), cUSDC's exact contract class, and Aztec's reference token bridge in the place of Shield's, whose code
 * is not published. The code under test asks this node what it asks the real one.
 */
import { createRequire } from 'node:module';
import { AztecAddress, EthAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { loadContractArtifact } from '@aztec-labs/aztec.js/abi';
import { getContractClassFromArtifact, getContractInstanceFromInstantiationParams } from '@aztec-labs/aztec.js/contracts';
import { poseidon2Hash } from '@aztec-labs/foundation/crypto/poseidon';
import { SimulationError } from '@aztec-labs/stdlib/errors';
import { GasFees } from '@aztec-labs/stdlib/gas';
import { BlockHeader, GlobalVariables } from '@aztec-labs/stdlib/tx';
import { BlockNumber } from '@aztec-labs/foundation/branded-types';
import { MerkleTreeId } from '@aztec-labs/stdlib/trees';
import { PublicTxSimulationTester } from '@aztec-labs/simulator/public/fixtures';
import { NativeWorldStateService } from '@aztec-labs/world-state/native';
import { loadStandardsTokenArtifact } from '@/lib/aztec/standards-token';

const require = createRequire(import.meta.url);
export const referenceBridge = require('@aztec-labs/noir-contracts.js/artifacts/token_bridge_contract-TokenBridge');

export async function openAztec() {
  const world = await NativeWorldStateService.tmp();
  // Alpha's own chain and rollup version: both are inside every message from Ethereum.
  const globals: any = GlobalVariables.empty({ chainId: new Fr(1), version: new Fr(2070860440), timestamp: 99_833_000_000n, gasFees: new GasFees(2, 3), blockNumber: BlockNumber(42) });
  const t: any = await PublicTxSimulationTester.create(world, globals);
  const admin = AztecAddress.fromNumberUnsafe(42);
  const run = async (sender: any, address: any, fnName: string, args: any[], isStaticCall = false) => {
    const r = await t.simulateTx(sender, [], [{ address, fnName, args, isStaticCall }]);
    if (!r.revertCode.isOK()) throw new Error(`${fnName} reverted: ${r.findRevertReason()?.revertData?.[0] ?? r.findRevertReason()?.message}`);
    return r;
  };
  const deploy = async (artifact: any, constructorArtifact: string, constructorArgs: any[]) => {
    const cls = await getContractClassFromArtifact(artifact);
    const instance: any = await getContractInstanceFromInstantiationParams(artifact, { constructorArtifact, constructorArgs, salt: new Fr(1n), deployer: admin });
    await t.contractDataSource.addNewContract(artifact, { ...cls, privateFunctions: [], utilityFunctions: [] }, instance);
    await t.insertContractAddressNullifier(instance.address);
    await run(admin, instance.address, constructorArtifact, constructorArgs);
    return instance;
  };
  const tokenArtifact = await loadStandardsTokenArtifact();
  const cusdc = await deploy(tokenArtifact, 'constructor_with_minter', ['Clean USDC', 'cUSDC', 6, admin, AztecAddress.ZERO]);

  /** The bridge for a portal, allowed to mint: Shield does that with a proxy, here the token's minter is written directly. */
  const deployBridge = async (portal: string) => {
    const artifact = loadContractArtifact(referenceBridge);
    const bridge = await deploy(artifact, 'constructor', [cusdc.address, EthAddress.fromString(portal)]);
    const layout = (tokenArtifact as any).storageLayout.minter;
    await t.setPublicStorage(cusdc.address, layout.slot, bridge.address.toField());
    await t.setPublicStorage(cusdc.address, new Fr(layout.slot.toBigInt() + 1n), await poseidon2Hash([bridge.address.toField()]));
    return bridge;
  };

  /** Puts a message of Ethereum in the tree. */
  const deliver = async (key: string) => t.merkleTrees.appendLeaves(MerkleTreeId.L1_TO_L2_MESSAGE_TREE, [Fr.fromHexString(key)]);
  const balance = async (who: any): Promise<bigint> => (await run(who, cusdc.address, 'balance_of_public', [who], true)).getAppLogicReturnValues()[0].values[0].toBigInt();

  const delivered = new Set<string>();
  /** The part of a node that adding money talks to. */
  const node: any = {
    asked: 0,
    getCurrentMinFees: async () => new GasFees(2, 3),
    getBlockData: async () => ({ header: BlockHeader.empty() }),
    getContract: async (a: any) => t.contractDataSource.getContract(a),
    getL1ToL2MessageCheckpoint: async (h: any) => (delivered.has(h.toString()) ? 1 : undefined),
    simulatePublicCalls: async (tx: any) => {
      node.asked++;
      await t.setFeePayerBalance(tx.data.feePayer);
      // Read-only, as on a node: whatever the claim writes is undone.
      await t.merkleTrees.createCheckpoint();
      try {
        // As a node answers over JSON-RPC: the error is written as text and read back.
        const r = await t.getSimulator().simulate(tx, `node/${node.asked}`);
        const why = r.findRevertReason();
        return { revertReason: why ? SimulationError.schema.parse(JSON.parse(JSON.stringify(why))) : undefined, debugLogs: r.logs ?? [], publicReturnValues: r.getAppLogicReturnValues(), gasUsed: r.gasUsed };
      } finally { await t.merkleTrees.revertCheckpoint(); }
    },
  };
  return { node, t, admin, run, deployBridge, deliver: async (key: string) => { delivered.add(Fr.fromHexString(key).toString()); await deliver(key); }, balance, cusdc, tokenClass: cusdc.currentContractClassId.toString(), close: async () => { await t.close(); await world.close(); } };
}
