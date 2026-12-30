/**
 * lib/aztec/add-money/wallet.ts: adding money to the open private wallet, start to finish: what a deposit would give,
 * the deposit, what is on its way, and the last step. lib/aztec/wallet/client.ts hands over what it needs
 * (AddMoneyHost) only when flag.ts allows it, and never the account's keys.
 */
import { CLAIM_GAS, checkBridge, claimInteraction, claimOutcome, messageArrived } from './claim';
import { depositSearch, depositStore, findDeposits, isDust, isOpen, mayStart, numbered, readPortal, runDeposit, settleDeposit, type AddMoneyStep, type DepositEntry, type DepositL1, type DepositStore, type DepositWallet, type Quote } from './deposit';
import { AddMoneyError } from './errors';
import { ASK_MS, ago, alone, answered, inWords, lost, shortOfJuice, unknownTransaction } from './patience';
import type { ShieldPins } from './pins';
import { withSpares, type LogServer } from '../l1-logs';
import type { DepositSearch } from './search';
import { ShieldApi, deadlineOf, hasTime, type DepositPermission, type ShieldSigner } from './shield-api';

/** What the open wallet lends. */
export interface AddMoneyHost {
  wallet: any;
  node: any;
  me: any;
  pins: ShieldPins;
  /** Who is asked for the earlier deposits when the app's own server of Ethereum refuses (l1-logs.ts). */
  spares: readonly LogServer[];
  /** Secret number i of this account's deposits (deposit.ts depositSecret): derived again on any device. */
  secret: (index: number) => Promise<bigint>;
  /** False: only deposits already on their way can be finished (flag.ts). */
  newDeposits: boolean;
  /** A fresh reading of the cUSDC this account holds, public and private. */
  held: () => Promise<bigint>;
  /** New value is allowed (exits-only mode, closed beta) and the network is still the pinned one; throws in words. */
  assertCanDeposit: () => Promise<void>;
  /** The same, without asking whether new value is allowed: money already on its way can always be finished. */
  assertCanClaim: () => Promise<void>;
  /** This account's Fee Juice covers a transaction with these gas limits. */
  canPay: (gas: { l2Gas: number; daGas: number }) => Promise<boolean>;
  /** Claims and moves to the private balance, in one transaction. The fee may be paid by this account: the deposit names it already. */
  claimAndShield: (units: bigint, claim: any) => Promise<{ txHash?: string } | null | undefined>;
}

/** After this device sent the last step without an answer, how long before it may send it again. */
export const CLAIM_AGAIN_MS = 10 * 60_000;
/** While a deposit is on its way to Aztec, how often Ethereum is asked again whether it is still the same one. */
export const SEARCH_AGAIN_MS = 5 * 60_000;
/** The same, while a deposit has just been asked for and Ethereum may show it at any moment. */
export const SEARCH_SOON_MS = 30_000;
/** How long Aztec has to say whether a deposit arrived. The list is waiting for it, and it is asked again in a moment. */
export const ARRIVED_MS = 15_000;
/** A deposit that Ethereum has not mined in a day, or that it says it does not know any more, is given up. If it appears, it is back. */
export const SENT_MS = 24 * 3_600_000;
/** One that was not made in the end is shown this long: what was "on its way" does not vanish without a word. */
export const FAILED_MS = 7 * SENT_MS;
/** Servers of one RPC may be some blocks apart: that a transaction was replaced has to be true for this long. */
export const REPLACED_MS = 60_000;

/** A deposit as the screen shows it. */
export type DepositView = DepositEntry & {
  /** waiting: Ethereum. crossing: on its way to Aztec. ready: the last step can be done. sending: it was just sent. done. failed: not made in the end (why). */
  phase: 'waiting' | 'crossing' | 'ready' | 'sending' | 'done' | 'failed';
};

export class AddMoneyWallet {
  private readonly record: DepositStore;
  private readonly api: ShieldApi;
  private readonly search: DepositSearch;
  private searchedAt: number | null = null;

