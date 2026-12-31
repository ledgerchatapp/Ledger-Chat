/**
 * «Yes, it is mine» asks first who is holding the phone (docs/design/SAME_PERSON.md): Face ID, with a passkey of this account.
 *
 * It used the way that opens the keys of the account, and threw away what it got. That way needs more than a face: the secret of the
 * passkey, a question to our server about that passkey, and a piece of the app that is downloaded then and that a deploy removes. With
 * any of them missing, Face ID passed, the yes was lost, and the question came back at each press without saying why (31 Dec 2026).
 *
 * Now, with the passkey of the account known on this device, only that one is asked for and nothing else is needed. Without it, whichever
 * passkey answers has to open this account: on a phone shared by two people, the other person's says nothing about yours.
 */
import { forgetPasskeyCredentials, isPasskeySession, knownPasskeysFor, unlockPasskeyFor } from '@/lib/g8/passkeyAccount';
import { confirmWithPasskey, lockRpId } from '@/lib/security/app-lock';
import type { WebAuthnApi } from '@/lib/aztec/wallet/passkey';

const failed = (name: string, message: string) => Object.assign(new Error(message), { name });

/** Resolves when it is the owner. An account opened with a wallet has no passkey to ask for: a tap, as before. */
export async function confirmOwner(address: string | null | undefined): Promise<void> {
  if (!address || !isPasskeySession(address)) return;
  const known = knownPasskeysFor(address);
  if (known) {
    // Nothing is waited for before it: Safari on iOS opens Face ID only right after the tap.
    const said = await confirmWithPasskey(undefined, undefined, undefined, known);
    if (said === 'ok') return;
    // Closed, or deleted from the keychain, which the browser does not tell apart: the next press offers all of them.
    if (said !== 'unavailable') forgetPasskeyCredentials(address);
    throw said === 'cancelled' ? failed('NotAllowedError', 'CLOSED') : failed('PasskeyError', said.toUpperCase());
  }
  const api: WebAuthnApi = { create: (o) => navigator.credentials.create(o), get: (o) => navigator.credentials.get(o) };
  (await unlockPasskeyFor(api, lockRpId(window.location.hostname), address)).fill(0);
}

/** What went wrong with a passkey, in words for the person. Our own codes are not for them. Null: it is none of these. */
export function passkeyTrouble(t: (text: string) => string, e: unknown): string | null {
  const m = String((e as { message?: string } | null)?.message ?? '');
  if (/different Ledger Chat account/.test(m)) return t('That passkey belongs to a different Ledger Chat account.');
  if (m === 'DEVICE_RECORD_UNAVAILABLE') return t('Ledger Chat could not be reached to open the key of this passkey. Check your connection and try again.');
  if (m === 'DEVICE_RECORD') return t("This passkey's saved key could not be opened. Add this device again from your other device.");
  if (m === 'NO_PRF') return t('This passkey cannot derive a secret. Use iCloud Keychain, Google Password Manager, 1Password or a security key with PRF.');
  return null;
}

/** Why a yes did not get through. */
export function whyNotConfirmed(t: (text: string) => string, e: unknown): string {
  const { name, message } = (e ?? {}) as { name?: string; message?: string };
  if (name === 'NotAllowedError' || name === 'AbortError' || /not allowed|cancel|abort|reject/i.test(String(message ?? ''))) return t('Not confirmed.');
  return passkeyTrouble(t, e) ?? t('It could not be confirmed. Try again.');
}
