import { cookies, headers } from 'next/headers';
import { ConnectEntry } from '@/components/connect/ConnectEntry';
import { FIRST_PRESS_SCRIPT } from '@/lib/connect/first-press-script';
import { getT } from '@/lib/i18n/server';
import { byInvitation } from '@/lib/selfhost/access';

/** Somebody who may be signed in already is on the way to the chat: the buttons to sign in are not shown to them. */
export default async function Page() {
  const t = await getT(), signedIn = (await cookies()).has('hl_session'), nonce = (await headers()).get('x-nonce') || '';
  return (
    <>
      {/* On a server that is not ledgerchat.org, before somebody makes a passkey that would open nothing (lib/selfhost/access.ts). */}
      {byInvitation() && !signedIn ? (
        <p className="bg-ink px-4 py-2 text-center text-sm text-paper" data-testid="by-invitation">
          {t('Accounts here are opened with an invitation. With your link open on this device, go on. If you already have an account, sign in.')}
        </p>
      ) : null}
      {/* Before the buttons, so that no press comes before it. */}
      {signedIn ? null : <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: FIRST_PRESS_SCRIPT }} />}
      <ConnectEntry signedIn={signedIn} />
    </>
  );
}