  constructor(private readonly host: AddMoneyHost, private readonly l1: DepositL1, storage: Pick<Storage, 'getItem' | 'setItem'>, api?: ShieldApi, private readonly now: () => number = Date.now) {
    this.record = depositStore(storage, host.me.toString());
    this.search = depositSearch(withSpares(l1, host.spares), host.pins, host.me.toString(), now);
    this.api = api ?? new ShieldApi();
  }

  /** This account's Aztec address. */
  get account(): string {
    return this.host.me.toString();
  }

  private find() {
    return { l1: this.l1, pins: this.host.pins, me: this.account, secret: this.host.secret, store: this.record, now: this.now, search: this.search };
  }

  get takesDeposits(): boolean {
    return this.host.newDeposits;
  }

  /** What a deposit of `amount` gives, from the portal itself. */
  quote(amount: bigint): Promise<Quote> {
    return readPortal(this.l1, this.host.pins, amount).catch((e: unknown) => { throw inWords(e); });
  }

  /** Makes the list of this device again when it cannot be read. The next look finds on Ethereum what is missing. */
  async rebuild(): Promise<void> {
    this.record.rebuild();
    this.searchedAt = null;
  }

  /**
   * Shield gives one authorization at a time and holds back the next one for half an hour. One that was not used (a no in the
   * wallet, a lost connection) serves the next try for that amount or less, for as long as it has time. Only in memory.
   */
  private unused: { for: string; upTo: bigint; permission: DepositPermission } | null = null;
  private async permission(who: ShieldSigner, amount: bigint, chainSeconds: () => Promise<bigint>): Promise<DepositPermission> {
    const key = `${who.l1Address}:${who.l2Address}:${who.chainId}`.toLowerCase();
    const u = this.unused;
    if (u?.for === key && u.upTo >= amount && hasTime(deadlineOf(u.permission), await chainSeconds())) return u.permission;
    this.unused = null;
    const permission = await this.api.permission(who, amount, chainSeconds);
    this.unused = { for: key, upTo: (permission.passport.signature === '0x' ? permission.cleanHands : permission.passport).maxAmount, permission };
    return permission;
  }

  held(): Promise<bigint> {
    return this.host.held();
  }

  async deposit(o: { amount: bigint; shown: bigint; wallet: DepositWallet & { signMessage: (m: string) => Promise<string> }; origin: string; onStep?: (s: AddMoneyStep, l1TxHash?: string, id?: string) => void }): Promise<DepositEntry> {
    const { host } = this;
    if (!host.newDeposits) throw new AddMoneyError('paused');
    mayStart(this.record, this.now());
    const who = { l1Address: o.wallet.account, l2Address: this.account, origin: o.origin, chainId: host.pins.l1ChainId, signMessage: o.wallet.signMessage };
    return runDeposit({
      ...this.find(),
      wallet: o.wallet,
      held: await answered(host.held(), ASK_MS, 'network').catch((e: unknown) => { throw inWords(e); }),
      assertAllowed: host.assertCanDeposit,
      checkBridge: () => checkBridge(host, host.me),
      canPayClaim: () => this.canPayClaim(),
      permission: (amount, chainSeconds) => this.permission(who, amount, chainSeconds),
      permissionSpent: () => { this.unused = null; },
      onStep: o.onStep,
    }, o.amount, o.shown);
  }

  async canPayClaim(): Promise<boolean> {
    return this.host.canPay(CLAIM_GAS);
  }

