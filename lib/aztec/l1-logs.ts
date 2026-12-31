/**
 * lib/aztec/l1-logs.ts: Ethereum's logs, also when the server of the app does not give them.
 *
 * A deposit is found again by its event, and nobody may deposit before the earlier ones were looked for. The app asks Reown
 * (rpc.walletconnect.org), which hands each question to a provider of its own. When its usual one fails it goes to another, whose
 * free plan takes 100 blocks at a time, and the answer is a refusal; the app's second server (cloudflare-eth.com) takes 800. On 30
 * December 2026 it refused 13 of 188 questions, most of them in a row, and one refusal was enough to stop a deposit.
 *
 * So a question that the app's server refuses, or leaves unanswered for SILENT_MS, goes to a spare one, then to the next, and then round
 * again. The spares are public, of three other companies, and were chosen by measuring forty (docs/audit/
 * VERIFICATION_2026-12-30_BUSCAR_DEPOSITOS.md). What they may not do:
 *
 *   - Know whose deposits are looked for. They are asked for everybody's, and the person's are picked out here.
 *   - Say "there are none" because they forgot the old blocks, lost them, or are behind. Every question to them also asks for something
 *     that is always there (WITNESS), and an answer without it is no answer; and they must be at the last block asked for.
 *   - Be believed. As with the app's own server, a deposit counts when it hashes to its message (add-money/deposit.ts).
 */
import { AZTEC_NETWORKS } from './sequencer/networks';

export interface LogQuery { address: string; event: unknown; args?: Record<string, unknown>; fromBlock: bigint; toBlock?: bigint }
export interface LogServer { getLogs(q: any): Promise<any[]>; getBlockNumber(): Promise<bigint> }
export interface SpareServer extends LogServer { readonly url: string }

/** The most that a spare is asked for at once, as in every search of deposits. Nobody gives more than 10,000 blocks for free. */
export const SPARE_BLOCKS = 9_000n;
/** The slowest answer of the app's server was 2 seconds. On a slow phone it may be later: it still counts, if it comes first. */
export const SILENT_MS = 5_000;
/** How long before all of them are asked again: a provider that fails is most often back at once. */
export const PAUSES_MS = [500, 2_000];
/** No other round after this long: the screen asks again by itself, and goes on from where this one was (deposits/search.ts). */
export const GIVE_UP_MS = 20_000;

/**
 * What Aztec pays out on Ethereum for its epochs: between 2 November and 30 December 2026, from 18 to 71 times in every SPARE_BLOCKS.
 * The address changes with Aztec's version. Until the new one has a history, the spares are not believed, and only the app's server is left.
 */
export const WITNESS = {
  address: AZTEC_NETWORKS.mainnet.l1.feeJuicePortal,
  event: { type: 'event', name: 'FeesDistributed', inputs: [{ name: 'to', type: 'address', indexed: true }, { name: 'value', type: 'uint256', indexed: false }] },
} as const;

const list = (logs: unknown): any[] => { if (!Array.isArray(logs)) throw new TypeError('not a list of logs'); return logs; };
const flat = (v: unknown): string => String(v).toLowerCase();

/** The first answer. The next one is asked when the one before fails or is silent; when all fail, the error is that of the first. */
export function firstAnswer<T>(asks: ReadonlyArray<() => Promise<T>>, silentMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const errors: unknown[] = [];
    let [started, failed, over] = [0, 0, false];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (say: () => void) => { over = true; clearTimeout(timer); say(); };
    const next = () => {
      clearTimeout(timer);
      if (over || started === asks.length) return;
      const i = started++;
      timer = setTimeout(next, silentMs);
      Promise.resolve().then(asks[i]).then((answer) => end(() => resolve(answer)), (e: unknown) => {
        errors[i] = e;
        if (++failed === asks.length) end(() => reject(errors[0]));
        else next();
      });
    };
    next();
  });
}

