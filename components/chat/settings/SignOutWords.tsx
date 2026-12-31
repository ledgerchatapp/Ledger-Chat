'use client';
/** What signing out means. For who came in with a wallet and has not verified, also until when that opens the chat again (31 Dec 2026). */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { ethereumAccessOpen } from '@/lib/access/ethereum-wallet';
import { isPasskeySession } from '@/lib/g8/passkeySession';
import { getSelfLink } from '@/lib/link/channel';
import { personhoodVerifyUrl } from '@/lib/personhood/config';

export function SignOutWords({ address }: { address: string }) {
  const t = useT(), money = useMoneyInApp();
  const [verified, setVerified] = useState<boolean | null>(null);
  const byWallet = money && !chatWithoutDocument() && !isPasskeySession(address) && !getSelfLink(address);
  useEffect(() => {
    if (byWallet) void fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).then((r) => r.json()).then((s) => setVerified(typeof s?.verified === 'boolean' ? s.verified : null)).catch(() => {});
  }, [byWallet]);
  const open = ethereumAccessOpen(), must = byWallet && verified === false;
  return <>
    {/* Once the date has passed, the same wallet is no longer enough: not said unless it is known to be. */}
    {!byWallet || open || verified ? t('This ends your session on this device and disconnects your wallet. Your chats stay in your encrypted inbox; sign in again with the same wallet to see them.')
      : t('Entering without verifying has ended. Your account, your messages on this device and your money are still yours: verify once and carry on, or open your private wallet to take your money out.')}
    {must && open ? <span className="mt-3 block" data-testid="sign-out-until"><b>{t('Entering without verifying ends on 31 December')}.</b> {t('From 1 January, the chat opens only after verifying with ZKPassport. Your private wallet still opens so you can take your money out: your balance stays in your Aztec account.')}</span> : null}
    {must ? <a className="mt-2 inline-flex min-h-[44px] items-center font-semibold underline" href={personhoodVerifyUrl('')}>{t('Verify with ZKPassport')}</a> : null}
  </>;
}
