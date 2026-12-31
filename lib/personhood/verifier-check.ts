/**
 * lib/personhood/verifier-check.ts (server only): can the ZKPassport verifier of this server be used?
 *
 * 5 Dec 2026: this check used a loader of its own, which failed in production and reported "could not be loaded" while real
 * verifications answered 200. It runs the verification's own code path: the same loader (loadZkPassportSdk) and the same query
 * builder, without a proof. Read by /status, by /api/health and by the watch that tells the operator (lib/ops/watch.ts): on
 * 31 Dec 2026 it was broken for half a day and only /status knew.
 */
import { applyPersonhoodQuery, personhoodDomain, personhoodRequired } from './config';
import { loadZkPassportSdk } from './verify';

export type VerifierState = 'ready' | 'broken' | 'loading' | 'off';
const LOAD_MS = 90_000; const AGAIN_MS = 60_000;
let last: { at: number; ok: boolean } | undefined;
let pending: Promise<void> | null = null;

/** Loading the SDK takes from 1 to about 20 s on a cold server; it runs in the background. */
function start(): void {
  if (pending) return;
  pending = (async () => {
    // require() of the SDK is synchronous: let this answer leave first, then load.
    await new Promise((r) => setTimeout(r, 0));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('timeout')), LOAD_MS); });
      const mod = await Promise.race([loadZkPassportSdk(), late]);
      const zk = new mod.ZKPassport(personhoodDomain());
      applyPersonhoodQuery(zk.createQuery(), null, 'hlp1-status-check').done();
      last = { at: Date.now(), ok: true };
    } catch (e) {
      last = { at: Date.now(), ok: false };
      console.error('[status] ZKPassport verifier check failed:', String((e as Error)?.message || e).slice(0, 160));
    } finally {
      clearTimeout(timer);
      pending = null;
    }
  })();
}

/** Answers at once. A success is kept; a failure is checked again after a minute. */
export function verifierState(): VerifierState {
  if (!personhoodRequired()) return 'off';
  if (!last || (!last.ok && Date.now() - last.at > AGAIN_MS)) start();
  return !last ? 'loading' : last.ok ? 'ready' : 'broken';
}
