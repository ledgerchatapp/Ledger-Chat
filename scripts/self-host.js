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

/**
 * What the programs that a page leaves running may do on that server: workers, and the worker of the alerts. A browser takes their policy from
 * the file that they come in, and not from the page (lib/security/doors.ts), and one of them has the key of the messages. The door gives the
 * same one with the files that it serves by itself (selfhost/door/Caddyfile).
 */
module.exports.workerPolicy = (at) => `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; connect-src 'self' ${at.replace(/^http/, 'ws')} blob: data:; object-src 'none'; base-uri 'none'`;
