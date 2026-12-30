'use client';

/**
 * components/dashboard/Account.tsx — the account itself (fifth version, 28 Dec 2026): who it is, whether
 * it is verified, its place in the closed cUSDC beta, the private wallet in this tab and Ledger Chat's
 * own state. The server facts come from lib/dashboard/account.ts (what our server already keeps about
 * this account, read with the session); the wallet facts from the private wallet in this tab.
 */
import React from 'react';
import Link from 'next/link';
import s from './dashboard.module.css';
import { useT } from '@/lib/i18n/client';
import { accountName, type AccountAlert } from '@/lib/dashboard/account';
import type { AccountLive } from '@/lib/dashboard/useAccount';
import { betaSummary, membershipView } from '@/lib/beta/gate';
import { betaApplies } from '@/lib/beta/cusdc-beta-client';
import { ageText, type LiveState } from '@/lib/dashboard/live';
import { CopyButton, Empty, H2, short } from './parts';

type Translate = ReturnType<typeof useT>;

function age(t: Translate, st: LiveState<unknown>, now: number): string {
  const a = ageText(st.okAt, now);
  return t(a.key, a.vars);
}

const day = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** One line under a card: when it was read, or why it could not be. */
function ReadLine({ st, now, what }: { st: LiveState<unknown>; now: number; what: string }) {
  const t = useT();
  if (st.status === 'retrying')
    return (
      <p className={s.note} role="status">
        {st.okAt ? t('{what}: our server is not answering. Shown as read {age}.', { what, age: age(t, st, now) }) : t('{what}: our server is not answering. Trying again.', { what })}
      </p>
    );
  if (st.status === 'offline') return <p className={s.note}>{t('This device is offline. Reading starts again when it reconnects.')}</p>;
  return <p className={s.readAt}>{t('Read {age}', { age: age(t, st, now) })}</p>;
}

const SERVICE_WORD: Record<string, string> = { operational: 'Working normally', limited: 'Limited', degraded: 'Degraded', outage: 'Not working' };
const BETA_HOLD: Record<string, string> = { send: 'Can send and receive cUSDC', exits: 'Can only move cUSDC out', hidden: 'Not shown in this account' };

