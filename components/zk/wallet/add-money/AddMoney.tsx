'use client';

/**
 * Money from Revolut (or any exchange) into the private wallet, as cUSDC (lib/aztec/add-money).
 * Two things on one screen: the person's own Ethereum address, where the USDC arrives, watched here; and one button
 * that moves it to this private wallet. Every deposit is listed with where its money is, and finished here.
 * A button that stays closed always says why, what a lost connection left unread is read again by itself (useReading), and
 * what happens after a press is brought into view. Each private account has its own screen: nothing of one is said under another.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount, useChainId, usePublicClient, useSwitchChain, useWalletClient } from 'wagmi';
import type { WalletClient } from 'viem';
import { useT } from '@/lib/i18n/client';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { getPrivateWallet, humanError } from '@/lib/aztec/wallet/client';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { formatUnits, typedAmount } from '@/lib/aztec/wallet/amounts';
import { DEPOSIT_GAS_BUDGET, ERC20_ABI, MAX_HELD, MIN_DEPOSIT, isDust, same, type AddMoneyStep, type DepositL1, type Quote } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, AddMoneyError } from '@/lib/aztec/add-money/errors';
import { ago } from '@/lib/aztec/add-money/patience';
import { USDC_DECIMALS, shieldPins } from '@/lib/aztec/add-money/pins';
import { ADD_MONEY_STEP_TEXT, ADD_MONEY_TEXT as T } from '@/lib/aztec/add-money/texts';
import { useReading } from '@/lib/aztec/add-money/useReading';
import { AddMoneyWallet, type DepositView } from '@/lib/aztec/add-money/wallet';
import { AddressBox, AmountInput, Card, KV, Notice, PrimaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';

const MAINNET = 1;
const POLL_MS = 15_000;
/** Shield may change its fee: what is on the screen is never much older than this. */
const QUOTE_MS = 60_000;
/** Shield says 15 to 50 minutes. After this, waiting needs an explanation. */
const LATE_MS = 2 * 3_600_000;
const PHASE_TEXT: Record<DepositView['phase'], string> = { waiting: T.waiting, crossing: T.crossing, ready: T.ready, sending: T.sending, done: T.done, failed: T.notMade };
const settled = (d: DepositView) => d.phase === 'done' || d.phase === 'failed';
const usd = (units: bigint, places = 2) => formatUnits(units, USDC_DECIMALS, places);
const storage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const reasonOf = (e: unknown) => (e instanceof AddMoneyError ? e.reason : null);
/** Only says it: nobody is taken out of here because of the network. */
function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const look = () => setOnline(navigator.onLine !== false);
    look();
    window.addEventListener('online', look);
    window.addEventListener('offline', look);
    return () => { window.removeEventListener('online', look); window.removeEventListener('offline', look); };
  }, []);
  return online;
}

export function AddMoney(p: { onAddFeeJuice: () => void }) {
  const { state } = useAztecWallet('');
  return <AddMoneyOf key={state.aztecAddress ?? ''} {...p} ready={state.phase === 'ready'} />;
}

