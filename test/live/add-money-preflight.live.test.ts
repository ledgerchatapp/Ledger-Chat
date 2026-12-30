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
import { appServerRemembers, bridgeAnswers, inProduction, knownDepositsMatch, portalAnswers, serviceAnswers } from './add-money-checks';

const LIVE = process.env.ADD_MONEY_PREFLIGHT === '1';

describe.skipIf(!LIVE)('adding money, on the real networks', () => {
  const pins = shieldPins()!;
  const l1 = createPublicClient({ chain: mainnet, transport: http(process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com') });
  // The node above gives the events of the last day or so and asks for a token for older ones. These keep them.
  const nodes = process.env.ETH_HISTORY_RPC_URL ? [process.env.ETH_HISTORY_RPC_URL] : ['https://rpc.mevblocker.io', 'https://eth.drpc.org', 'https://eth.merkle.io'];
  const history = createPublicClient({ chain: mainnet, transport: fallback(nodes.map((n) => http(n, { timeout: 15_000, retryCount: 0 })), { retryCount: 1 }) });
  const report: string[] = [];
  const say = async (p: Promise<string>) => { report.push(await p.catch((e) => { report.push(`FAILED: ${e.message}${e.cause ? ` (${e.cause.message ?? e.cause})` : ''}`); throw e; })); };
  afterAll(() => {
    const text = [`Read at ${new Date().toISOString()}`, ...report].join('\n');
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Adding money, read-only\n\n${text.split('\n').map((l) => `- ${l}`).join('\n')}\n`);
  });

  it('the portal on Ethereum is the pinned one, open, with the fee we allow', () => say(portalAnswers(l1, pins)), 60_000);
  // The three of test/unit/aztec/add-money/mainnet.test.ts.
  it('its past public deposits carry the message this wallet computes', () => say(knownDepositsMatch(l1, history, pins, [26_528_598n, 26_550_509n, 26_557_400n]).then((r) => r.line)), 180_000);
  // wagmi's client of the app asks Reown (config/appkit.tsx), and gives each question viem's 10 seconds: here it must be the same.
  // It answers by project, and a project may only take calls from its own site.
  it('the Ethereum server of the app gives the old deposits, or nobody could make one', () => {
    const project = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || '47cce4049225582027fdeeecb2868ead';
    const app = createPublicClient({ chain: mainnet, transport: http(`https://rpc.walletconnect.org/v1/?chainId=eip155:1&projectId=${project}`, { fetchOptions: { headers: { origin: 'https://ledgerchat.org' } } }) });
    return say(appServerRemembers(app, pins, { block: 26_550_509n, to: '0x043fcce8e29f5fa77ab087082de143870eac2f073a06cc2d5222b6d74f34dd18' }));
  }, 180_000);
  it('the bridge on Aztec runs the pinned class and answers a claim', async () => {
    const { createAztecNodeClient } = await import('@aztec-labs/aztec.js/node');
    const node = createAztecNodeClient(process.env.AZTEC_MAINNET_NODE_URL || AZTEC_NETWORKS.mainnet.publicNodeRpc, { maxBatchSize: 3 });
    const info: any = await node.getNodeInfo();
    expect([Number(info.l1ChainId), Number(info.rollupVersion)]).toEqual([pins.l1ChainId, pins.rollupVersion]);
    expect(String(info.l1ContractAddresses.inboxAddress).toLowerCase()).toBe(pins.inbox.toLowerCase());
    await say(bridgeAnswers(node, pins));
  }, 120_000);
  it('what the app that people have says (it is told, and never fails: on or off is the operator\'s)', () => say(inProduction()), 180_000);
  it('Shield\'s service answers our server', () => say(serviceAnswers(pins)), 60_000);
});