/** What the filter of `q` lets through: its event (the witness may be another one of the same contract), and for each indexed argument that it names, one value or any of several. */
const wanted = (q: LogQuery) => (log: any): boolean =>
  flat(log.address) === flat(q.address) && (log.eventName ?? (q.event as any)?.name) === (q.event as any)?.name && log.blockNumber >= q.fromBlock &&
  Object.entries(q.args ?? {}).every(([name, v]) => v === undefined || v === null || (Array.isArray(v) ? v : [v]).some((x) => flat(x) === flat(log.args?.[name])));

/** A spare server's answer to `q`, which ends at block `to`. */
export async function askSpare(spare: LogServer, q: LogQuery, to: bigint): Promise<any[]> {
  if (BigInt(await spare.getBlockNumber()) < to) throw new Error('this server is behind');
  // Always as many blocks, whatever was asked for: with fewer, the witness might not have been there. No end stays no end: a block may have come since.
  const logs = list(await spare.getLogs({ address: [q.address, WITNESS.address], events: [q.event, WITNESS.event], fromBlock: to - SPARE_BLOCKS + 1n, ...(q.toBlock === undefined ? {} : { toBlock: q.toBlock }) }));
  if (!logs.some((l) => flat(l?.address) === flat(WITNESS.address))) throw new Error('this server does not have those blocks');
  return logs.filter(wanted(q));
}

export interface Patience { silentMs?: number; pausesMs?: readonly number[]; now?: () => number }

/**
 * `l1`, whose getLogs goes on to the spare servers when it has to. Everything else of it stays as it is. The open wallet lends the
 * spares (wallet/client.ts), so every screen that looks for deposits has them, and a test has only its own.
 */
export function withSpares<T extends LogServer>(l1: T, spares: readonly LogServer[], o: Patience = {}): T {
  if (spares.length === 0) return l1;
  const { silentMs = SILENT_MS, pausesMs = PAUSES_MS, now = Date.now } = o;
  const getLogs = async (q: LogQuery): Promise<any[]> => {
    const to = q.toBlock ?? BigInt(await l1.getBlockNumber());
    // A longer question is for the app's server alone, once. Whoever asks it goes on in windows.
    if (to - q.fromBlock >= SPARE_BLOCKS) return l1.getLogs(q);
    const asks = [async () => list(await l1.getLogs(q)), ...spares.map((s) => () => askSpare(s, q, to))];
    const began = now();
    for (let round = 0; ; round++) {
      try {
        return await firstAnswer(asks, silentMs);
      } catch (e) {
        if (round >= pausesMs.length || now() - began > GIVE_UP_MS) throw e;
        await new Promise((r) => { setTimeout(r, pausesMs[round]); });
      }
    }
  };
  return { ...l1, getLogs, getBlockNumber: () => l1.getBlockNumber() };
}

/** Connects when it is asked for the first time. Eight seconds for each question and no second try: the next server is asked instead. */
function publicServer(url: string): SpareServer {
  let client: Promise<LogServer> | null = null;
  const connect = async (): Promise<LogServer> => {
    const [{ createPublicClient, http }, { mainnet }] = await Promise.all([import(/* webpackExports: ["createPublicClient", "http"] */ 'viem'), import(/* webpackExports: ["mainnet"] */ 'viem/chains')]);
    const c = createPublicClient({ chain: mainnet, transport: http(url, { timeout: 8_000, retryCount: 0 }) });
    return { getLogs: (q) => c.getLogs(q), getBlockNumber: () => c.getBlockNumber({ cacheTime: 0 }) };
  };
  const server = () => (client ??= connect().catch((e) => { client = null; throw e; }));
  return { url, getLogs: async (q) => (await server()).getLogs(q), getBlockNumber: async () => (await server()).getBlockNumber() };
}

/** In the order in which they are asked: of 40 windows with their witness, they gave 40, 39 and 36, in about half a second each. */
export const SPARE_SERVERS: readonly SpareServer[] = ['https://public-eth.nownodes.io', 'https://eth.api.pocket.network', 'https://rpc.mevblocker.io'].map(publicServer);
