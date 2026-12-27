/**
 * lib/nearby/bridge.ts: the channel between the page and the Android app (scripts/android/java/near/Page.java).
 *
 * Chrome gives the page a port in a message whose origin is the app's name, and no web page can put that name on a message.
 * The app only gets closed notes and the marks to look for. What it says is taken as what it is: words from outside.
 */
export const APP = 'org.ledgerchat.app';
/** A link the page can open and the app answers: it asks the person, and then Android asks too. */
export const TURN_ON = `intent:#Intent;action=${APP}.NEARBY;package=${APP};end`;

export type Why = 'ok' | 'starting' | 'bluetooth' | 'permission' | 'none' | 'busy' | 'off';
export interface AppState { on: boolean; why: Why; near: number; carried: number; waiting: number }
export type FromApp =
  | ({ op: 'state' } & AppState)
  | { op: 'notes'; items: Array<{ id: string; note: string }> }
  | { op: 'kept'; id: string; ids: string[]; all: boolean };
export interface Bridge {
  post(m: Record<string, unknown>): boolean;
  listen(f: (m: FromApp) => void): () => void;
}

const WHYS: ReadonlySet<string> = new Set<Why>(['ok', 'starting', 'bluetooth', 'permission', 'none', 'busy', 'off']);
const HEX = /^[0-9a-f]{1,16}$/, NOTE = /^[A-Za-z0-9+/]{482}==$|^[A-Za-z0-9+/]{483}=$|^[A-Za-z0-9+/]{484}$/;
const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, 100_000) : 0);

/** One message of the app, or null when it is not one. */
export function readFromApp(data: unknown): FromApp | null {
  if (typeof data !== 'string' || data.length > 400_000) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(data) as Record<string, unknown>; } catch { return null; }
  if (!m || typeof m !== 'object' || m.v !== 1) return null;
  if (m.op === 'state') return { op: 'state', on: m.on === true, why: WHYS.has(m.why as string) ? (m.why as Why) : 'busy', near: count(m.near), carried: count(m.carried), waiting: count(m.waiting) };
  if (m.op === 'notes' && Array.isArray(m.items)) {
    const items = (m.items as Array<Record<string, unknown>>).filter((x) => typeof x?.id === 'string' && HEX.test(x.id) && typeof x.note === 'string' && NOTE.test(x.note)).slice(0, 64);
    return { op: 'notes', items: items.map((x) => ({ id: x.id as string, note: x.note as string })) };
  }
  if (m.op === 'kept' && typeof m.id === 'string' && Array.isArray(m.ids)) return { op: 'kept', id: m.id, ids: (m.ids as unknown[]).filter((x): x is string => typeof x === 'string' && HEX.test(x)).slice(0, 8), all: m.all === true };
  return null;
}

export const fromApp = (origin: string, host: string): boolean => origin === `android-app://${host}/${APP}`;

let port: MessagePort | null = null;
let started = false;
const listeners = new Set<(m: FromApp) => void>();

/** Once for each page. The app asks again until somebody answers, so it does not matter which of the two is ready first. */
export function startBridge(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('message', (e) => {
    if (!fromApp(e.origin, window.location.hostname) || !e.ports[0]) return;
    port?.close();
    port = e.ports[0];
    port.onmessage = (x) => { const m = readFromApp(x.data); if (m) for (const f of [...listeners]) f(m); };
    port.postMessage('{"v":1,"op":"hello"}');
  });
}
export const bridge: Bridge = {
  post: (m) => { if (!port) return false; port.postMessage(JSON.stringify({ v: 1, ...m })); return true; },
  listen: (f) => { startBridge(); listeners.add(f); return () => { listeners.delete(f); }; },
};
