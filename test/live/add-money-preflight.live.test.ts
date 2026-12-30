/**
 * Read-only preflight of adding money and Fee Juice (lib/aztec/add-money, fee-juice-deposits.ts), against Ethereum, Aztec Alpha and Shield's service. No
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
import { SPARE_SERVERS, withSpares } from '@/lib/aztec/l1-logs';
import { feePins } from '@/lib/aztec/fee-juice-deposits';
import { appServerRemembers, bridgeAnswers, feeDepositsMatch, feeUseIsAnswered, inProduction, knownDepositsMatch, pastDepositsMatch, portalAnswers, serviceAnswers, spareAnswers } from './add-money-checks';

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
  // The client of the app, as wagmi makes it (config/appkit.tsx, and CaipNetworksUtil.getViemTransport of @reown/appkit-utils): Reown first,
  // then Cloudflare, with viem's 10 seconds for each question. Reown answers by project, and a project may only take calls from its own site.
  const project = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || '47cce4049225582027fdeeecb2868ead';
  const page = { fetchOptions: { headers: { origin: 'https://ledgerchat.org', 'content-type': 'text/plain' } } };
  const app = createPublicClient({ chain: mainnet, transport: fallback([http(`https://rpc.walletconnect.org/v1/?chainId=eip155:1&projectId=${project}`, page), http(process.env.NEXT_PUBLIC_ETH_RPC_URL || 'https://cloudflare-eth.com')]) });
  const old = { block: 26_550_509n, to: '0x043fcce8e29f5fa77ab087082de143870eac2f073a06cc2d5222b6d74f34dd18' };
  /** The spares, counting what they are asked. */
  const counted = () => { const n = { asked: 0 }; return { n, spares: SPARE_SERVERS.map((s) => ({ ...s, getLogs: (q: any) => { n.asked++; return s.getLogs(q); } })) }; };
  it('the Ethereum servers of the app give the old deposits, or nobody could make one', () => {
    const { n, spares } = counted();
    return say(appServerRemembers(withSpares(app, spares), pins, old).then((line) => `${line}. The spares were asked ${n.asked} times`));
  }, 180_000);
  it('and also when its own one refuses every search, as it refuses some: every deposit since the portal is there, from the spares alone', () => {
    const { n, spares } = counted();
    const l1 = withSpares({ ...app, getLogs: async () => { throw new Error('ranges over 100 blocks are not supported on free plan'); } }, spares);
    return say((async () => {
      const began = Date.now();
      const past = await pastDepositsMatch(l1, pins);
      expect(past.seen).toBeGreaterThanOrEqual(11); // those of 2 November to 30 December 2026
      return `with its own one refusing every search: ${past.line}, in ${Date.now() - began} ms; ${await appServerRemembers(l1, pins, old)}. The spares were asked ${n.asked} times`;
    })());
  }, 240_000);
  it.each([...SPARE_SERVERS])('the spare server $url, on its own', (spare) => say(spareAnswers(spare, pins, old)), 180_000);
  it('the bridge on Aztec runs the pinned class and answers a claim', async () => {
    const { createAztecNodeClient } = await import('@aztec-labs/aztec.js/node');
    const node = createAztecNodeClient(process.env.AZTEC_MAINNET_NODE_URL || AZTEC_NETWORKS.mainnet.publicNodeRpc, { maxBatchSize: 3 });
    const info: any = await node.getNodeInfo();
    expect([Number(info.l1ChainId), Number(info.rollupVersion)]).toEqual([pins.l1ChainId, pins.rollupVersion]);
    expect(String(info.l1ContractAddresses.inboxAddress).toLowerCase()).toBe(pins.inbox.toLowerCase());
    await say(bridgeAnswers(node, pins));
    await say(feeUseIsAnswered(node));
  }, 120_000);
  it('the last deposits of Fee Juice carry the message this wallet computes, and its search finds them', () => say(feeDepositsMatch(withSpares(app, SPARE_SERVERS), feePins())), 240_000);
  it('what the app that people have says (it is told, and never fails: on or off is the operator\'s)', () => say(inProduction()), 180_000);
  it('Shield\'s service answers our server', () => say(serviceAnswers(pins)), 60_000);
});
