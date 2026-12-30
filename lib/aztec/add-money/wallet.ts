/**
 * lib/aztec/add-money/wallet.ts: adding money to the open private wallet, start to finish: what a deposit would give,
 * the deposit, what is on its way, and the last step. lib/aztec/wallet/client.ts hands over what it needs
 * (AddMoneyHost) only when flag.ts allows it, and never the account's keys.
 */
import { CLAIM_GAS, checkBridge, claimInteraction, claimOutcome, messageArrived } from './claim';
import { depositStore, findDeposits, isOpen, readPortal, runDeposit, settleDeposit, type AddMoneyStep, type DepositEntry, type DepositL1, type DepositStore, type DepositWallet, type Quote } from './deposit';
import { AddMoneyError } from './errors';
import { ago, alone, inWords, lost, unknownTransaction } from './patience';
import type { ShieldPins } from './pins';
import { ShieldApi, deadlineOf, hasTime, type DepositPermission, type ShieldSigner } from './shield-api';

/** What the open wallet lends. */
export interface AddMoneyHost {
  wallet: any;
  node: any;
  me: any;
  pins: ShieldPins;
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
/** The same, while a deposit has just been asked for and Ethereum may show it at any moment. A search can be dozens of questions. */
export const SEARCH_SOON_MS = 30_000;
/** A deposit that Ethereum has not mined in a day, or that it says it does not know any more, is given up. If it appears, it is back. */
export const SENT_MS = 24 * 3_600_000;

/** A deposit as the screen shows it. */
export type DepositView = DepositEntry & {
  /** waiting: Ethereum. crossing: on its way to Aztec. ready: the last step can be done. sending: it was just sent. done. */
  phase: 'waiting' | 'crossing' | 'ready' | 'sending' | 'done';
};

export class AddMoneyWallet {
  private readonly record: DepositStore;
  private readonly api: ShieldApi;
  private searchedAt: number | null = null;

  constructor(private readonly host: AddMoneyHost, private readonly l1: DepositL1, storage: Pick<Storage, 'getItem' | 'setItem'>, api?: ShieldApi, private readonly now: () => number = Date.now) {
    this.record = depositStore(storage, host.me.toString());
    this.api = api ?? new ShieldApi();
  }

  /** This account's Aztec address. */
  get account(): string {
    return this.host.me.toString();
  }

  private find() {
    return { l1: this.l1, pins: this.host.pins, me: this.account, secret: this.host.secret, store: this.record, now: this.now };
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
   * wallet, a lost connection) serves the next try for the same amount, for as long as it has time. Only in memory.
   */
  private unused: { for: string; amount: bigint; permission: DepositPermission } | null = null;
  private async permission(who: ShieldSigner, amount: bigint, chainSeconds: () => Promise<bigint>): Promise<DepositPermission> {
    const key = `${who.l1Address}:${who.l2Address}:${who.chainId}`.toLowerCase();
    const u = this.unused;
    if (u?.for === key && u.amount === amount && hasTime(deadlineOf(u.permission), await chainSeconds())) return u.permission;
    this.unused = null;
    const permission = await this.api.permission(who, amount, chainSeconds);
    this.unused = { for: key, amount, permission };
    return permission;
  }

  held(): Promise<bigint> {
    return this.host.held();
  }

  async deposit(o: { amount: bigint; shown: bigint; wallet: DepositWallet & { signMessage: (m: string) => Promise<string> }; origin: string; onStep?: (s: AddMoneyStep, l1TxHash?: string, id?: string) => void }): Promise<DepositEntry> {
    const { host } = this;
    if (!host.newDeposits) throw new AddMoneyError('paused');
    const who = { l1Address: o.wallet.account, l2Address: this.account, origin: o.origin, chainId: host.pins.l1ChainId, signMessage: o.wallet.signMessage };
    return runDeposit({
      ...this.find(),
      wallet: o.wallet,
      held: await host.held().catch((e: unknown) => { throw inWords(e); }),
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
    const out: DepositView[] = [];
    for (const e of this.record.list()) {
      if (e.state === 'sent') {
        await this.lookAt(e, now, refused !== null);
      } else if (e.state === 'started') {
        // Nobody ever said that it was sent, and in a day Ethereum has not shown it.
        if (onEthereum && ago(e.updatedAt, now) > SENT_MS) this.record.move(e.id, ['started'], { state: 'failed' });
      } else if (e.state === 'mined') {
        const there = await this.arrived(e);
        if (there) {
          if ((await this.outcome(e)) === 'claimed') this.record.move(e.id, ['mined'], { state: 'claimed', claimAt: undefined });
        } else if (there === false && onEthereum && !(onEthereum as Set<string>).has(e.messageHash!.toLowerCase()) && ago(e.updatedAt, now) > SENT_MS && (await this.undone(e))) {
          this.record.move(e.id, ['mined'], { state: 'failed', updatedAt: now });
        }
      }
    }
    for (const e of this.record.list()) {
      if (e.state === 'failed' || (e.state === 'started' && !isOpen(e, now))) continue;
      const phase = e.state === 'claimed' ? 'done' : e.state !== 'mined' ? 'waiting' : this.justSent(e) ? 'sending' : (await this.arrived(e)) ? 'ready' : 'crossing';
      out.push({ ...e, phase });
    }
    // What still needs something comes first: a long history never hides a deposit that waits for its last step.
    out.sort((a, b) => Number(a.phase === 'done') - Number(b.phase === 'done'));
    if (refused && out.length === 0) throw new AddMoneyError('search', refused);
    return out;
  }

  /** A deposit Ethereum had not confirmed: asked once, without waiting. */
  private async lookAt(e: DepositEntry, now: number, blind: boolean): Promise<void> {
    const receipt = await this.l1.getTransactionReceipt({ hash: e.l1TxHash }).catch(() => null);
    if (receipt) await settleDeposit(this.find(), e, receipt).catch(() => {});
    else if (!blind && ago(e.updatedAt, now) > SENT_MS) this.record.move(e.id, ['sent'], { state: 'failed', updatedAt: now });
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
    const yes = await messageArrived(this.host.node, e.messageHash).catch(() => null);
    if (yes) this.inTree.add(e.messageHash);
    return yes;
  }

  private async claimOf(e: DepositEntry) {
    return { to: this.host.me, amount: BigInt(e.net), secret: await this.host.secret(e.index), leafIndex: BigInt(e.leafIndex!) };
  }
  private async outcome(e: DepositEntry) {
    return claimOutcome(this.host, await this.claimOf(e)).catch(() => 'unknown' as const);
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
    await this.host.assertCanClaim().catch((x: unknown) => { throw inWords(x, 'claim'); });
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
      if ((err as Error)?.name !== 'UnconfirmedSendError') this.record.move(e.id, ['mined'], { claimAt: undefined });
      throw lost(err) && (err as Error)?.name !== 'UnconfirmedSendError' ? new AddMoneyError('claim', err) : err;
    }
    return this.mark(e, 'claimed');
  }

  private mark(e: DepositEntry, state: 'claimed'): DepositEntry {
    const done: DepositEntry = { ...e, state, claimAt: undefined };
    // The money is in the balance, whether this device can write it down or not.
    try { return this.record.move(e.id, ['mined'], { state, claimAt: undefined }) ?? done; } catch { return done; }
  }
}