/** The account's alerts: one list, the most urgent first, each with its way out. */
export function AccountAttention({ alerts }: { alerts: AccountAlert[] }) {
  const t = useT();
  if (!alerts.length) return null;
  return (
    <section aria-labelledby="ac-att" className={s.alertCard}>
      <H2 id="ac-att" src={['server']}>
        {t('Your account needs attention')}
      </H2>
      <ul className={s.attention}>
        {alerts.map((a) => (
          <li key={a.id} data-l={a.level}>
            <span>
              {t(a.text, a.vars)}{' '}
              {a.href && a.link ? <a href={a.href}>{t(a.link)}</a> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Identity in one phrase, for the header and the overview. */
export function identityWord(acct: AccountLive): { word: string; gold: boolean } | null {
  const v = acct.identity.value;
  if (!v) return null;
  if (v.verified && v.method === 'zkpassport') return { word: 'Verified with ZKPassport', gold: true };
  if (v.verified) return { word: 'Document checked, no gold tick', gold: false };
  return { word: 'Not verified', gold: false };
}

/** The overview's account card while the private wallet is closed: who, verified, beta, service. */
export function AccountSummary({ acct, account, now, onMore }: { acct: AccountLive; account: string; now: number; onMore: () => void }) {
  const t = useT();
  const id = identityWord(acct);
  const beta = betaSummary(acct.beta.value ?? null, { applies: betaApplies(), failed: acct.beta.status === 'retrying' });
  const svc = acct.service.value;
  const name = accountName(acct.identity.value, acct.profile.value);
  return (
    <section aria-labelledby="ov-acct" className={s.wide}>
      <H2
        id="ov-acct"
        src={['server']}
        aside={
          <button type="button" className={s.textBtn} onClick={onMore}>
            {t('Everything about the account')}
          </button>
        }
      >
        {t('Your account')}
      </H2>
      <div className={s.facts4}>
        <div className={s.fact}>
          <span className={s.factLabel}>{t('Account')}</span>
          <span className={s.factValue}>{name ?? short(account, 6)}</span>
          <span className={s.factSub}>{name ? short(account, 6) : t('No name yet')}</span>
        </div>
        <div className={s.fact} data-gold={id?.gold ? 'true' : undefined}>
          <span className={s.factLabel}>{t('Identity')}</span>
          <span className={s.factValue}>{id ? t(id.word) : t('reading')}</span>
          <span className={s.factSub}>{acct.identity.value?.since ? t('Since {date}', { date: day(acct.identity.value.since) }) : acct.identity.value?.required === false ? t('Not required here') : '\u00a0'}</span>
        </div>
        <div className={s.fact}>
          <span className={s.factLabel}>{t('Closed cUSDC beta')}</span>
          <span className={s.factValue}>{t(beta.value)}</span>
          <span className={s.factSub}>{t(beta.sub, beta.vars)}</span>
        </div>
        <div className={s.fact}>
          <span className={s.factLabel}>{t('Ledger Chat')}</span>
          <span className={s.factValue}>{svc ? (svc.maintenance ? t('In maintenance') : t(SERVICE_WORD[svc.overall])) : t('reading')}</span>
          <span className={s.factSub}>{t('Read {age}', { age: age(t, acct.service, now) })}</span>
        </div>
      </div>
    </section>
  );
}

export function AccountView({
  acct, account, connected, linked, now, aztecAddress, walletWord, mainnet,
}: {
  acct: AccountLive; account: string; connected?: string; linked?: boolean; now: number; aztecAddress?: string; walletWord: string; mainnet: boolean;
}) {
  const t = useT();
  const idv = acct.identity.value;
  const prof = acct.profile.value;
  const b = acct.beta.value;
  const svc = acct.service.value;
  const member = membershipView(b ?? null, betaApplies());
  const summary = betaSummary(b ?? null, { applies: betaApplies(), failed: acct.beta.status === 'retrying' });
  const same = !!connected && connected.toLowerCase() === account.toLowerCase();
  const id = identityWord(acct);

  return (
    <div className={s.split}>
      <div className={s.stack}>
        <section aria-labelledby="ac-who">
          <H2 id="ac-who" src={['server', 'local']}>
            {t('Your Ledger Chat account')}
          </H2>
          <dl className={s.kv}>
            <dt>{t('Name')}</dt>
            <dd>{idv?.name ?? prof?.displayName ?? <span className={s.muted}>{t('No name yet')}</span>}</dd>
            <dt>{t('Username')}</dt>
            <dd>{prof?.username ? `@${prof.username}` : <span className={s.muted}>{t('None')}</span>}</dd>
            <dt>{t('Account address')}</dt>
            <dd>
              <span className={s.mono}>{account}</span> <CopyButton value={account} label={t('Copy account address')} />
            </dd>
            <dt>{t('Wallet on this device')}</dt>
            <dd>{linked ? t('Connected, and linked to this account') : same ? t('The wallet of this account') : connected ? t('Another wallet: {address}', { address: short(connected, 6) }) : t('None connected')}</dd>
          </dl>
          <ReadLine st={acct.profile} now={now} what={t('Profile')} />
        </section>

        <section aria-labelledby="ac-id">
          <H2 id="ac-id" src={['server']}>
            {t('Identity')}
          </H2>
          {idv ? (
            <dl className={s.kv}>
              <dt>{t('State')}</dt>
              <dd className={id?.gold ? s.gold : undefined}>{id ? t(id.word) : '—'}</dd>
              {idv.verified ? (
                <>
                  <dt>{t('Verified name')}</dt>
                  <dd>{idv.name ?? <span className={s.muted}>{t('Not kept yet')}</span>}</dd>
                  <dt>{t('Since')}</dt>
                  <dd>{idv.since ? day(idv.since) : '—'}</dd>
                </>
              ) : null}
              <dt>{t('Asked by Ledger Chat')}</dt>
              <dd>{idv.required ? t('Yes: one ZKPassport proof per person') : t('Not on this deployment')}</dd>
            </dl>
          ) : (
            <Empty>{acct.identity.status === 'retrying' ? t('Could not be read yet. Trying again.') : t('Reading')}</Empty>
          )}
          {idv && !idv.verified && idv.required ? (
            <div className={s.actions}>
              <Link className={s.btn} href="/connect?verify=1&redirect=%2Fdashboard">
                {t('Verify with ZKPassport')}
              </Link>
            </div>
          ) : null}
          <ReadLine st={acct.identity} now={now} what={t('Identity')} />
        </section>

        <section aria-labelledby="ac-beta">
          <H2 id="ac-beta" src={['server']} aside={<Link href="/beta">{t('Open the beta')}</Link>}>
            {t('Closed cUSDC beta')}
          </H2>
          {b ? (
            <dl className={s.kv}>
              <dt>{t('State')}</dt>
              <dd>
                <strong>{t(member?.title ?? summary.value)}</strong>
                <div className={s.muted}>{t(member?.sub ?? summary.sub, { ...summary.vars, date: member?.date ? day(Date.parse(member.date)) : '' })}</div>
              </dd>
              <dt>{t('cUSDC in this account')}</dt>
              <dd>{t(BETA_HOLD[b.visibility])}</dd>
              {!b.member ? (
                <>
                  <dt>{t('Your request')}</dt>
                  <dd>{b.reserved ? t('An invitation is reserved for this account') : b.request === 'pending' ? t('Sent, waiting for an answer') : b.request === 'approved' ? t('Approved') : b.request === 'declined' ? t('Declined') : t('None')}</dd>
                </>
              ) : null}
            </dl>
          ) : (
            <Empty>{acct.beta.status === 'retrying' ? t('Could not be read yet. Trying again.') : t('Reading')}</Empty>
          )}
          <ReadLine st={acct.beta} now={now} what={t('Closed cUSDC beta')} />
        </section>
      </div>

      <div className={s.stack}>
        <aside aria-labelledby="ac-wallet">
          <H2 id="ac-wallet" src={['local']}>
            {t('Private wallet')}
          </H2>
          <dl className={s.kv}>
            <dt>{t('State')}</dt>
            <dd>{t(walletWord)}</dd>
            <dt>{t('Network')}</dt>
            <dd>{mainnet ? t('Aztec Alpha') : t('Aztec test network')}</dd>
            <dt>{t('Aztec address')}</dt>
            <dd>
              {aztecAddress ? (
                <>
                  <span className={s.mono}>{short(aztecAddress, 8)}</span> <CopyButton value={aztecAddress} label={t('Copy Aztec address')} />
                </>
              ) : (
                <span className={s.muted}>{t('Shown when the private wallet is open')}</span>
              )}
            </dd>
          </dl>
          <p className={s.note}>{t('Your keys, notes and proofs stay in this browser’s encrypted storage.')}</p>
        </aside>

        <aside aria-labelledby="ac-svc">
          <H2 id="ac-svc" src={['server']} aside={<Link href="/status">{t('Status')}</Link>}>
            {t('Ledger Chat')}
          </H2>
          {svc ? (
            <dl className={s.kv}>
              <dt>{t('State')}</dt>
              <dd>{svc.maintenance ? t('In maintenance') : t(SERVICE_WORD[svc.overall])}</dd>
              <dt>{t('Version')}</dt>
              <dd className={s.mono}>{svc.commit ?? '—'}</dd>
              <dt>{t('Checked by the server')}</dt>
              <dd>{svc.checkedAt ? new Date(svc.checkedAt).toLocaleTimeString() : '—'}</dd>
            </dl>
          ) : (
            <Empty>{acct.service.status === 'retrying' ? t('Could not be read yet. Trying again.') : t('Reading')}</Empty>
          )}
          <ReadLine st={acct.service} now={now} what={t('Ledger Chat')} />
        </aside>

        <p className={s.note}>{t('Read from our server, which already keeps these facts about your account. This page sends it nothing from this device.')}</p>
      </div>
    </div>
  );
}
