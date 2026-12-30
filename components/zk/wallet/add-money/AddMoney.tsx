'use client';

/**
 * Money from Revolut (or any exchange) into the private wallet, as cUSDC (lib/aztec/add-money).
 * Two things on one screen: the person's own Ethereum address, where the USDC arrives, watched here; and one button
 * that moves it to this private wallet. Every deposit is listed with where its money is, and finished here.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount, useChainId, usePublicClient, useSwitchChain, useWalletClient } from 'wagmi';
import type { WalletClient } from 'viem';
import { useT } from '@/lib/i18n/client';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import { BrandedQr } from '@/components/chat/profile/BrandedQr';
import { getPrivateWallet, humanError } from '@/lib/aztec/wallet/client';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { formatUnits, parseAmountText } from '@/lib/aztec/wallet/amounts';
import { DEPOSIT_GAS_BUDGET, ERC20_ABI, MAX_HELD, MIN_DEPOSIT, type AddMoneyStep, type DepositL1, type Quote } from '@/lib/aztec/add-money/deposit';
import { ADD_MONEY_MESSAGES, AddMoneyError } from '@/lib/aztec/add-money/errors';
import { USDC_DECIMALS, shieldPins } from '@/lib/aztec/add-money/pins';
import { ADD_MONEY_STEP_TEXT, ADD_MONEY_TEXT as T } from '@/lib/aztec/add-money/texts';
import { AddMoneyWallet, type DepositView } from '@/lib/aztec/add-money/wallet';
import { AddressBox, AmountInput, Card, KV, Notice, PrimaryButton, TextButton, shortHex } from '@/components/zk/wallet/WalletUI';

const MAINNET = 1;
const POLL_MS = 15_000;
const PHASE_TEXT: Record<DepositView['phase'], string> = { waiting: T.waiting, crossing: T.crossing, ready: T.ready, sending: T.sending, done: T.done };
const usd = (units: bigint, places = 2) => formatUnits(units, USDC_DECIMALS, places);
const storage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const visible = () => document.visibilityState === 'visible';

export function AddMoney({ onAddFeeJuice }: { onAddFeeJuice: () => void }) {
  const t = useT();
  const { state } = useAztecWallet('');
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { data: wallet } = useWalletClient({ chainId: MAINNET });
  const { open } = useWalletWindow(); // starts the wallet library if nothing has: an account with a passkey has not
  const l1 = usePublicClient({ chainId: MAINNET });
  const pins = useMemo(() => shieldPins(), []);
  const ready = state.phase === 'ready';
  const money = useMemo(() => {
    const host = ready ? getPrivateWallet().addMoneyHost() : null;
    const s = storage();
    return host && l1 && s ? new AddMoneyWallet(host, l1 as unknown as DepositL1, s) : null;
    // The address changes when another account is opened: a new one, never the old account's deposits.
  }, [ready, l1, state.aztecAddress]);

  const [held, setHeld] = useState<{ usdc: bigint; eth: bigint; gas: bigint } | null>(null);
  const [unread, setUnread] = useState(false);
  const [inside, setInside] = useState<bigint | null>(null);
  const [canFinish, setCanFinish] = useState<boolean | null>(null);
  const [deposits, setDeposits] = useState<DepositView[] | null>(null);
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<AddMoneyStep | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);
  const [showAddress, setShowAddress] = useState<boolean | null>(null);
  const [showQr, setShowQr] = useState(false);
  const busy = step !== null || finishing !== null;

  /* ── What the person's Ethereum wallet holds, watched while this is open ── */
  const look = useCallback(async () => {
    if (!address || !l1 || !pins) { setHeld(null); return; }
    try {
      const [usdc, eth, fees] = await Promise.all([
        l1.readContract({ address: pins.usdc, abi: ERC20_ABI, functionName: 'balanceOf', args: [address] }),
        l1.getBalance({ address }),
        l1.estimateFeesPerGas(),
      ]);
      setHeld({ usdc: usdc as bigint, eth, gas: DEPOSIT_GAS_BUDGET * (fees.maxFeePerGas ?? 0n) });
      setUnread(false);
    } catch {
      setUnread(true); // the last figures stay, and it is said that they could not be refreshed
    }
  }, [address, l1, pins]);
  const track = useCallback(async () => {
    if (!money) { setDeposits(null); return; }
    await money.deposits().then(setDeposits, (e) => { console.warn('[add money] deposits not read:', (e as Error)?.message); });
  }, [money]);
  useEffect(() => { setHeld(null); setShowAddress(null); void look(); }, [look]);
  useEffect(() => { void track(); }, [track]);
  useEffect(() => {
    if (busy) return;
    const id = window.setInterval(() => { if (visible()) { void look(); void track(); } }, POLL_MS);
    return () => window.clearInterval(id);
  }, [busy, look, track]);
  useEffect(() => {
    let live = true;
    if (!money) { setInside(null); setCanFinish(null); return; }
    money.held().then((v) => { if (live) setInside(v); }, () => { if (live) setInside(null); });
    money.canPayClaim().then((v) => { if (live) setCanFinish(v); }, () => { if (live) setCanFinish(null); });
    return () => { live = false; };
  }, [money, done]);

  /* ── What this amount gives, from Shield's own contract ── */
  const units = useMemo(() => { try { return amount ? parseAmountText(amount, USDC_DECIMALS) : null; } catch { return null; } }, [amount]);
  useEffect(() => {
    let live = true;
    setQuote(null);
    if (!money || units === null || units < MIN_DEPOSIT) return;
    const id = window.setTimeout(() => { money.quote(units).then((q) => { if (live) setQuote(q); }, (e) => { if (live) setError(e); }); }, 300);
    return () => { live = false; window.clearTimeout(id); };
  }, [money, units]);

  const room = inside === null ? null : MAX_HELD > inside ? MAX_HELD - inside : 0n;
  const problem = units === null ? null
    : units < MIN_DEPOSIT ? T.tooLittle
    : room !== null && units > room ? T.tooMuch
    : held && units > held.usdc ? T.noUsdc
    : held && held.eth < held.gas ? T.noEth
    : null;
  const onTheWay = (deposits ?? []).some((d) => d.phase !== 'done');
  const go = isConnected && chainId === MAINNET && !!wallet?.account && !!money && !!held && held.gas > 0n && units !== null && !problem && quote?.amount === units && ack && canFinish === true && room !== null && deposits !== null && !onTheWay && !busy;

  /* ── The last step: on its own for a deposit made on this screen, or with its button ── */
  const mine = useRef(new Set<string>());
  const finish = useCallback(async (id: string) => {
    if (!money) return;
    setError(null);
    setFinishing(id);
    try {
      await money.finish(id);
      setDone(T.added);
    } catch (e) {
      console.warn('[add money] last step stopped:', (e as Error)?.message, (e as { cause?: unknown })?.cause);
      setError(e);
    } finally {
      setFinishing(null);
      await track();
    }
  }, [money, track]);
  useEffect(() => {
    if (busy) return;
    const next = (deposits ?? []).find((d) => d.phase === 'ready' && mine.current.has(d.id));
    if (!next) return;
    mine.current.delete(next.id); // once by itself; after that, only with the button
    void finish(next.id);
  }, [deposits, busy, finish]);

  const run = async () => {
    const signer = wallet as WalletClient | undefined;
    if (!go || !money || units === null || !quote || !signer?.account || !signer.chain) return;
    const { account, chain } = signer;
    setError(null);
    setDone(null);
    setStep('checking');
    try {
      const e = await money.deposit({
        amount: units,
        shown: quote.net,
        origin: window.location.origin,
        wallet: { account: account.address, chainId: chain.id, writeContract: (a) => signer.writeContract({ ...a, chain }), signMessage: (message) => signer.signMessage({ account, message }) },
        onStep: setStep,
      });
      mine.current.add(e.id);
      setDone(T.sent);
      setAck(false);
      setAmount(''); // that USDC has left the wallet: the same amount would read as an error
    } catch (e) {
      console.warn('[add money] deposit stopped:', (e as Error)?.message, (e as { cause?: unknown })?.cause);
      setError(e);
    } finally {
      setStep(null);
      void look();
      await track();
    }
  };

  if (!pins || (ready && !money && l1)) return <Notice>{t(T.notHere)}</Notice>;

  const reason = error instanceof AddMoneyError ? error.reason : null;
  const arrived = !!held && held.usdc >= MIN_DEPOSIT;
  const addressOpen = showAddress ?? !arrived;
  const most = held && room !== null ? (held.usdc < room ? held.usdc : room) : 0n;

  const history = !!deposits?.length && (
    <Card className="p-5" label={t(T.list)}>
      <h3 className="pb-2 text-[17px] font-semibold text-[#141900]">{t(T.list)}</h3>
      <ul data-testid="add-money-deposits">
        {deposits.slice(0, 10).map((d) => (
          <li key={d.id} className="space-y-2 pb-2">
            <KV k={t(finishing === d.id ? T.sending : PHASE_TEXT[d.phase])} v={`${usd(BigInt(d.net), USDC_DECIMALS)} cUSDC`} />
            {d.l1TxHash && (
              <a href={`https://etherscan.io/tx/${d.l1TxHash}`} target="_blank" rel="noopener noreferrer" className="block text-[13px] text-[#4b4f3b] underline underline-offset-4">
                {t('View transaction')} <span className="font-mono">{shortHex(d.l1TxHash)}</span>
              </a>
            )}
            {finishing === d.id ? <p role="status" className="text-[14px]">{t(T.finishing)}</p>
              : d.phase === 'ready' ? <PrimaryButton onClick={() => void finish(d.id)} disabled={busy}>{t(T.finish)}</PrimaryButton> : null}
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <div className="space-y-4" data-testid="add-money">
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
              <KV k={t(T.inWallet)} hint={unread ? t(T.unread) : arrived ? undefined : t(T.watching)} v={held ? `${usd(held.usdc)} USDC · ${formatUnits(held.eth, 18, 5)} ETH` : '…'} />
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
                <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(null); }} symbol="USDC" decimals={USDC_DECIMALS} availableLabel={t('Available')} available={held ? usd(held.usdc) : '…'} onMax={() => { if (most > 0n) setAmount(usd(most, USDC_DECIMALS).replace(/,/g, '')); }} invalid={problem ? t(problem) : null} />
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
              </>
            )}
          </Card>
        </>
      )}

      {step && <p role="status" className="text-[15px]" data-testid="add-money-step">{t(ADD_MONEY_STEP_TEXT[step])}</p>}
      {done && !error && <Notice>{t(done)}</Notice>}
      {error ? (
        <Notice
          tone="bad"
          action={reason === 'juice' ? <TextButton onClick={onAddFeeJuice}>{t(T.addJuice)}</TextButton>
            : reason === 'passport' || reason === 'identity' ? <a href={pins.apiUrl} target="_blank" rel="noopener noreferrer" className="text-[14px] font-semibold underline underline-offset-4">{t(T.openShield)}</a>
            : undefined}
        >
          {t(error instanceof AddMoneyError ? error.message : humanError(error))}
          {(reason === 'passport' || reason === 'identity') && <> {t(T.verifyHint)}</>}
        </Notice>
      ) : null}

      {!onTheWay && history}
    </div>
  );
}

export default AddMoney;