function AddMoneyOf({ onAddFeeJuice, ready }: { onAddFeeJuice: () => void; ready: boolean }) {
  const t = useT();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { data: wallet } = useWalletClient({ chainId: MAINNET });
  const { open } = useWalletWindow(); // starts the wallet library if nothing has: an account with a passkey has not
  const l1 = usePublicClient({ chainId: MAINNET });
  const pins = useMemo(() => shieldPins(), []);
  const money = useMemo(() => {
    const host = ready ? getPrivateWallet().addMoneyHost() : null;
    const s = storage();
    return host && l1 && s ? new AddMoneyWallet(host, l1 as unknown as DepositL1, s) : null;
  }, [ready, l1]);

  const online = useOnline();
  const [amount, setAmount] = useState('');
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<AddMoneyStep | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);
  const [showAddress, setShowAddress] = useState<boolean | null>(null);
  const [showQr, setShowQr] = useState(false);
  const busy = step !== null || finishing !== null;

  /* ── What the person's Ethereum wallet holds, and where every deposit is: watched while this is open ── */
  const purse = useReading(useMemo(() => (!address || !l1 || !pins ? null : async () => {
    const [usdc, eth, fees] = await Promise.all([
      l1.readContract({ address: pins.usdc, abi: ERC20_ABI, functionName: 'balanceOf', args: [address] }),
      l1.getBalance({ address }),
      l1.estimateFeesPerGas(),
    ]);
    return { usdc: usdc as bigint, eth, gas: DEPOSIT_GAS_BUDGET * (fees.maxFeePerGas ?? (fees as { gasPrice?: bigint }).gasPrice ?? 0n) };
  }), [address, l1, pins]), () => POLL_MS, busy);
  const held = purse.value;
  const track = useReading(useMemo(() => (money ? () => money.deposits() : null), [money]), () => POLL_MS, busy);
  /* What this device knows is there at once: looking on Ethereum for the rest takes its time. The button waits for both. */
  const near = useReading(useMemo(() => (money ? () => money.known() : null), [money]), () => null);
  const deposits = track.value ?? near.value;
  /* What this private wallet holds, and whether it can pay the last step: read once, and again only while something is missing. */
  const inside = useReading(useMemo(() => (money ? () => money.held() : null), [money]), () => null, busy);
  const juice = useReading(useMemo(() => (money ? () => money.canPayClaim() : null), [money]), (yes) => (yes === false ? POLL_MS : null), busy);
  const canFinish = juice.value;
  useEffect(() => { setShowAddress(null); }, [address]);

  /* ── What this amount gives, from Shield's own contract ── */
  const { units, problem: unclear } = useMemo(() => typedAmount(amount, USDC_DECIMALS), [amount]);
  const typed = useRef(units);
  typed.current = units;
  const price = useReading(useMemo(() => (!money || units === null || units < MIN_DEPOSIT ? null : async (): Promise<Quote> => {
    await new Promise((r) => { window.setTimeout(r, 300); });
    if (typed.current !== units) throw new Error('still typing'); // nobody reads this answer any more
    return money.quote(units);
  }), [money, units]), () => QUOTE_MS, busy);
  const quote = price.value;

  const room = inside.value === null ? null : MAX_HELD > inside.value ? MAX_HELD - inside.value : 0n;
  const problem = units === null ? null
    : units < MIN_DEPOSIT ? T.tooLittle
    : room !== null && units > room ? T.tooMuch
    : held && units > held.usdc ? T.noUsdc
    : held && held.eth < held.gas ? T.noEth
    : null;
  const onTheWay = (deposits ?? []).some((d) => !settled(d) && !isDust(d));
  // The wallet that will sign is the one whose balance is on the screen, also just after the person changes accounts.
  const signerReady = !!wallet?.account && !!address && same(wallet.account.address, address);
  const known = signerReady && !!money && !!held && held.gas > 0n && room !== null && track.value !== null && canFinish !== null && quote?.amount === units && !price.failed;
  const go = isConnected && chainId === MAINNET && known && units !== null && !problem && ack && canFinish === true && !onTheWay && !busy;
  /* Why the button is closed when it is nobody's fault: something is still being read, or could not be. */
  const priceSays = reasonOf(price.failed) !== null && reasonOf(price.failed) !== 'network' ? price.failed : null;
  const listSays = reasonOf(track.failed) !== null && reasonOf(track.failed) !== 'network' ? track.failed : null;
  const unread = !priceSays && !listSays && !!(inside.failed || juice.failed || price.failed || (track.failed && track.value === null));
  const readAgain = () => { for (const x of [purse, track, inside, juice, price]) if (x.failed) void x.again(); };

  /* ── The last step: on its own for a deposit made on this screen, or with its button ── */
  const mine = useRef(new Set<string>());
  const subject = useRef<string | null>(null);
  const [{ again: readTrack }, { again: readNear }, { again: readInside }, { again: readJuice }] = [track, near, inside, juice]; // the same functions for as long as this is open
  const readList = useCallback(async () => { await Promise.all([readTrack({ fresh: true }), readNear({ fresh: true })]); }, [readTrack, readNear]);
  const finish = useCallback(async (id: string) => {
    if (!money) return;
    setError(null);
    setFinishing(id);
    subject.current = id;
    try {
      await money.finish(id);
      setDone(T.added);
    } catch (e) {
      console.warn('[add money] last step stopped:', (e as Error)?.message, (e as { cause?: unknown })?.cause);
      setError(e);
    } finally {
      setFinishing(null);
      void readInside({ fresh: true });
      void readJuice({ fresh: true });
      await readList();
    }
  }, [money, readList, readInside, readJuice]);
  useEffect(() => {
    if (busy) return;
    const next = (deposits ?? []).find((d) => d.phase === 'ready' && mine.current.has(d.id));
    if (!next) return;
    mine.current.delete(next.id); // once by itself; after that, only with the button
    void finish(next.id);
  }, [deposits, busy, finish]);
  /* "Not confirmed yet" is not true for ever: once the list says more, the list is right. */
  const failure = reasonOf(error);
  useEffect(() => {
    if (busy || !deposits) return;
    const waits = deposits.some((d) => d.phase === 'waiting');
    const moved = deposits.some((d) => d.phase !== 'waiting' && !settled(d));
    // The deposit that the words on the screen are about: finished here or anywhere else, they are not true any more.
    const about = deposits.find((d) => d.id === subject.current);
    if (about && settled(about)) {
      subject.current = null;
      setDone((now) => (now === T.sent ? null : now));
      if (about.phase === 'done') setError(null);
    }
    if ((failure === 'unconfirmed' && !waits) || (failure === 'unclear' && moved) || ((failure === 'open' || failure === 'tab') && !waits && !moved)) setError(null);
  }, [deposits, busy, failure]);

  /* What is said after a press is under everything else, and the button may be at the edge of the screen or far above it. */
  const says = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!step && !error && !done) return;
    says.current?.scrollIntoView?.({ block: 'nearest', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step, error, done, onTheWay]); // and again when the list of deposits comes in above it

  const run = async () => {
    const signer = wallet as WalletClient | undefined;
    if (!go || !money || units === null || !quote || !signer?.account || !signer.chain) return;
    const { account, chain } = signer;
    setError(null);
    setDone(null);
    subject.current = null;
    setStep('checking');
    try {
      const e = await money.deposit({
        amount: units,
        shown: quote.net,
        origin: window.location.origin,
        wallet: { account: account.address, chainId: chain.id, writeContract: (a) => signer.writeContract({ ...a, chain }), signMessage: (message) => signer.signMessage({ account, message }) },
        onStep: (s, _tx, id) => { setStep(s); if (id) mine.current.add(id); }, // sent from here: also when its confirmation gets lost
      });
      mine.current.add(e.id);
      subject.current = e.id;
      setDone(T.sent);
      setAck(false);
      setAmount(''); // that USDC has left the wallet: the same amount would read as an error
    } catch (e) {
      console.warn('[add money] deposit stopped:', (e as Error)?.message, (e as { cause?: unknown })?.cause);
      setError(e);
    } finally {
      setStep(null);
      // Whatever stopped it may have changed what is on the screen: a new fee, another balance.
      for (const x of [purse, inside, juice, price]) void x.again({ fresh: true });
      await readList();
    }
  };

  if (!pins || (ready && !money && l1)) return <Notice>{t(T.notHere)}</Notice>;

  const shownError = error ?? priceSays ?? listSays;
  const reason = reasonOf(shownError);
  const arrived = !!held && held.usdc >= MIN_DEPOSIT;
  const addressOpen = showAddress ?? !arrived;
  const most = held && room !== null ? (held.usdc < room ? held.usdc : room) : 0n;

  const history = !!deposits?.length && (
    <Card className="p-5" label={t(T.list)}>
      <h3 className="pb-2 text-[17px] font-semibold text-[#141900]">{t(T.list)}</h3>
      <ul data-testid="add-money-deposits">
        {deposits.filter((d, i) => !settled(d) || i < 10).map((d) => (
          <li key={d.id} className="space-y-2 pb-2">
            <KV k={t(finishing === d.id ? T.sending : PHASE_TEXT[d.phase])} v={`${usd(BigInt(d.net), USDC_DECIMALS)} cUSDC`} />
            {d.l1TxHash && (
              <a href={`https://etherscan.io/tx/${d.l1TxHash}`} target="_blank" rel="noopener noreferrer" className="block text-[13px] text-[#4b4f3b] underline underline-offset-4">
                {t('View transaction')} <span className="font-mono">{shortHex(d.l1TxHash)}</span>
              </a>
            )}
            {d.phase === 'failed' && d.why && <p className="text-[13px] leading-snug text-[#4b4f3b]">{t(T[d.why])}</p>}
            {d.phase === 'crossing' && ago(d.updatedAt, Date.now()) > LATE_MS && <p className="text-[13px] leading-snug text-[#4b4f3b]">{t(T.late)}</p>}
            {finishing === d.id ? <p role="status" className="text-[14px]">{t(T.finishing)}</p>
              : d.phase === 'ready' ? <PrimaryButton onClick={() => void finish(d.id)} disabled={busy}>{t(T.finish)}</PrimaryButton> : null}
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <div className="space-y-4" data-testid="add-money">
      {!online && <Notice tone="warn">{t(T.offline)}</Notice>}
      {onTheWay && history /* money on its way comes first: it may need one last press */}
      {!isConnected || !address ? (
        <Card className="p-5 space-y-3">
          <p className="text-[15px] leading-snug text-[#4b4f3b]">{t(T.connectWhy)}</p>
          <PrimaryButton onClick={() => void open({ view: 'Connect' })}>{t(T.connect)}</PrimaryButton>
        </Card>
      ) : (
        <>
          <Card className="p-5 space-y-3" label={t(T.first)}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[17px] font-semibold text-[#141900]">{t(T.first)}</h3>
              {arrived && <TextButton onClick={() => setShowAddress(!addressOpen)}>{t(addressOpen ? T.hideAddress : T.showAddress)}</TextButton>}
            </div>
            {addressOpen && (
              <>
                <ol className="list-decimal space-y-1.5 pl-5 text-[15px] leading-snug text-[#4b4f3b]">
                  <li>{t(T.revolutBuy)}</li>
                  <li>{t(T.revolutSend)}</li>
                  <li>{t(T.revolutEth)}</li>
                </ol>
                <AddressBox label={t(T.address)} value={address} />
                {showQr && <div className="flex justify-center"><BrandedQr value={address} title={t(T.qr)} style={{ width: 200, display: 'block' }} /></div>}
                <TextButton onClick={() => setShowQr((v) => !v)}>{t(showQr ? T.hideQr : T.showQr)}</TextButton>
              </>
            )}
            <div aria-live="polite">
              <KV k={t(T.inWallet)} hint={purse.failed ? t(T.unread) : arrived ? undefined : t(T.watching)} v={held ? <><span className="block">{`${usd(held.usdc)} USDC`}</span><span className="block">{`${formatUnits(held.eth, 18, 5)} ETH`}</span></> : '…'} />
              {held && held.gas > 0n && held.eth < held.gas && <KV k={t(T.gas)} hint={t(T.gasHint)} v={`${formatUnits(held.gas, 18, 6)} ETH`} />}
            </div>
          </Card>

          <Card className="p-5 space-y-3" label={t(T.second)}>
            <h3 className="text-[17px] font-semibold text-[#141900]">{t(T.second)}</h3>
            {money && !money.takesDeposits ? (
              <Notice>{t(ADD_MONEY_MESSAGES.paused)}</Notice>
            ) : chainId !== MAINNET ? (
              <PrimaryButton onClick={() => void switchChainAsync({ chainId: MAINNET }).catch((e) => setError(e))}>{t(T.network)}</PrimaryButton>
            ) : onTheWay && !busy ? (
              <Notice>{t(T.onItsWay)}</Notice>
            ) : (
              <>
                {/* Why an amount is not accepted is read whole: the field cuts a long line, and in German or Russian all of them are long. */}
                <div className="[&_.truncate]:whitespace-normal [&_.truncate]:leading-snug [&_.truncate]:[overflow-wrap:anywhere]">
                  <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(null); }} symbol="USDC" decimals={USDC_DECIMALS} availableLabel={t('Available')} available={held ? usd(held.usdc) : '…'} onMax={() => { if (most > 0n) setAmount(usd(most, USDC_DECIMALS).replace(/,/g, '')); }} invalid={unclear ? t(unclear.says, unclear.vars) : problem ? t(problem) : null} />
                </div>
                {quote && units === quote.amount && (
                  <>
                    <KV k={t(T.fee)} v={`${usd(quote.fee, USDC_DECIMALS)} USDC`} />
                    <KV k={t(T.gas)} hint={t(T.gasHint)} v={held ? `${formatUnits(held.gas, 18, 6)} ETH` : '…'} />
                    <KV k={t(T.receive)} hint={t(T.receiveHint)} v={<strong data-testid="add-money-net">{`${usd(quote.net, USDC_DECIMALS)} cUSDC`}</strong>} />
                  </>
                )}
                {canFinish === false && <Notice tone="warn" action={<TextButton onClick={onAddFeeJuice}>{t(T.addJuice)}</TextButton>}>{t(T.noJuice)}</Notice>}
                <label className="flex items-start gap-2 text-[13px] leading-snug text-[#4b4f3b]">
                  <input type="checkbox" className="mt-0.5" checked={ack} disabled={busy} onChange={(e) => setAck(e.target.checked)} />
                  <span>{t(T.ack)}</span>
                </label>
                <PrimaryButton onClick={() => void run()} disabled={!go} busy={step !== null}>{t(T.button)}</PrimaryButton>
                {!busy && online && (!signerReady && !!held ? <Notice tone="warn" action={<TextButton onClick={() => void open({ view: 'Connect' })}>{t(T.connect)}</TextButton>}>{t(T.noSigner)}</Notice>
                  : unread ? <Notice tone="warn" action={<TextButton onClick={readAgain}>{t(T.tryNow)}</TextButton>}>{t(T.notRead)}</Notice>
                  : !ack && units !== null && !problem && known && canFinish ? <p role="status" className="text-[13px] text-[#4b4f3b]">{t(T.tick)}</p>
                  : ack && units !== null && !problem && !known && !shownError && !purse.failed ? <p role="status" className="text-[13px] text-[#4b4f3b]">{t(track.value === null && !track.failed ? T.searching : T.reading)}</p> : null)}
              </>
            )}
          </Card>
        </>
      )}

      <div ref={says} className="space-y-4 empty:hidden">
        {step && (
          <div role="status" className="space-y-1">
            <p className="text-[15px]" data-testid="add-money-step">{t(ADD_MONEY_STEP_TEXT[step])}</p>
            {(step === 'sign' || step === 'approve' || step === 'deposit') && <p className="text-[13px] leading-snug text-[#4b4f3b]">{t(T.openWallet)}</p>}
          </div>
        )}
        {done && !shownError && <Notice>{t(done)}</Notice>}
        {shownError && !busy ? (
          <Notice
            tone="bad"
            action={reason === 'juice' || reason === 'lastjuice' ? <TextButton onClick={onAddFeeJuice}>{t(T.addJuice)}</TextButton>
              : reason === 'passport' || reason === 'identity' ? <a href={pins.apiUrl} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold underline underline-offset-4">{t(T.openShield)}</a>
              : reason === 'document' ? <a href="/verify" className="text-[14px] font-semibold underline underline-offset-4">{t(T.verify)}</a>
              : reason === 'unreadable' && money ? <TextButton onClick={() => void money.rebuild().then(() => { setError(null); return readList(); }, setError)}>{t(T.rebuild)}</TextButton>
              : !error ? <TextButton onClick={readAgain}>{t(T.tryNow)}</TextButton>
              : undefined}
          >
            {t(shownError instanceof AddMoneyError ? shownError.message : humanError(shownError))}
            {(reason === 'passport' || reason === 'identity') && <> {t(T.verifyHint)}</>}
          </Notice>
        ) : null}
      </div>

      {!onTheWay && history}
    </div>
  );
}

export default AddMoney;
