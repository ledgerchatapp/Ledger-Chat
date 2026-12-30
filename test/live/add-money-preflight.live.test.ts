/** PROBE, never to be merged: why the message of a real Fee Juice deposit is not the one computed here. Read-only. */
import { expect, it } from 'vitest';
import fs from 'node:fs';
import { createPublicClient, encodeFunctionData, fallback, http, keccak256, sha256, decodeEventLog } from 'viem';
import { mainnet } from 'viem/chains';
import { FEE_JUICE_PORTAL_ABI } from '@/lib/aztec/fee-juice';
import { feeMessageHash, feePins } from '@/lib/aztec/fee-juice-deposits';
import { SPARE_SERVERS } from '@/lib/aztec/l1-logs';
import { L1Actor, L1ToL2Message, L2Actor } from '@aztec-labs/aztec.js/messaging';
import { AztecAddress, EthAddress } from '@aztec-labs/aztec.js/addresses';
import { ProtocolContractAddress } from '@aztec-labs/aztec.js/protocol';
import { Fr } from '@aztec-labs/aztec.js/fields';

it.skipIf(process.env.ADD_MONEY_PREFLIGHT !== '1')('probe', async () => {
  const l1 = createPublicClient({ chain: mainnet, transport: fallback([http('https://ethereum-rpc.publicnode.com'), ...SPARE_SERVERS.map((s) => http(s.url))]) }) as any;
  const pins = feePins();
  const say = (...x: unknown[]) => console.log('PROBE', ...x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v, (_, y) => (typeof y === 'bigint' ? String(y) : y)))));
  say('pins', pins, 'FeeJuice L2', ProtocolContractAddress.FeeJuice.toString());
  for (const name of ['VERSION', 'ROLLUP', 'INBOX', 'UNDERLYING']) {
    const out = name === 'VERSION' ? 'uint256' : 'address';
    say(name, await l1.readContract({ address: pins.portal, abi: [{ type: 'function', name, stateMutability: 'view', inputs: [], outputs: [{ type: out }] }], functionName: name }).catch((e: any) => `ERR ${e.shortMessage}`));
  }
  const code: string = await l1.getCode({ address: pins.portal });
  const art = JSON.parse(fs.readFileSync('node_modules/@aztec-foundation/l1-artifacts/l1-contracts/out/FeeJuicePortal.sol/FeeJuicePortal.json', 'utf8'));
  let mine: string = art.deployedBytecode.object, there = code;
  for (const refs of Object.values(art.deployedBytecode.immutableReferences ?? {}) as any[]) for (const r of refs) { const a = 2 + r.start * 2, b = a + r.length * 2; mine = mine.slice(0, a) + '0'.repeat(b - a) + mine.slice(b); there = there.slice(0, a) + '0'.repeat(b - a) + there.slice(b); }
  say('code', { bytes: (code.length - 2) / 2, artifact: (mine.length - 2) / 2, same: keccak256(mine as any) === keccak256(there as any), sameWithoutMetadata: mine.slice(0, -106) === there.slice(0, -106) });
  const now: bigint = await l1.getBlockNumber();
  let logs: any[] = [];
  for (let to = now, i = 0; i < 8 && logs.length < 4; i++, to -= 9000n) logs = [...await l1.getLogs({ address: pins.portal, event: FEE_JUICE_PORTAL_ABI[1], fromBlock: to - 8999n, toBlock: to }).catch((e: any) => { say('logs', e.shortMessage); return []; }), ...logs];
  say('deposits', logs.length);
  for (const l of logs.slice(-4)) {
    const a = l.args;
    say('deposit', l.transactionHash, l.blockNumber, a);
    say('raw', l.topics, l.data);
    const receipt = await l1.getTransactionReceipt({ hash: l.transactionHash });
    say('all logs', receipt.logs.map((x: any) => ({ address: x.address, topics: x.topics, data: x.data })));
    const tx = await l1.getTransaction({ hash: l.transactionHash });
    say('to', tx.to, 'input', tx.input.slice(0, 400));
    say('ours', '0x' + (await feeMessageHash(pins, { to: a.to, amount: a.amount, secretHash: a.secretHash, leafIndex: a.index })).toString(16).padStart(64, '0'));
    for (const sig of ['claim', 'mint_to_public', 'mint_public']) for (let who = 1n; who <= 12n; who++) for (const version of [pins.rollupVersion, 0, 1]) {
      const text = encodeFunctionData({ abi: [{ type: 'function', name: sig, stateMutability: 'nonpayable', inputs: [{ type: 'bytes32' }, { type: 'uint256' }], outputs: [] }], args: [a.to, a.amount] } as any);
      const content = Fr.fromHexString(`0x00${sha256(text).slice(2, 64)}`);
      const h = new L1ToL2Message(new L1Actor(EthAddress.fromString(pins.portal), 1), new L2Actor(AztecAddress.fromFieldUnsafe(new Fr(who)), version), content, Fr.fromHexString(a.secretHash), new Fr(a.index)).hash().toBigInt();
      if (h === BigInt(a.key)) say('MATCH', { sig, who, version });
    }
  }
  expect(logs.length).toBeGreaterThan(0);
}, 300_000);
