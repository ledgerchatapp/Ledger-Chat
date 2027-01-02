/**
 * lib/support/tell-person.ts (server only): who opened a ticket in the app hears that Ledger Chat answered (2 Jan 2027).
 *
 * Until now they had to open Support again to find out. A notification to their own devices, which opens that ticket, and
 * the event «support» for the screen that is already open. Neither carries what was written. A ticket that came by email
 * has no account: its answer goes to the email (mail.ts). Best effort, and after the write: the answer is already saved.
 */
import { publishUserEvent } from '@/lib/events/publish';
import { notifyOwnDevices } from '@/lib/push/notifyOwnDevices';

/** An answer is still worth reading the next day, on a phone that was off. */
const ONE_DAY = 86_400;

export async function tellPerson(t: { id: string; ref: string; wallet: string }, what: 'answer' | 'state'): Promise<void> {
  if (!/^0x[0-9a-f]{40}$/i.test(t.wallet)) return;
  await Promise.all([
    publishUserEvent([t.wallet.toLowerCase()], 'support'),
    what === 'answer' ? notifyOwnDevices(t.wallet, { title: 'Ledger Chat answered you', body: `Ticket ${t.ref}`, url: `/support?ticket=${t.id}`, ttl: ONE_DAY }) : false,
  ]).catch(() => undefined);
}
