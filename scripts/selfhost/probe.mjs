/**
 * Whether a part of this server answers, and is what it should be. `./ledgerchat doctor` runs it inside the app; it needs only Node.js 22.
 *
 *   node scripts/selfhost/probe.mjs wire <ws://… or wss://…> <https://origin>    the message server greets with its name
 *   node scripts/selfhost/probe.mjs relay <http://… or https://…>                the relay answers, and says that it wakes devices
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [what, url, origin] = process.argv.slice(2);
  const wrong = what === 'wire' ? await greets(url, origin) : what === 'relay' ? await relays(url) : 'wire or relay';
  if (wrong) { console.error(wrong); process.exitCode = 1; }
  // A WebSocket that did not close would keep this open.
  setTimeout(() => process.exit(), 200).unref();
}
