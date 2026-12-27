/**
 * lib/direct/code.ts: what one device shows the other to open a direct link (docs/protocol/DIRECT_SPEC.md §2).
 *
 * WebRTC describes a connection in some 600 characters of SDP. Only four things in it change from one device to another: a name, a
 * password, the fingerprint of its key and where it is on the network. Those go in the picture, as bytes, and the rest is written
 * again on the other side. A smaller picture is read from further away and with worse cameras.
 *
 * Whoever reads one of these reads something from outside: there is one way to write each code, and anything else is refused.
 */
export type Kind = 'offer' | 'answer';
export interface Place { host: string; port: number }
export interface Code {
  kind: Kind;
  /** A number chosen for this link. An answer carries the one of the offer it answers. */
  id: string;
  ufrag: string;
  pwd: string;
  /** SHA-256 of the certificate, 64 hexadecimal digits. What makes the link safe: a device with another key is refused. */
  print: string;
  places: Place[];
}

/** «Ledger Chat, direct, version 1». In capitals, like the rest: a QR code keeps those in two thirds of the space. */
export const PREFIX = 'LCD1:';
export const MAX_PLACES = 6;
const LONGEST = 700;
const ICE = /^[A-Za-z0-9+/]+$/, PRINT = /^[0-9a-f]{64}$/, ID = /^[0-9a-f]{16}$/;
const LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/;

// ── base 45 (RFC 9285): the alphabet a QR code keeps best ────────────────────
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
export function to45(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 2) {
    const two = i + 1 < b.length;
    let n = two ? b[i] * 256 + b[i + 1] : b[i];
    for (let k = 0; k < (two ? 3 : 2); k++) { s += ALPHABET[n % 45]; n = Math.floor(n / 45); }
  }
  return s;
}
export function from45(s: string): Uint8Array | null {
  if (s.length % 3 === 1) return null;
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 3) {
    const d = [...s.slice(i, i + 3)].map((c) => ALPHABET.indexOf(c));
    if (d.some((x) => x < 0)) return null;
    const n = d[0] + d[1] * 45 + (d[2] ?? 0) * 2025;
    if (d.length === 3) { if (n > 0xffff) return null; out.push(n >> 8, n & 255); } else { if (n > 0xff) return null; out.push(n); }
  }
  return Uint8Array.from(out);
}

// ── places on the network ────────────────────────────────────────────────────
const hexBytes = (h: string): number[] => (h.match(/../g) ?? []).map((x) => parseInt(x, 16));
const bytesHex = (b: ArrayLike<number>): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

function v4(host: string): number[] | null {
  const p = host.split('.');
  return p.length === 4 && p.every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && Number(x) < 256) ? p.map(Number) : null;
}
function v6(host: string): number[] | null {
  if (!/^[0-9a-f:]+$/i.test(host) || (host.match(/::/g) ?? []).length > 1 || host.includes(':::')) return null;
  const [a, b] = host.split('::'), left = a ? a.split(':') : [], right = b ? b.split(':') : [];
  const gap = 8 - left.length - right.length;
  if (host.includes('::') ? gap < 1 : left.length !== 8) return null;
  const all = [...left, ...Array.from({ length: host.includes('::') ? gap : 0 }, () => '0'), ...right];
  return all.every((x) => /^[0-9a-f]{1,4}$/i.test(x)) ? all.flatMap((x) => { const n = parseInt(x, 16); return [n >> 8, n & 255]; }) : null;
}
const v6Text = (b: ArrayLike<number>): string => Array.from({ length: 8 }, (_, i) => (b[i * 2] * 256 + b[i * 2 + 1]).toString(16)).join(':');
/** Only of the same network: a code never makes this device knock on a door of the internet. */
function near(kind: number, b: number[]): boolean {
  if (kind === 4) return b[0] === 10 || (b[0] === 172 && b[1] >= 16 && b[1] < 32) || (b[0] === 192 && b[1] === 168) || (b[0] === 169 && b[1] === 254) || (b[0] === 100 && b[1] >= 64 && b[1] < 128);
  if (kind === 6) return (b[0] & 0xfe) === 0xfc || (b[0] === 0xfe && (b[1] & 0xc0) === 0x80);
  return true;
}
function placeBytes(p: Place): number[] | null {
  if (!Number.isInteger(p.port) || p.port < 1 || p.port > 65535) return null;
  const local = LOCAL.exec(p.host.toLowerCase());
  const [kind, b] = local ? [1, hexBytes(local.slice(1).join(''))] as const : v4(p.host) ? [4, v4(p.host)!] as const : [6, v6(p.host)] as const;
  return b && near(kind, b) ? [kind, ...b, p.port >> 8, p.port & 255] : null;
}

