'use client';

/**
 * components/dashboard/DashboardApp.tsx — ledgerchat.org/dashboard.
 *
 * Everything Ledger Chat knows about this account, on one page, computed on this device.
 *
 * Where the data comes from (lib/dashboard/sources.ts decides, and nothing else):
 *   - the private wallet in this tab (lib/aztec/wallet/client.ts): its PXE runs in this browser,
 *     decrypts this account's notes, and keeps the activity record;
 *   - verified peer bindings and contacts this browser keeps for the signed-in account;
 *   - when the person asks, the messaging database on this device (lib/dashboard/messaging.ts).
 *
 * How it stays live (lib/dashboard/live.ts, one LiveSource each, all client-side):
 *   - node:    wallet.networkStatus()   → the Aztec node: latest and proven block, every 15 s;
 *   - notes:   wallet.refresh()         → the PXE in this browser syncs notes, balances, activity, every 60 s;
 *   - fee:     wallet.refreshFeeJuice() → public Fee Juice state on Aztec Alpha, every 60 s.
 * Reads pause while the tab is hidden or offline and run at once when it is back; a failed read
 * retries with a growing delay and keeps the last value with its age; no read runs while a
 * transaction is being proven. The page has no network call of its own: these are calls into the
 * wallet that already runs in this tab, which talks to the Aztec node exactly as the chat does
 * (test/unit/dashboard/privacy.test.ts).
 *
 * The way in (components/dashboard/Gate.tsx): sign in → the wallet of that account → open the
 * private wallet. Only the wallet of the signed-in Ledger Chat account gets through, and a wallet
 * opened earlier in this tab for another account is never shown (sources.walletIsFor).
 *
 * /dashboard?example=1 draws a made-up account, labelled on every view. Inventory, sources and
 * limits: docs/DASHBOARD.md.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from 'wagmi';
import { useWalletWindow } from '@/lib/wallet/walletWindow';
import s from './dashboard.module.css';
import { useT } from '@/lib/i18n/client';
import { useSystemAccount } from '@/hooks/useSystemAccount';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { humanError } from '@/lib/aztec/wallet/client';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { loadLimits } from '@/lib/payments/personal-limits';
import { getLocalContacts } from '@/lib/wallet/localAddressBook';
import { computeAlerts, type DashInputs } from '@/lib/dashboard/model';
import { useDashboardModel } from '@/lib/dashboard/useDashboardModel';
import { useLive } from '@/lib/dashboard/useLive';
import { useAccountLive, useOnline } from '@/lib/dashboard/useAccount';
import { accountAlerts, accountName } from '@/lib/dashboard/account';
import { statusTiles } from '@/lib/dashboard/status';
import { accountFor, dataMode, modelInputs, walletIsFor, walletView, type DataMode } from '@/lib/dashboard/sources';
import { GateChecking, GateError, GateOpen, GateOpening, GateSignIn, GateWallet } from './Gate';
import { ActivityView, DataView, MessagingView, NetworkView, Overview, PeopleView, type NetStatus } from './Views';
import { AccountAttention, AccountSummary, AccountView, identityWord } from './Account';
import { StatusBoard } from './Status';
import { Empty, InlineState, State, short, useAfter, useNow } from './parts';

type Tab = 'overview' | 'account' | 'activity' | 'people' | 'network' | 'messaging' | 'data';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'account', label: 'Account' },
  { id: 'activity', label: 'Activity' },
  { id: 'people', label: 'People' },
  { id: 'network', label: 'Network' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'data', label: 'Your data' },
];

const HIDE_KEY = 'hl.wallet.hide_amounts';
/** Left by the first version of this page (it had a dark mode); removed with the wallet data. */
const LEGACY_THEME_KEY = 'hl.dashboard.theme';
const OPENING = new Set(['signing', 'starting', 'deploying']);

/* ------------------------------------------------------------------ hooks */

