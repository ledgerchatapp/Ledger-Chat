/**
 * lib/wire/config.ts: whether this build of the app talks through our own message engine, and where its server is.
 *
 * It is decided when the app is built, for everybody at once. The two networks do not talk to each other, so a switch for each
 * person, or for some of them, would leave people without their contacts (decision E11 of the plan). Off unless both are set.
 */
export interface WireConfig { url: string }

export function wireConfig(env: { on?: string; url?: string } = { on: process.env.NEXT_PUBLIC_WIRE, url: process.env.NEXT_PUBLIC_WIRE_URL }): WireConfig | null {
  if (env.on !== 'on' || !env.url) return null;
  let u: URL;
  try { u = new URL(env.url); } catch { return null; }
  const here = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  // In the clear only on this machine.
  if (u.protocol !== 'wss:' && !(u.protocol === 'ws:' && here)) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  return { url: u.href };
}
