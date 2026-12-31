/**
 * The questions a real deposit depends on, asked with the wallet's own code and without sending anything.
 * test/live/add-money-preflight.live.test.ts asks the real networks and Shield; test/unit/aztec/add-money/claim.test.ts
 * asks the ones in memory, so that the questions themselves are tested.
 */
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { checkBridge } from '@/lib/aztec/add-money/claim';
import { DEPOSITS_FROM_BLOCK, PORTAL_ABI, depositMessageHash, depositSearch, readPortal } from '@/lib/aztec/add-money/deposit';
import type { ShieldPins } from '@/lib/aztec/add-money/pins';
import { askShield } from '@/lib/aztec/add-money/relay';
import { isSafeNonce } from '@/lib/aztec/add-money/shield-api';
import { FEE_JUICE_PORTAL_ABI, portalLogs } from '@/lib/aztec/fee-juice';
import { FEE_DEPOSITS_FROM_BLOCK, feeMessageHash, feeMessageUsed, feeSearch, type FeePins } from '@/lib/aztec/fee-juice-deposits';
import { SPARE_BLOCKS, askSpare, type SpareServer } from '@/lib/aztec/l1-logs';

/** Shield put its portal on Ethereum on 2 November 2026. */
const PORTAL_SINCE = 26_325_000n;

/** The portal has code, the pinned values, is open, and says what 50 USDC give. */
export async function portalAnswers(l1: any, pins: ShieldPins): Promise<string> {
  const code = await l1.getCode({ address: pins.l1Portal });
  if (!code || code === '0x') throw new Error('no code at the portal');
  const q = await readPortal(l1, pins, 50_000_000n);
  return `portal ${pins.l1Portal}: ${(code.length - 2) / 2} bytes, open, 50 USDC give ${Number(q.net) / 1e6} cUSDC`;
}

/** Each of these events of the portal has the message this wallet computes. */
async function match(pins: ShieldPins, logs: any[]): Promise<void> {
  for (const { args: a, transactionHash } of logs) {
    const mine = await depositMessageHash(pins, { to: a.to, net: BigInt(a.amount), secretHash: a.secretHash, leafIndex: BigInt(a.index) });
    if (mine !== BigInt(a.key)) throw new Error(`the message of ${transactionHash} is not the one computed here`);
  }
}
const ask = (pins: ShieldPins) => ({ address: pins.l1Portal, event: PORTAL_ABI.find((x) => x.type === 'event')!, args: {} });

/** Every public deposit made so far, by anyone, has the message this wallet computes. */
export async function pastDepositsMatch(l1: any, pins: ShieldPins): Promise<{ seen: number; line: string }> {
  const logs = await portalLogs(l1, { ...ask(pins), fromBlock: PORTAL_SINCE });
  await match(pins, logs);
  return { seen: logs.length, line: `public deposits on Ethereum: ${logs.length}, all with the message this wallet computes` };
}

/** What a public node still gives without a token: about a day. */
const RECENT = 7_000n;
/**
 * The same of the deposits in `blocks`, which are known to be there, and of whatever came in the last day. On mainnet nobody gives all
 * of them for free in one go (30 Dec 2026). A node that forgot a known one does not pass: it would say that there are none, and that all are right.
 */
export async function knownDepositsMatch(l1: any, history: any, pins: ShieldPins, blocks: readonly bigint[]): Promise<{ recent: number; line: string }> {
  const known = await Promise.all(blocks.map((b) => history.getLogs({ ...ask(pins), fromBlock: b, toBlock: b })));
  const lost = blocks.filter((_, i) => known[i].length === 0);
  if (lost.length) throw new Error(`no deposit in block ${lost.join(', ')}, and there is one`);
  const now: bigint = await l1.getBlockNumber();
  const recent = await l1.getLogs({ ...ask(pins), fromBlock: now > RECENT ? now - RECENT : 0n, toBlock: now });
  await match(pins, [...known.flat(), ...recent]);
  return { recent: recent.length, line: `public deposits on Ethereum: those of blocks ${blocks.join(', ')} and ${recent.length} in the last ${RECENT} blocks, all with the message this wallet computes` };
}

/**
 * The Ethereum server of the app, asked as the app asks it before every deposit (deposits/search.ts, and with the same patience): the deposits to
 * one account since DEPOSITS_FROM_BLOCK, and once more, which must be quick because it is asked again when the button is pressed. And one that is known to be older, so that "there are none" is not taken from a server that forgot them.
 */
