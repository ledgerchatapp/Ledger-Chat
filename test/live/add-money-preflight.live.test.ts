/**
 * Read-only preflight of adding money (lib/aztec/add-money), against Ethereum, Aztec Alpha and Shield's service. No
 * keys, no signature, no transaction. Skipped unless ADD_MONEY_PREFLIGHT=1; the workflow
 * .github/workflows/add-money-preflight.yml runs it. If every line passes, a person may set
 * shield.pins.verifiedOnChain in deployments/aztec-mainnet.json, with the run as evidence.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createPublicClient, fallback, http } from 'viem';
import { mainnet } from 'viem/chains';
import { shieldPins } from '@/lib/aztec/add-money/pins';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { bridgeAnswers, pastDepositsMatch, portalAnswers, serviceAnswers } from './add-money-checks';

const LIVE = process.env.ADD_MONEY_PREFLIGHT === '1';

describe.skipIf(!LIVE)('adding money, on the real networks', () => {
  const pins = shieldPins()!;
  const l1 = createPublicClient({ chain: mainnet, transport: http(process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com') });
  // The node above gives the events of the last day or so and asks for a token for older ones, and the first deposit is of November.
  // These two keep them. Neither gives all of it at once: `portalLogs` asks again in windows, and what one refuses the other is asked for.
  const nodes = process.env.ETH_HISTORY_RPC_URL ? [process.env.ETH_HISTORY_RPC_URL] : ['https://eth.drpc.org', 'https://rpc.mevblocker.io'];
  const history = createPublicClient({ chain: mainnet, transport: fallback(nodes.map((n) => http(n, { timeout: 20_000, retryCount: 1 })), { retryCount: 2 }) });
  const report: string[] = [];
  const say = async (p: Promise<string>) => { report.push(await p.catch((e) => { report.push(`FAILED: ${e.message}${e.cause ? ` (${e.cause.message ?? e.cause})` : ''}`); throw e; })); };
  afterAll(() => {
    const text = [`Read at ${new Date().toISOString()}`, ...report].join('\n');
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Adding money, read-only\n\n${text.split('\n').map((l) => `- ${l}`).join('\n')}\n`);
  });

  it('the portal on Ethereum is the pinned one, open, with the fee we allow', () => say(portalAnswers(l1, pins)), 60_000);
  it('its past public deposits carry the message this wallet computes', () => say(pastDepositsMatch(history, pins).then((r) => {
    // Three are written down in test/unit/aztec/add-money/mainnet.test.ts. A node that forgot them would say that there are none, and that all are right.
    if (r.seen < 3) throw new Error(`only ${r.seen} deposits seen: this node does not keep the old ones`);
    return r.line;
  })), 180_000);
  it('the bridge on Aztec runs the pinned class and answers a claim', async () => {
    const { createAztecNodeClient } = await import('@aztec-labs/aztec.js/node');
    const node = createAztecNodeClient(process.env.AZTEC_MAINNET_NODE_URL || AZTEC_NETWORKS.mainnet.publicNodeRpc, { maxBatchSize: 3 });
    const info: any = await node.getNodeInfo();
    expect([Number(info.l1ChainId), Number(info.rollupVersion)]).toEqual([pins.l1ChainId, pins.rollupVersion]);
    expect(String(info.l1ContractAddresses.inboxAddress).toLowerCase()).toBe(pins.inbox.toLowerCase());
    await say(bridgeAnswers(node, pins));
  }, 120_000);
  it('Shield\'s service answers our server', () => say(serviceAnswers(pins)), 60_000);
});
