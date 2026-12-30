/**
 * lib/aztec/add-money/search.ts: the deposits to one account in Ethereum's logs, asked for again and again without starting over.
 *
 * It is a long question: every block since DEPOSITS_FROM_BLOCK, more of them each day. On 30 December 2026 the Ethereum server of the
 * app needed 20 questions and 12 seconds, and it is asked when the screen opens, before every deposit, and while one is on its way. So:
 *
 *   - All at once first; when the server refuses, or takes its time, in windows of WINDOW blocks, the oldest first.
 *   - What was read stays read: a connection lost halfway goes on from there, and the next search asks for the last blocks only.
 *   - One at a time. Whoever asks meanwhile waits for it and then looks at the last blocks, so nobody gets an old answer.
 *   - Every hour it starts from the beginning: a server that forgot its old logs and said "none" must not be believed for ever.
 */
import { AddMoneyError } from './errors';
import { answered } from './patience';

/** Most servers refuse more than 10,000 blocks in one question. */
export const WINDOW = 9_000n;
/** How long the whole range may take before it is asked in windows. The client of the app gives each question 10 seconds, four times. */
export const WHOLE_MS = 6_000;
/** Blocks that are asked for again each time, an hour of them: Ethereum may undo the last ones, and servers of one RPC are some apart. */
export const AGAIN_BLOCKS = 300n;
/** After this long, everything again. */
export const FROM_THE_START_MS = 3_600_000;
const AT_ONCE = 4;

export interface LogServer { getLogs(a: any): Promise<any[]>; getBlockNumber(): Promise<bigint> }

export class DepositSearch {
  private logs: any[] = [];
  /** Every block before this one has been read. */
  private next: bigint;
  private began: number | null = null;
  private inWindows = false;
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly l1: LogServer, private readonly query: { address: string; event: unknown; args: unknown }, private readonly start: bigint, private readonly now: () => number = Date.now) {
    this.next = start;
  }

  /** Every deposit there is now. */
  read(): Promise<any[]> {
    const mine = this.last.then(() => this.go(), () => this.go());
    this.last = mine.catch(() => {});
    return mine;
  }

  private async go(): Promise<any[]> {
    const now = this.now();
    if (this.began === null || now < this.began || now - this.began > FROM_THE_START_MS) {
      this.logs = [];
      this.next = this.start;
      this.began = now;
    }
    const latest = BigInt(await this.l1.getBlockNumber());
    if (latest + AGAIN_BLOCKS < this.next) throw new AddMoneyError('search'); // an hour behind what another server of it said
    const from = this.next - AGAIN_BLOCKS > this.start ? this.next - AGAIN_BLOCKS : this.start;
    if (latest - from < WINDOW) {
      this.took(from, await this.ask(from), latest);
      return this.logs;
    }
    if (!this.inWindows) {
      const all = await answered(this.ask(from), WHOLE_MS, 'search').catch(() => null);
      if (all) {
        this.took(from, all, latest);
        return this.logs;
      }
    }
    for (let at = from; at <= latest;) {
      const windows = Array.from({ length: AT_ONCE }, (_, i) => at + BigInt(i) * WINDOW).filter((a) => a <= latest);
      const end = (a: bigint) => a + WINDOW - 1n;
      // The last window has no end: a deposit in a block that came after the question is there too.
      const got = await Promise.allSettled(windows.map((a) => this.ask(a, end(a) < latest ? end(a) : undefined)));
      // Each one that was read stays read, up to the first that was not: what comes after a gap would hide it.
      for (const [i, a] of windows.entries()) {
        const r = got[i];
        if (r.status === 'rejected') throw r.reason;
        this.took(a, r.value, end(a) < latest ? end(a) : latest);
      }
      at = end(windows[windows.length - 1]) + 1n;
    }
    this.inWindows = true; // this server gives them so: the whole range is not asked for again on this page
    return this.logs;
  }

  private ask(fromBlock: bigint, toBlock?: bigint): Promise<any[]> {
    return this.l1.getLogs({ ...this.query, fromBlock, ...(toBlock === undefined ? {} : { toBlock }) });
  }

  /** What was read from `from` on takes the place of what there was. One with no block is not kept: it is found again each time, or not. */
  private took(from: bigint, logs: any[], to: bigint): void {
    this.logs = [...this.logs.filter((l) => typeof l?.blockNumber === 'bigint' && l.blockNumber < from), ...logs];
    this.next = to + 1n;
  }
}
