/**
 * lib/security/doors.ts: which servers a page of Ledger Chat may talk to, as the browser itself enforces it (the CSP of middleware.ts).
 *
 * On a server of one's own (selfhost/README.md), only that server. The messages, the calls and the files already go through it alone; with this,
 * a mistake of ours, a library or something put into a page cannot send anything anywhere else without the person seeing it: the browser does not
 * let it out. The workers take theirs from their own files (workerPolicy in scripts/self-host.js, and the door).
 *
 * On ledgerchat.org any https address is still possible: people choose their own Aztec node, and the wallet asks several. Closing it needs a
 * list for each page, measured first (docs/plan/soberania/PROMPT_2_INFRAESTRUCTURA_SOBERANA.md, B6-01).
 *
 * Two things are not covered, because browsers have no rule for them: the connection of a call (WebRTC), and leaving for another page, which the
 * person sees.
 */

/** What follows 'self' in connect-src, img-src and frame-src. `at` is the address of a server of one's own, or null on ledgerchat.org. */
export function doors(at: string | null): [connect: string, img: string, frame: string] {
  // Its sockets by name: some browsers take 'self' for https alone.
  return at ? [` ${at.replace(/^http/, 'ws')}`, '', ''] : [' https: wss:', ' https:', ' https:'];
}