export async function appServerRemembers(l1: any, pins: ShieldPins, known: { block: bigint; to: string }): Promise<string> {
  const old = await l1.getLogs({ ...ask(pins), fromBlock: known.block, toBlock: known.block });
  if (!old.length) throw new Error(`the server of the app gives no deposit in block ${known.block}, and there is one: nobody could deposit`);
  let questions = 0;
  const search = depositSearch({ ...l1, getBlockNumber: () => l1.getBlockNumber({ cacheTime: 0 }), getLogs: (a: any) => { questions++; return l1.getLogs(a); } }, pins, known.to);
  const look = async () => {
    const [from, before] = [Date.now(), questions];
    const logs = await search.read();
    return { logs, said: `${Date.now() - from} ms (${questions - before} questions)` };
  };
  const [first, second] = [await look(), await look()];
  await match(pins, [...old, ...first.logs]);
  if (second.logs.length < first.logs.length) throw new Error('the second look finds fewer deposits than the first');
  return `the Ethereum server of the app remembers block ${known.block}, and gives the deposits of one account since ${DEPOSITS_FROM_BLOCK} (${first.logs.length}) in ${first.said}; and again in ${second.said}`;
}

/**
 * A spare server of Ethereum (lib/aztec/l1-logs.ts), on its own: a page of `origin` may read it, it gives a deposit that is known to be
 * there, and how many of the windows of a whole search it gives, four at once. One that gives less than half of them is to be replaced.
 */