  /** Every deposit of this account that matters now, newest first, with where its money is. */
  async deposits(): Promise<DepositView[]> {
    const now = this.now();
    let refused: unknown = null;
    let onEthereum: Set<string> | null = null;
    const before = this.record.list();
    const since = this.searchedAt === null ? Infinity : ago(this.searchedAt, now);
    const soon = before.some((e) => e.state === 'sent' || (e.state === 'started' && isOpen(e, now)));
    if (since === Infinity || (soon && since >= SEARCH_SOON_MS) || (since > SEARCH_AGAIN_MS && before.some((e) => e.state === 'mined' || e.state === 'started'))) {
      // A server that keeps no old logs refuses the search. The deposits this device knows go on all the same.
      await findDeposits(this.find()).then((r) => { this.searchedAt = now; onEthereum = r.messages; }, (e) => { refused = e ?? new Error('search'); });
    }
    for (const e of this.record.list()) {
      if (e.state === 'sent') {
        await this.lookAt(e, now, refused !== null, onEthereum !== null);
      } else if (e.state === 'started') {
        // Nobody ever said that it was sent, and in a day Ethereum has not shown it.
        if (onEthereum && ago(e.updatedAt, now) > SENT_MS) this.record.move(e.id, ['started'], { state: 'failed' });
      } else if (e.state === 'mined') {
        const there = await this.arrived(e);
        if (there) {
          if ((await this.outcome(e, ARRIVED_MS)) === 'claimed') this.record.move(e.id, ['mined'], { state: 'claimed', claimAt: undefined });
        } else if (there === false && onEthereum && !(onEthereum as Set<string>).has(e.messageHash!.toLowerCase()) && ago(e.updatedAt, now) > SENT_MS && (await this.undone(e))) {
          this.record.move(e.id, ['mined'], { state: 'failed', why: 'unknown', updatedAt: now });
        }
      }
    }
    const out = await this.known();
    if (refused && out.length === 0) throw new AddMoneyError('search', refused);
    return out;
  }

  /** The deposits this device knows, without looking for more: at once, while Ethereum is asked for the rest. */
  async known(): Promise<DepositView[]> {
    const now = this.now();
    const out: DepositView[] = [];
    for (const e of this.record.list()) {
      if ((e.state === 'failed' && (!e.why || ago(e.updatedAt, now) > FAILED_MS)) || (e.state === 'started' && !isOpen(e, now))) continue;
      const phase = e.state === 'failed' ? 'failed' : e.state === 'claimed' ? 'done' : e.state !== 'mined' ? 'waiting' : this.justSent(e) ? 'sending' : (await this.arrived(e)) ? 'ready' : 'crossing';
      out.push({ ...e, phase });
    }
    // What still needs something comes first: a long history never hides a deposit that waits for its last step.
    const place = (d: DepositView) => (d.phase === 'done' ? 3 : d.phase === 'failed' ? 2 : isDust(d) ? 1 : 0);
    return out.sort((a, b) => place(a) - place(b));
  }

  private readonly replacedAt = new Map<string, number>();
  /** A deposit Ethereum had not confirmed: asked once, without waiting. `searched`: its event was looked for just now, and is not there. */
  private async lookAt(e: DepositEntry, now: number, blind: boolean, searched: boolean): Promise<void> {
    // The number first, the receipt after: the other way round, a block in between would read as a replacement.
    const known = e.nonce !== undefined ? e : await this.l1.getTransaction({ hash: e.l1TxHash as `0x${string}` }).then((t) => numbered(this.record, e.id, t)).catch(() => undefined);
    const used = known?.nonce !== undefined ? await this.l1.getTransactionCount({ address: known.from as `0x${string}` }).catch(() => 0) : 0;
    const receipt = await this.l1.getTransactionReceipt({ hash: e.l1TxHash }).catch((x: unknown) => (unknownTransaction(x) ? null : undefined));
    if (receipt) {
      await settleDeposit(this.find(), e, receipt).catch(() => {});
      return;
    }
    // Another transaction of the same wallet took its number: this one can never be mined. Without that number, as with the wallets
    // that send in private, nobody can say it, and it is waited for.
    if (receipt === null && known?.nonce !== undefined && used > known.nonce) {
      const since = this.replacedAt.get(e.id) ?? now;
      this.replacedAt.set(e.id, since);
      if (searched && ago(since, now) >= REPLACED_MS) this.record.move(e.id, ['sent'], { state: 'failed', why: 'cancelled', updatedAt: now });
    } else this.replacedAt.delete(e.id);
    if (!blind && ago(e.updatedAt, now) > SENT_MS) this.record.move(e.id, ['sent'], { state: 'failed', why: 'unknown', updatedAt: now });
  }

