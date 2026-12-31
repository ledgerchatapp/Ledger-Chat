/**
 * Whether a part of this server answers, and is what it should be. `./ledgerchat doctor` runs it inside the app; it needs only Node.js 22.
 *
 *   node scripts/selfhost/probe.mjs wire <ws://… or wss://…> <https://origin>    the message server greets with its name
 *   node scripts/selfhost/probe.mjs relay <http://… or https://…>                the relay answers, and says that it wakes devices
 *   node scripts/selfhost/probe.mjs sfu <http://…>                               the server of the group calls works, and takes CALL_SFU_TOKEN
 */
import { pathToFileURL } from 'node:url';

const MS = 10_000;
/** The first thing that the message server says has its name (engine/crates/wire-server). Nothing is sent to it. */
export function greets(url, origin) {
  return new Promise((ok) => {
    const ws = new WebSocket(url, { headers: { origin } });
    const end = (v) => { clearTimeout(late); try { ws.close(); } catch { /* it was not open */ } ok(v); };
    const late = setTimeout(() => end('no answer'), MS);
    ws.binaryType = 'arraybuffer';
    ws.onmessage = ({ data }) => end(Buffer.from(data).includes('org.ledgerchat.wire') ? null : 'something else answers there');
    ws.onerror = () => end('refused');
  });
}
export async function relays(url) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/v0/info`, { signal: AbortSignal.timeout(MS) });
    const i = res.ok ? await res.json() : null;
    if (!String(i?.protocol ?? '').startsWith('ledger-relay/')) return 'something else answers there';
    if (!i.capabilities?.signalling) return 'it does not set calls up';
    return i.capabilities.push ? null : `it wakes no devices (${i.pushNeeds ?? 'unknown reason'})`;
  } catch { return 'no answer'; }
}

/** It says how it is to whoever has its secret, which is also what the app needs. */
export async function hands(url, token = process.env.CALL_SFU_TOKEN ?? '') {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/counts`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(MS) });
    if (res.status === 401) return 'it does not take the secret of the app';
    const i = res.ok ? await res.json() : null;
    return Number.isInteger(i?.sessions) && i.use?.length ? null : 'something else answers there';
  } catch { return 'no answer'; }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [what, url, origin] = process.argv.slice(2);
  const wrong = what === 'wire' ? await greets(url, origin) : what === 'relay' ? await relays(url) : what === 'sfu' ? await hands(url) : 'wire, relay or sfu';
  if (wrong) { console.error(wrong); process.exitCode = 1; }
  // A WebSocket that did not close would keep this open.
  setTimeout(() => process.exit(), 200).unref();
}
