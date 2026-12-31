/**
 * lib/wire/held-token.ts: what happens to the chat when the web app is down (31 Dec 2026, attack W22 of docs/wire/ATAQUES.md).
 *
 * The message server does not need the web app, but each new connection needs its ten minutes of permission (lib/wire/token.ts). A phone
 * that goes from one network to another opens a new connection, so with the web app down it was left without messages at the first corner,
 * with a good permission thrown away a moment before.
 *
 * The web app is still asked first, every time, and its "no" is obeyed at once: an account that was closed does not come back with what it
 * had. Only when it does not answer is the permission in hand used, for as long as it was given and not a second more.
 */

/** The web app answered, and the answer is no. */
export class Refused extends Error {}

/** A web app that hangs still takes connections. Without this the chat waited as long as the browser does: minutes. */
export const WEB_ANSWERS_MS = 10_000;
/** The server allows a minute of difference between clocks. This does not count on it. */
const SPARE_MS = 15_000;

/** How long the permission was given for. By its own two dates, because the clock of a phone can be wrong by a year (W21). */
function lastsMs(token: string): number {
  try {
    const { iat, exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { iat?: unknown; exp?: unknown };
    return typeof iat === 'number' && typeof exp === 'number' && exp > iat ? (exp - iat) * 1000 : 0;
  } catch {
    return 0;
  }
}

/** `ask` throws `Refused` for a no, and anything else when there was no answer. One of these for each account that is open. */
export function holdToken(ask: () => Promise<string>, now: () => number = Date.now): () => Promise<string> {
  let held: { token: string; until: number } | null = null;
  return async () => {
    const asked = now();
    try {
      const token = await ask();
      held = { token, until: asked + lastsMs(token) - SPARE_MS };
      return token;
    } catch (e) {
      if (e instanceof Refused) held = null;
      if (held && now() < held.until) return held.token;
      held = null;
      throw e;
    }
  };
}

/** POST /api/wire/token. */
export async function askWeb(): Promise<string> {
  const res = await fetch('/api/wire/token', { method: 'POST', credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(WEB_ANSWERS_MS) });
  // 408 and 429 say "not now", which is not a no.
  if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new Refused(`no token: ${res.status}`);
  if (!res.ok) throw new Error(`no token: ${res.status}`);
  return ((await res.json()) as { token: string }).token;
}