function useHidden(): [boolean, () => void] {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(HIDE_KEY) === '1');
    } catch {
      /* visible */
    }
  }, []);
  return [
    hidden,
    () =>
      setHidden((h) => {
        try {
          localStorage.setItem(HIDE_KEY, h ? '0' : '1');
        } catch {
          /* this visit only */
        }
        return !h;
      }),
  ];
}

/** Another dashboard open in this browser: the wallet hands itself over between tabs, so say so. */
function useOtherDashboardTab(): boolean {
  const [other, setOther] = useState(false);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('hl-dashboard-v1');
    const me = Math.random().toString(36).slice(2);
    ch.onmessage = (e) => {
      if (e.data?.from === me) return;
      if (e.data?.type === 'hello') ch.postMessage({ type: 'here', from: me });
      if (e.data?.type === 'hello' || e.data?.type === 'here') setOther(true);
      if (e.data?.type === 'bye') setOther(false);
    };
    ch.postMessage({ type: 'hello', from: me });
    const bye = () => ch.postMessage({ type: 'bye', from: me });
    window.addEventListener('pagehide', bye);
    return () => {
      bye();
      window.removeEventListener('pagehide', bye);
      ch.close();
    };
  }, []);
  return other;
}

/* -------------------------------------------------------------------- app */

