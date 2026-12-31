/**
 * lib/site/test-copy.ts: a second copy of the app, at another address, to try with real phones what is not for everybody yet
 * (docs/wire/COPIA_DE_PRUEBA.md). It has a database, a memory and people of its own.
 *
 * LEDGER_TEST_COPY is its address, and it is read when the app is built (next.config.js, Dockerfile): the app then says so on every
 * page, search engines are asked to leave it out, and it takes requests from its own pages and not from ledgerchat.org's.
 * Empty, as on ledgerchat.org, nothing here does anything.
 */
import { selfHost } from './self-host';

/** The origin of the test copy that this build is, or null. */
export function testCopy(v: string | undefined = process.env.NEXT_PUBLIC_TEST_COPY): string | null {
  return v || null;
}

/** The name of this site: what wallets are given to open it in their own browser, and what the app writes under its name. */
export function appHost(copy: string | null = testCopy() ?? selfHost()): string {
  return copy ? new URL(copy).host : 'ledgerchat.org';
}
