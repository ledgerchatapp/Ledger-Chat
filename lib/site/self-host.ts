/**
 * lib/site/self-host.ts: Ledger Chat on somebody else's server (selfhost/README.md).
 *
 * LEDGER_SELF_HOST is its address, and it is read when the app is built (scripts/self-host.js, next.config.js, Dockerfile). Then:
 *   - the messages, the calls and the files go through that server alone, and nothing falls back to a public one;
 *   - there is no wallet and no payment: the cUSDC beta belongs to ledgerchat.org, with its members and its limits;
 *   - the pages that speak for ledgerchat.org (its landing, its terms, its privacy policy) lead to /server, which says who runs
 *     this one and what it can see (lib/site/self-host-routes.ts). The terms of another service, shown as its own, would be false;
 *   - opening an account needs an invitation from whoever runs it, unless they decide otherwise (lib/selfhost/access.ts).
 * Empty, as on ledgerchat.org, nothing here does anything. Every page loads this file, so it imports nothing.
 *
 * What a page shows only there asks for `process.env.NEXT_PUBLIC_SELF_HOST` by its name, and not for selfHost(): the build writes its value in
 * that place, and on ledgerchat.org what is behind it does not travel at all (perf/budgets.json).
 */

/** The origin of the server that this build is for, or null on ledgerchat.org. */
export function selfHost(v: string | undefined = process.env.NEXT_PUBLIC_SELF_HOST): string | null {
  return v || null;
}

/**
 * The texts of the app send people to ledgerchat.org. On another server that would be the wrong door. Only the name as a word of its own: not
 * help@ledgerchat.org, nor relay.ledgerchat.org. The expression is in here, and not above, because outside it would travel in every page.
 */
export function withHost(text: string, at: string | null = selfHost()): string {
  return at && text.includes('ledgerchat.org') ? text.replace(/(?<![\w.@-])(?:www\.)?ledgerchat\.org(?![\w-]|\.\w)/g, new URL(at).host) : text;
}
