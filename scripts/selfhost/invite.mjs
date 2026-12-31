/**
 * node scripts/selfhost/invite.mjs [people] [days]
 *
 * A link to open accounts on this server (lib/selfhost/invite-code.js). `./ledgerchat invite` runs it inside the app, which has the key.
 * The code goes after the #: it reaches no log, and the preview of the link does not see it.
 */
import { createRequire } from 'node:module';

const { makeInvite } = createRequire(import.meta.url)('../../lib/selfhost/invite-code.js');
const at = process.env.LEDGER_SELF_HOST;
const [people = '1', days = '7'] = process.argv.slice(2);
try {
  if (!at) throw new Error('LEDGER_SELF_HOST is not set: this is not a server of your own');
  console.log(`${new URL(at).origin}/server#invite=${makeInvite({ key: process.env.SELF_HOST_INVITE_KEY, people: Number(people), days: Number(days) })}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
