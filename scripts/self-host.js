/**
 * The address of a server of somebody else's, checked while the app is built (lib/site/self-host.ts). A mistake here stops the build:
 * the app would refuse the requests of its own pages, and its passkeys would belong to another address.
 */
module.exports = function selfHostAt(v, testCopy = '') {
  if (!v) return '';
  let u;
  try { u = new URL(v); } catch { u = null; }
  const ours = u && (u.hostname === 'ledgerchat.org' || u.hostname.endsWith('.ledgerchat.org'));
  // A passkey is tied to a name. A number has none.
  const number = u && (/^[\d.]+$/.test(u.hostname) || u.hostname.startsWith('['));
  if (!u || u.protocol !== 'https:' || u.origin !== v.replace(/\/$/, '') || ours || number) {
    throw new Error(`LEDGER_SELF_HOST has to be an https address with a name and nothing behind it, and not one of ledgerchat.org: ${v}`);
  }
  if (testCopy) throw new Error('LEDGER_SELF_HOST and LEDGER_TEST_COPY are two different things: set one of them');
  return u.origin;
};