// ── the code ─────────────────────────────────────────────────────────────────

export function write(c: Code): string {
  if (!ID.test(c.id) || !PRINT.test(c.print) || !ICE.test(c.ufrag) || !ICE.test(c.pwd) || c.ufrag.length < 4 || c.ufrag.length > 64 || c.pwd.length < 22 || c.pwd.length > 128) throw new Error('direct: this browser describes itself in another way');
  const places = c.places.map(placeBytes).filter((x): x is number[] => !!x).slice(0, MAX_PLACES);
  if (!places.length) throw new Error('direct: no network');
  const text = (s: string) => [s.length, ...[...s].map((x) => x.charCodeAt(0))];
  return PREFIX + to45(Uint8Array.from([c.kind === 'offer' ? 1 : 2, ...hexBytes(c.id), ...hexBytes(c.print), ...text(c.ufrag), ...text(c.pwd), places.length, ...places.flat()]));
}

/** The code, or null when it is not exactly one of ours. Never throws. */
export function read(s: unknown): Code | null {
  if (typeof s !== 'string' || s.length > LONGEST || !s.startsWith(PREFIX)) return null;
  const b = from45(s.slice(PREFIX.length));
  if (!b) return null;
  let i = 0;
  const take = (n: number): Uint8Array => { const x = b.subarray(i, i + n); i += n; return x; };
  const text = (): string => String.fromCharCode(...take(b[i++] ?? 0));
  const kind = b[i++];
  if (kind !== 1 && kind !== 2) return null;
  const id = bytesHex(take(8)), print = bytesHex(take(32)), ufrag = text(), pwd = text(), n = b[i++];
  if (!(n >= 1 && n <= MAX_PLACES)) return null;
  const places: Place[] = [];
  for (let k = 0; k < n; k++) {
    const what = b[i++], a = Array.from(take(what === 4 ? 4 : 16)), port = (b[i++] << 8) | b[i++];
    if (what !== 1 && what !== 4 && what !== 6) return null;
    const h = bytesHex(a);
    places.push({ host: what === 4 ? a.join('.') : what === 6 ? v6Text(a) : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`, port });
  }
  const c: Code = { kind: kind === 1 ? 'offer' : 'answer', id, ufrag, pwd, print, places };
  // Written again it has to be the same: too short, too long, or with something the writer would not have put, it is not.
  try { return i === b.length && write(c) === s ? c : null; } catch { return null; }
}

// ── to and from what the browser says ────────────────────────────────────────

const line = (sdp: string, name: string): string | null => new RegExp(`^a=${name}:(.*)$`, 'm').exec(sdp)?.[1].trim() ?? null;

/** Takes from a description of the browser (a link with only a data channel) what goes in the picture. */
export function fromSdp(kind: Kind, id: string, sdp: string): Code {
  const print = /^sha-256 ([0-9A-Fa-f:]{95})$/.exec(line(sdp, 'fingerprint') ?? '')?.[1].replace(/:/g, '').toLowerCase() ?? '';
  const places: Place[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host\b.*$/gim)) if (!places.some((p) => p.host === m[1] && p.port === Number(m[2]))) places.push({ host: m[1], port: Number(m[2]) });
  // IPv4 first: it is what a shared phone or a router with no internet gives, and there is room for six.
  places.sort((a, b) => Number(a.host.includes(':')) - Number(b.host.includes(':')));
  return { kind, id, ufrag: line(sdp, 'ice-ufrag') ?? '', pwd: line(sdp, 'ice-pwd') ?? '', print, places };
}

/** The description the other browser would have sent. */
export function toSdp(c: Code): string {
  const print = c.print.toUpperCase().match(/../g)!.join(':');
  return [
    'v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    ...c.places.map((p, i) => `a=candidate:${i + 1} 1 udp ${(126 * 2 ** 24) + ((65535 - i) * 256) + 255} ${p.host} ${p.port} typ host generation 0`),
    `a=ice-ufrag:${c.ufrag}`, `a=ice-pwd:${c.pwd}`, `a=fingerprint:sha-256 ${print}`, `a=setup:${c.kind === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
  ].join('\r\n');
}
