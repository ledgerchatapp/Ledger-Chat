/**
 * lib/site/test-copy.ts: a second copy of the app, at another address, to try with real phones what is not for everybody yet
 * (docs/wire/COPIA_DE_PRUEBA.md). It has a database, a memory and people of its own.
 *
 * LEDGER_TEST_COPY is its address, and it is read when the app is built (next.config.js, Dockerfile): the app then says so on every
 * page, search engines are asked to leave it out, and it takes requests from its own pages and not from ledgerchat.org's.
 * Empty, as on ledgerchat.org, nothing here does anything.
 */

/** The origin of the test copy that this build is, or null. */
export function testCopy(v: string | undefined = process.env.NEXT_PUBLIC_TEST_COPY): string | null {
  return v || null;
}

/** The name that wallets are given to open this app in their own browser. */
export function appHost(copy: string | null = testCopy()): string {
  return copy ? new URL(copy).host : 'ledgerchat.org';
}
