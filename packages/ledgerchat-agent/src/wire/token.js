// Ten minutes of permission to reach Ledger Chat's own message server, for the agent key, and where that server is
// (POST {appUrl}/api/agents/wire-token). It also says which network the chat is on.
import { AgentCredentialSource, CredentialUnavailableError } from '../credentials.js';

export const WIRE_TOKEN_PATH = '/api/agents/wire-token';

/** Only an encrypted connection, or one inside this computer. */
export function serverUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch { return null; }
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'wss:' && !(u.protocol === 'ws:' && here)) return null;
  return u.username || u.password || u.search || u.hash ? null : u.href;
}

export class WireTokenSource extends AgentCredentialSource {
  constructor(o) {
    super({ ...o, path: WIRE_TOKEN_PATH, read: (body) => {
      const url = serverUrl(body?.url), exp = Number.isInteger(body?.expiresAt) ? body.expiresAt : NaN;
      if (!url || !Number.isFinite(exp) || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(String(body?.token))) throw new CredentialUnavailableError(200, 'MALFORMED');
      // The key of the log of accounts: it comes from the web app, and never from the message server, which is the one that it watches.
      const log = body.log ?? null;
      if (log !== null && !/^[0-9a-f]{64}$/i.test(String(log))) throw new CredentialUnavailableError(200, 'MALFORMED');
      return { token: body.token, url, log, expiresAtSeconds: BigInt(exp) };
    } });
  }
}

/**
 * Whether Ledger Chat talks over its own network now. A server from before that network has no such page. Anything else (no
 * internet, a revoked agent) is not an answer, and is thrown as it is.
 */
export async function chatIsOnWire(tokens) {
  try {
    await tokens.credential();
    return true;
  } catch (e) {
    if (e instanceof CredentialUnavailableError && e.status === 404) return false;
    throw e;
  }
}