export async function spareAnswers(spare: SpareServer, pins: ShieldPins, known: { block: bigint; to: string }, origin = 'https://ledgerchat.org', fetchImpl: typeof fetch = fetch): Promise<string> {
  const may = await fetchImpl(spare.url, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
  const [who, what] = ['origin', 'headers'].map((h) => may.headers.get(`access-control-allow-${h}`) ?? '');
  if (!may.ok || !['*', origin].includes(who) || !/\*|content-type/i.test(what)) throw new Error(`${spare.url} does not let a page read it (${may.status}, ${who}, ${what})`);
  const question = (from: bigint, to: bigint, args = {}) => askSpare(spare, { ...ask(pins), args, fromBlock: from, toBlock: to }, to).then((logs) => ({ logs, said: '' }), (e: any) => ({ logs: null, said: String(e.details ?? e.shortMessage ?? e.message).slice(0, 80) }));
  let old = await question(known.block - 100n, known.block + 100n, { to: known.to });
  for (let i = 0; !old.logs && i < 3; i++) old = await question(known.block - 100n, known.block + 100n, { to: known.to });
  if (!old.logs?.some((l) => l.blockNumber === known.block)) throw new Error(`${spare.url} gives no deposit in block ${known.block}, and there is one (${old.said || 'it said none'})`);
  await match(pins, old.logs);
  const latest = await spare.getBlockNumber().catch(() => spare.getBlockNumber()).catch(() => spare.getBlockNumber()); // one question of ten may get no answer
  const windows: bigint[] = [];
  for (let a = latest - 20n * SPARE_BLOCKS; a + SPARE_BLOCKS <= latest; a += SPARE_BLOCKS) windows.push(a);
  const got: Awaited<ReturnType<typeof question>>[] = [];
  const began = Date.now();
  for (let i = 0; i < windows.length; i += 4) got.push(...await Promise.all(windows.slice(i, i + 4).map((a) => question(a, a + SPARE_BLOCKS - 1n))));
  const good = got.filter((g) => g.logs).length;
  const line = `${spare.url}: a page may read it; ${good} of ${windows.length} windows in ${Date.now() - began} ms${good < windows.length ? `; the others: ${[...new Set(got.map((g) => g.said).filter(Boolean))].join(', ')}` : ''}`;
  if (good * 2 < windows.length) throw new Error(`${line}. Replace it`);
  return line;
}

/**
 * The last deposits of AZTEC into Fee Juice, by anyone, have the message that the wallet computes: one that does not is neither made nor
 * shown there (fee-juice-deposits.ts), so with another formula everybody's would disappear from the screen. And the search of the wallet,
 * with its own filter and since its own first block, finds the last of them. A day may have none, so it goes back until there are some.
 */
export async function feeDepositsMatch(l1: any, pins: FeePins, since = FEE_DEPOSITS_FROM_BLOCK): Promise<string> {
  const now: bigint = await l1.getBlockNumber();
  let logs: any[] = [];
  let to = now;
  for (let i = 0; i < 12 && !logs.length && to >= since; i++, to -= SPARE_BLOCKS) logs = await l1.getLogs({ address: pins.portal, event: FEE_JUICE_PORTAL_ABI[1], fromBlock: to >= SPARE_BLOCKS ? to - SPARE_BLOCKS + 1n : 0n, toBlock: to });
  if (!logs.length) throw new Error('no deposit of Fee Juice in the last weeks, and there are always some');
  for (const { args: a, transactionHash } of logs) {
    if ((await feeMessageHash(pins, { to: a.to, amount: BigInt(a.amount), secretHash: a.secretHash, leafIndex: BigInt(a.index) })) !== BigInt(a.key)) throw new Error(`the message of ${transactionHash} is not the one computed here`);
  }
  const last = logs[logs.length - 1];
  const began = Date.now();
  const found = await feeSearch(l1, pins, [last.args.to], since).read();
  const took = Date.now() - began;
  if (!found.some((l) => l.transactionHash === last.transactionHash)) throw new Error(`the search of the wallet does not find ${last.transactionHash}, which is there`);
  return `deposits of Fee Juice on Ethereum: the last ${logs.length}, all with the message this wallet computes; the search of one account since ${since} finds its own (${found.length}) in ${took} ms`;
}

/** Aztec says whether a deposit of Fee Juice was used, at both tips of its chain: of one that nobody made, that it was not. */
export async function feeUseIsAnswered(node: any): Promise<string> {
  for (const tip of ['latest', 'proven'] as const) if (await feeMessageUsed(node, Fr.random().toString(), Fr.random().toBigInt(), tip)) throw new Error(`Aztec says that a deposit that nobody made was used (${tip})`);
  return 'Aztec answers whether a deposit of Fee Juice was used, at the latest block and at the proven one';
}

/** Shield's bridge on Aztec runs the pinned class and answers a claim of nothing as Aztec's own message check does. */
export async function bridgeAnswers(node: any, pins: ShieldPins): Promise<string> {
  await checkBridge({ node, pins }, AztecAddress.fromFieldUnsafe(Fr.random()));
  return `bridge ${pins.l2Bridge}: class ${pins.l2BridgeClass}, claim_public answers as expected`;
}

/** Shield's service answers our server: a nonce, and that a question with no sign-in is refused as one. */
export async function serviceAnswers(pins: ShieldPins, fetchImpl?: (url: string, init: RequestInit) => Promise<Response>): Promise<string> {
  const nonce = await askShield(pins, 'nonce', {}, fetchImpl);
  if (nonce?.status !== 200 || !isSafeNonce(nonce.text.trim())) throw new Error(`nonce: ${nonce?.status}`);
  const refused = await askShield(pins, 'passport', { token: 'not-a-sign-in', amount: '1000000' }, fetchImpl);
  if (refused?.status !== 401) throw new Error(`a question with no sign-in was answered ${refused?.status}, not 401`);
  return `${pins.apiUrl}: gives a nonce, and asks for the sign-in`;
}

/**
 * Whether the app that people have says "on", "finish" or neither. NEXT_PUBLIC_ADD_MONEY is written into the code when it is built, so the
 * variables of the server do not tell. It reads the pieces of the page until it finds the one with the switch (lib/aztec/add-money/flag.ts).
 */
export async function inProduction(origin = 'https://ledgerchat.org'): Promise<string> {
  const get = async (path: string) => { const r = await fetch(origin + path); return r.ok ? r.text() : ''; };
  const first = [...new Set([...(await get('/chat')).matchAll(/\/_next\/static\/chunks\/[^"'\\ ]+?\.js/g)].map((m) => m[0]))];
  const runtime = await get(first.find((f) => /\/webpack-/.test(f)) ?? '');
  const name = new Map([...runtime.matchAll(/(\d+):"([^"]+)"/g)].filter((m) => !/^(?:[0-9a-f]{10}|[0-9a-f]{16})$/.test(m[2])).map((m) => [m[1], m[2]]));
  const later = [...runtime.matchAll(/(\d+):"([0-9a-f]{10}|[0-9a-f]{16})"/g)].flatMap(([, id, hash]) => [`/_next/static/chunks/${name.get(id) ?? id}.${hash}.js`, `/_next/static/chunks/${name.get(id) ?? id}-${hash}.js`]);
  const all = [...new Set([...first, ...later])];
  for (let i = 0; i < all.length; i += 12) {
    for (const code of await Promise.all(all.slice(i, i + 12).map(get))) {
      const at = code.indexOf('pins-unverified');
      if (at < 0) continue;
      // The value the build wrote as the default of the first argument: `e="on"`, or `arguments[0]:"on"` once compiled for older browsers.
      const written = [...code.slice(Math.max(0, at - 900), at).matchAll(/(?:arguments\[0\]:|[^=!]=)"(on|finish)"/g)].pop()?.[1];
      return `${origin} says: ${written ?? 'off'}`;
    }
  }
  return `${origin}: the piece with the switch was not found among ${all.length}`;
}