  /**
   * Ethereum undid the block of this deposit and it never came back. Three answers say it together: its event is not there,
   * Aztec does not have the message, and Ethereum does not know the transaction. A server that forgot its old logs says only the first.
   */
  private async undone(e: DepositEntry): Promise<boolean> {
    return this.l1.getTransactionReceipt({ hash: e.l1TxHash }).then(() => false, unknownTransaction);
  }

  private readonly inTree = new Set<string>();
  /** Whether Aztec has it. Null when Aztec does not answer: that is not a no. */
  private async arrived(e: DepositEntry): Promise<boolean | null> {
    if (!e.messageHash) return false;
    if (this.inTree.has(e.messageHash)) return true;
    const yes = await answered(messageArrived(this.host.node, e.messageHash), ARRIVED_MS, 'network').catch(() => null);
    if (yes) this.inTree.add(e.messageHash);
    return yes;
  }

  private async claimOf(e: DepositEntry) {
    return { to: this.host.me, amount: BigInt(e.net), secret: await this.host.secret(e.index), leafIndex: BigInt(e.leafIndex!) };
  }
  private async outcome(e: DepositEntry, ms = ASK_MS) {
    return answered(claimOutcome(this.host, await this.claimOf(e)), ms, 'network').catch(() => 'unknown' as const);
  }
  private justSent(e: DepositEntry): boolean {
    return e.claimAt !== undefined && ago(e.claimAt, this.now()) < CLAIM_AGAIN_MS;
  }

  private readonly finishing = new Set<string>();

  /** The last step of one deposit. Safe to repeat: the network pays a message once, and always to this account. */
  async finish(id: string): Promise<DepositEntry> {
    if (this.finishing.has(id)) throw new AddMoneyError('claiming');
    this.finishing.add(id);
    try {
      return await alone(`finish.${id}`, 'claiming', () => this.finishOnce(id));
    } finally {
      this.finishing.delete(id);
    }
  }

  private async finishOnce(id: string): Promise<DepositEntry> {
    const e = this.record.list().find((x) => x.id === id);
    if (!e || e.state !== 'mined') {
      if (e?.state === 'claimed') return e;
      throw new AddMoneyError('crossing');
    }
    // "claim" and not "network": here the money is on Aztec already, and that is what the person has to read.
    await answered(this.host.assertCanClaim(), ASK_MS, 'claim').catch((x: unknown) => { throw inWords(x, 'claim'); });
    const there = await this.arrived(e);
    if (!there) throw new AddMoneyError(there === null ? 'claim' : 'crossing');
    const state = await this.outcome(e);
    if (state === 'claimed') return this.mark(e, 'claimed');
    if (state === 'absent') throw new AddMoneyError('crossing');
    if (state !== 'claimable') throw new AddMoneyError('claim', state);
    if (this.justSent(e)) throw new AddMoneyError('claiming');
    this.record.move(e.id, ['mined'], { claimAt: this.now() });
    try {
      await this.host.claimAndShield(BigInt(e.net), await claimInteraction(this.host.wallet, this.host.pins, await this.claimOf(e)));
    } catch (err) {
      // It may have landed all the same: Aztec says. Unconfirmed keeps the mark, so it is not sent twice.
      if ((await this.outcome(e)) === 'claimed') return this.mark(e, 'claimed');
      const unconfirmed = (err as Error)?.name === 'UnconfirmedSendError';
      // That error comes after waiting ten minutes: the ten in which it is not sent again begin now.
      this.record.move(e.id, ['mined'], { claimAt: unconfirmed ? this.now() : undefined });
      if (unconfirmed) throw err;
      throw shortOfJuice(err) ? new AddMoneyError('lastjuice', err) : lost(err) ? new AddMoneyError('claim', err) : err;
    }
    return this.mark(e, 'claimed');
  }

  private mark(e: DepositEntry, state: 'claimed'): DepositEntry {
    const done: DepositEntry = { ...e, state, claimAt: undefined };
    try { return this.record.move(e.id, ['mined'], { state, claimAt: undefined }) ?? done; } catch { return done; } // the money is in the balance, whatever the list says
  }
}
