/**
 * The address of a test copy, checked while the app is built (lib/site/test-copy.ts). A mistake here stops the build: a copy that took
 * itself for ledgerchat.org, or ledgerchat.org for a copy, would refuse the requests of its own pages.
 */
module.exports = function testCopyAt(v) {
  if (!v) return '';
  let u;
  try { u = new URL(v); } catch { u = null; }
  const ours = u && (u.hostname === 'ledgerchat.org' || u.hostname.endsWith('.ledgerchat.org'));
  if (!u || u.protocol !== 'https:' || u.origin !== v.replace(/\/$/, '') || ours) {
    throw new Error(`LEDGER_TEST_COPY has to be an https address with nothing behind it, and not one of ledgerchat.org: ${v}`);
  }
  return u.origin;
};