export function DashboardApp() {
  const t = useT();
  const [hidden, toggleHidden] = useHidden();
  const otherTab = useOtherDashboardTab();
  const mode = useMemo<DataMode>(() => (typeof window === 'undefined' ? 'live' : dataMode(window.location.search)), []);
  const example = mode === 'example';
  const { address, isChecking } = useSystemAccount();
  const account = accountFor(mode, address as string | null | undefined);
  const hook = useAztecWallet(example ? '' : account);
  const wallet = example ? null : hook.wallet;
  const startedAt = useMemo(() => Date.now(), []);
  const state = useMemo(() => walletView(mode, hook.state, startedAt), [mode, hook.state, startedAt]);
  const { address: connected, status: walletStatus } = useAccount();
  const { open: openAppKit } = useWalletWindow();
  const mainnet = AZTEC_WALLET_CONFIG.network === 'mainnet';
  const now = useNow(5000);
  const online = useOnline();
  // What our server already keeps about this account: live from the moment the session is known,
  // before and without the private wallet (lib/dashboard/account.ts).
  const acct = useAccountLive(!example && !isChecking && !!account, account);

  const ready = state.phase === 'ready' || state.phase === 'needs-fee-juice';
  const isFor = walletIsFor(mode, wallet?.openedFor, account);
  const showing = example || (ready && isFor && hook.sameAccount);
  const liveOn = !example && showing && !!wallet;

  /* ---------------------------------------------------------- live reads */

  const [node, kickNode] = useLive<NetStatus>(liveOn, {
    everyMs: 15_000,
    read: async () => {
      const n = await wallet!.networkStatus();
      // networkStatus leaves out what the node did not answer; no block at all means no answer.
      if (n.blockNumber === undefined) throw new Error('The Aztec node did not answer.');
      return n;
    },
  });
  const [notes, kickNotes] = useLive<number>(liveOn, {
    everyMs: 60_000,
    read: async () => {
      await wallet!.refresh();
      return Date.now();
    },
    canRead: () => !!wallet && !wallet.transacting,
  });
  const [fee, kickFee] = useLive<unknown>(liveOn && mainnet, {
    everyMs: 60_000,
    firstReadMs: 2_000,
    read: () => wallet!.refreshFeeJuice(),
    canRead: () => !!wallet && !wallet.transacting,
  });
  const refreshAll = () => {
    acct.refresh();
    kickNode();
    kickNotes();
    kickFee();
  };

  /* --------------------------------------------------------------- model */

  const tokens = useMemo(() => state.balances.map((b) => ({ key: b.key, symbol: b.symbol, decimals: b.decimals })), [state.balances]);
  const input = useMemo<DashInputs | null>(() => {
    if (!showing) return null;
    let storage: Storage | undefined;
    try {
      storage = window.localStorage;
    } catch {
      storage = undefined;
    }
    return modelInputs(mode, { activity: state.activity, tokens, storage, contacts: example ? [] : getLocalContacts(account), now: Date.now() });
    // notes.okAt: bindings and contacts are read again after every sync.
  }, [showing, mode, example, state.activity, tokens, account, notes.okAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const { model, worker } = useDashboardModel(input);
  const limits = useMemo(() => (typeof window === 'undefined' || example ? null : loadLimits()), [example, notes.okAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const alerts = useMemo(
    () => (model ? computeAlerts({ phase: state.phase, feeJuice: state.feeJuice, needsFeeJuice: mainnet, receiveOnly: !!limits?.receiveOnly, model }) : []),
    [model, state.phase, state.feeJuice, limits, mainnet],
  );

  /* ------------------------------------------------------------- actions */

  const [opening, setOpening] = useState(false);
  const [openErr, setOpenErr] = useState<string | null>(null);
  const doOpen = async () => {
    setOpenErr(null);
    setOpening(true);
    try {
      await hook.open();
    } catch (e) {
      setOpenErr(humanError(e));
    } finally {
      setOpening(false);
    }
  };

  const closeWallet = async () => {
    await wallet?.disconnect();
  };

  const [wiping, setWiping] = useState(false);
  const [wiped, setWiped] = useState(false);
  const [wipeErr, setWipeErr] = useState<string | null>(null);
  const wipe = async () => {
    if (wallet?.transacting) {
      setWipeErr('A transaction is being proven or sent. Removing becomes possible when it finishes.');
      return;
    }
    setWiping(true);
    setWipeErr(null);
    try {
      const me = state.aztecAddress;
      await wallet?.disconnect();
      const { wipeLocalAztecStores } = await import('@/lib/aztec/wallet/wipe');
      await wipeLocalAztecStores();
      try {
        if (me) localStorage.removeItem(`hl_aztec_activity_v1_${me.toLowerCase()}`);
        localStorage.removeItem(LEGACY_THEME_KEY);
      } catch {
        /* nothing else to remove */
      }
      setWiped(true);
    } catch (e) {
      setWipeErr(humanError(e));
    } finally {
      setWiping(false);
    }
  };

  /* ---------------------------------------------------------------- tabs */

  const [tab, setTab] = useState<Tab>('overview');
  const [openEvent, setOpenEvent] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    // Deep links: /dashboard#activity.
    const h = window.location.hash.slice(1) as Tab;
    if (TABS.some((x) => x.id === h)) setTab(h);
  }, []);
  const choose = (id: Tab) => {
    setTab(id);
    try {
      history.replaceState(null, '', `${window.location.search}#${id}`);
    } catch {
      /* fine */
    }
  };
  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    choose(TABS[n].id);
    tabRefs.current[TABS[n].id]?.focus();
  };

  const waitingForModel = useAfter(showing && !model);
  useEffect(() => {
    if (ready) setWiped(false);
  }, [ready]);

  /* -------------------------------------------------------------- render */

  // The page itself waits only for the session. Everything after it (the wallet of the account, the
  // private wallet) is a step shown inside the dashboard, so the account's own state is there at once.
  let gate: React.ReactNode = null;
  if (!example) {
    if (isChecking) gate = <GateChecking />;
    else if (!account) gate = <GateSignIn />;
  }
  let walletGate: React.ReactNode = null;
  if (!example && !showing) {
    // wagmi reconnects the wallet a moment after load: wait for it rather than flash "connect".
    if (!hook.sameAccount && (walletStatus === 'reconnecting' || walletStatus === 'connecting')) walletGate = <GateChecking />;
    else if (!hook.sameAccount) walletGate = <GateWallet account={account} connected={connected} onConnect={() => void openAppKit()} />;
    else if (state.phase === 'error') walletGate = <GateError message={state.error} detail={state.errorDetail} onRetry={() => void doOpen()} />;
    else if (OPENING.has(state.phase)) walletGate = <GateOpening phase={state.phase} step={state.step} />;
    else walletGate = <GateOpen account={account} otherAccountOpen={ready && !isFor} onOpen={() => void doOpen()} opening={opening} error={openErr} />;
    walletGate = <InlineState.Provider value>{walletGate}</InlineState.Provider>;
  }

  const fastNow = useNow(1000);
  const fjState = state.feeJuice;
  const tiles = useMemo(
    () =>
      statusTiles({
        now: fastNow,
        online,
        service: acct.service,
        identity: acct.identity,
        phase: state.phase,
        walletOpen: showing,
        busy: state.busy,
        step: state.step,
        node,
        notes,
        fee,
        mainnet,
        feeEnough: fjState && fjState.minForTx > 0n ? fjState.balance >= fjState.minForTx : undefined,
      }),
    [fastNow, online, acct.service, acct.identity, state.phase, showing, state.busy, state.step, node, notes, fee, mainnet, fjState],
  );
  const idWord = example ? null : identityWord(acct);
  const name = example ? null : accountName(acct.identity.value, acct.profile.value);
  const acctAlerts = useMemo(
    () => (example ? [] : accountAlerts({ identity: acct.identity.value, beta: acct.beta.value, service: acct.service.value, now: Date.now() })),
    [example, acct.identity.value, acct.beta.value, acct.service.value],
  );
  const walletWord = tiles.find((x) => x.id === 'wallet')?.state.key ?? 'Closed';

  const notices = (
    <>
      {example ? (
        <p className={s.notice} role="note">
          <strong>{t('Example data.')}</strong>{' '}
          {t('A made-up account, so you can see the dashboard with a history. Nothing here is yours, and nothing is read from a network or from your device.')}{' '}
          <a href="/dashboard">{t('Open my dashboard')}</a>
        </p>
      ) : null}
      {otherTab ? (
        <p className={s.notice} role="status">
          {t('The dashboard is open in another tab. The private wallet runs in one tab at a time and moves to the tab that opens it last.')}
        </p>
      ) : null}
      {wiping || wiped ? (
        <p className={s.notice} role="status">
          {wiping ? t('Removing the wallet data from this device.') : t('Wallet data removed from this device. Nothing on chain was lost.')}
        </p>
      ) : null}
      {!example && showing && state.error ? (
        <p className={s.notice} role="status">
          {t(state.error)}
        </p>
      ) : null}
    </>
  );

  if (gate) {
    return (
      <div className={s.dash}>
        <div className={s.wrap}>
          {notices}
          {gate}
        </div>
      </div>
    );
  }

  const needsWallet =
    walletGate ??
    (!model ? (
      <InlineState.Provider value>{waitingForModel ? <State title={t('Reading your records')} text={t('Computed on this device.')} live /> : <div className={s.state} aria-hidden="true" />}</InlineState.Provider>
    ) : null);

  return (
    <div className={s.dash}>
      <div className={s.wrap}>
        <header className={s.head} data-verified={idWord?.gold ? 'true' : undefined}>
          <div className={s.headMain}>
            <p className={s.eyebrow}>{example ? t('Example') : mainnet ? t('Aztec Alpha') : t('Aztec test network')}</p>
            <h1 className={s.h1}>{t('Dashboard')}</h1>
            <p className={s.account}>
              {example ? (
                t('Example account with made-up data')
              ) : (
                <>
                  {name ? <strong className={s.who}>{name}</strong> : null}
                  {idWord ? <span className={s.idWord} data-gold={idWord.gold ? 'true' : undefined}>{t(idWord.word)}</span> : null}
                  <span>
                    {t('Ledger Chat account')} <code>{short(account, 6)}</code>
                  </span>
                </>
              )}
            </p>
          </div>
          <div className={s.headTools}>
            <a className={s.pill} href="/status">{t('Status')}</a>
            <button type="button" className={s.pill} onClick={toggleHidden} aria-pressed={hidden}>
              {hidden ? t('Show amounts') : t('Hide amounts')}
            </button>
            {!example ? (
              <>
                <button type="button" className={s.pill} onClick={refreshAll}>
                  {t('Refresh')}
                </button>
                {showing ? (
                  <button type="button" className={s.pill} onClick={() => void closeWallet()}>
                    {t('Close wallet')}
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
          {example ? null : <StatusBoard tiles={tiles} onRefresh={refreshAll} />}
        </header>
        {notices}

        <div className={s.tabs} role="tablist" aria-label={t('Dashboard sections')}>
          {TABS.map((x, i) => (
            <button
              key={x.id}
              ref={(el) => {
                tabRefs.current[x.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${x.id}`}
              aria-selected={tab === x.id}
              aria-controls={`panel-${x.id}`}
              tabIndex={tab === x.id ? 0 : -1}
              className={s.tab}
              onClick={() => {
                setOpenEvent(null);
                choose(x.id);
              }}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {t(x.label)}
              {x.id === 'activity' && model ? <span className={s.count}>{model.events.length}</span> : null}
              {x.id === 'people' && model ? <span className={s.count}>{model.counterparties.length}</span> : null}
              {x.id === 'account' && acctAlerts.some((a) => a.level === 'action') ? <span className={s.count}>{t('Action')}</span> : null}
            </button>
          ))}
        </div>
        <div className={s.panel} role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'overview' ? (
            <div className={s.stack}>
              {model && !needsWallet ? (
                <Overview
                  model={model}
                  state={state}
                  alerts={alerts}
                  accountAlerts={acctAlerts}
                  hidden={hidden}
                  worker={worker}
                  now={now}
                  mainnet={mainnet}
                  facts={
                    idWord
                      ? [{ label: t('Identity'), value: t(idWord.word), sub: acct.identity.value?.since ? t('Since {date}', { date: new Date(acct.identity.value.since).toLocaleDateString() }) : undefined, gold: idWord.gold }]
                      : []
                  }
                  onAll={() => choose('activity')}
                  onOpen={(e) => {
                    setOpenEvent(e.id);
                    choose('activity');
                  }}
                />
              ) : (
                <>
                  <AccountAttention alerts={acctAlerts} />
                  {needsWallet}
                  {example ? null : <AccountSummary acct={acct} account={account} now={now} onMore={() => choose('account')} />}
                </>
              )}
            </div>
          ) : tab === 'account' ? (
            example ? (
              <Empty title={t('Not in the example')}>{t('Your account is read only when you are signed in to it.')}</Empty>
            ) : (
              <AccountView acct={acct} account={account} connected={connected} linked={hook.linkedComputer} now={now} aztecAddress={showing ? state.aztecAddress : undefined} walletWord={walletWord} mainnet={mainnet} />
            )
          ) : tab === 'messaging' ? (
            example ? <Empty title={t('Not in the example')}>{t('Your messaging database is read only from your own account.')}</Empty> : <MessagingView address={account} />
          ) : tab === 'data' ? (
            <DataView address={account} onClose={() => void closeWallet()} onWipe={() => void wipe()} wiping={wiping} busy={state.busy} example={example} wipeError={wipeErr} open={showing} />
          ) : needsWallet || !model ? (
            needsWallet
          ) : tab === 'activity' ? (
            <ActivityView model={model} hidden={hidden} tokens={tokens} address={account} now={now} initial={openEvent} />
          ) : tab === 'people' ? (
            <PeopleView model={model} hidden={hidden} />
          ) : (
            <NetworkView state={state} node={node} notes={notes} fee={fee} now={now} hidden={hidden} mainnet={mainnet} onRefresh={kickNode} example={example} />
          )}
        </div>
      </div>
    </div>
  );
}
