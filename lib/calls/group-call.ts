/**
 * Group calls (designs 163 and 172), wave 105, 27 Dec 2026. Ficha docs/plan/fichas/163-llamada-de-grupo.md,
 * approved by the operator's delegation (docs/plan/DECISIONES_2026-12-27.md): a WebRTC mesh through the
 * relay, with the signal carried by the group's own XMTP conversation. No media server, no room on our
 * server, no new route.
 *
 * Since 28 Dec 2026 two people whose apps can (`sfu` in their signals) meet at a server that hands on what it cannot open
 * (lib/calls/sfu), and not one with one. With anybody else in the same call it goes on as said above.
 *
 * This file is pure (no browser API, no SDK): the signal, who calls whom, who is in the call, who is
 * speaking and whether a call is going on in a group. lib/calls/group-call-session.ts runs it with
 * RTCPeerConnection; the screens only draw what it says.
 *
 * The signal is a hidden message in the group (`__SIGNAL_GCALL_V1__{json}`). Every client, also the
 * versions from before this one, hides and skips what starts with `__SIGNAL_` (isSystemSignal in
 * LedgerChatV2): it is never a bubble, a preview or a notification. Every member of the group can
 * read it (it is end-to-end encrypted to the group, like any message there); it carries the call's
 * id, who joins with which device, and the connection offers. Those offers only hold relay
 * candidates, because a group call always goes through the relay (iceTransportPolicy 'relay'),
 * whatever «Hide my IP address in calls» says: nobody in the group learns anybody's address.
 */

import { HYBRID_ENC_RE, HYBRID_PUB_RE } from '@/lib/crypto/hybrid-seal';
import { BOX_RE } from '@/lib/calls/sfu/keys';

export const GROUP_CALL_SIGNAL = '__SIGNAL_GCALL_V1__';

/** One beat from one person in the call (the announcer) says the call is still on. */
export const GROUP_CALL_BEAT_MS = 60_000;
/** Without a beat, a join or a reply for this long, a call is no longer shown as going on. */
export const GROUP_CALL_STALE_MS = 150_000;
/** A person whose connection has said nothing for this long has left the call. */
export const GROUP_CALL_PEER_SILENT_MS = 60_000;
/** XMTP posts in a group are refused above 10 000 characters (lib/xmtp/groups.ts, sendGroupMessage). */
export const GROUP_CALL_SIGNAL_MAX = 9_500;
/** Someone speaks above this level (0 to 1, the RMS of their sound), and keeps the word this long. */
export const SPEAKING_LEVEL = 0.04;
export const SPEAKER_HOLD_MS = 1_500;

const HEX = /^[0-9a-f]+$/;
const CALL_ID = /^[0-9a-f]{16}$/;
const DEV_ID = /^[0-9a-f]{12}$/;
const KEY = /^[0-9a-f]{1,128}:[0-9a-f]{12}$/;
/** In the list of one beat. A call may have more. */
const MAX_PEOPLE = 64;
const PLACE = /^[A-Za-z0-9_-]{8,128}$/;
/** So many secrets fit in one post. */
export const KEYS_AT_ONCE = 80;

export type GroupCallMedia = 'audio' | 'video';

interface SignalBase {
  /** The call: 16 hex characters, chosen by whoever started it. */
  call: string;
  /** The XMTP inbox of the sender, lower case. Checked against the message's own sender. */
  from: string;
  /** This joining of this device: 12 hex characters, new each time someone joins. */
  dev: string;
}
/** Where somebody's sound and picture are at the server, and the public key to give them a key with (lib/calls/sfu/keys.ts). */
export interface CloudPlace { s: string; pub: string }
export type GroupCallSignal =
  | (SignalBase & { t: 'join'; sfu?: CloudPlace })
  /** To who joins: I am here. With a server between us, my place at it, and my secret closed for them. */
  | (SignalBase & { t: 'here'; to: string; sfu?: { s: string; enc: string; box: string } })
  /** `n`: how many people, when they are more than a list holds. */
  | (SignalBase & { t: 'beat'; people: string[]; n?: number; sfu?: CloudPlace })
  | (SignalBase & { t: 'leave' })
  /** My secret for each of these devices, closed with the key of the two. */
  | (SignalBase & { t: 'keys'; e: Record<string, string> })
  /** I am at another place of the server: my network changed. */
  | (SignalBase & { t: 'move'; s: string })
  | (SignalBase & { t: 'offer' | 'answer'; to: string; sdp: string });

export const keyOf = (inbox: string, dev: string) => `${inbox}:${dev}`;
export const inboxOfKey = (key: string) => key.slice(0, key.lastIndexOf(':'));

/** 16 or 12 hex characters from a random source (crypto in the app, a seed in the tests). */
export function randomHex(chars: number, bytes: (n: number) => Uint8Array = defaultBytes): string {
  return Array.from(bytes(Math.ceil(chars / 2)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, chars);
}
function defaultBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function encodeGroupCallSignal(sig: GroupCallSignal): string {
  const base = { t: sig.t, call: sig.call, from: sig.from, dev: sig.dev };
  const body =
    sig.t === 'join' ? { ...base, ...(sig.sfu ? { sfu: sig.sfu } : {}) }
    : sig.t === 'here' ? { ...base, to: sig.to, ...(sig.sfu ? { sfu: sig.sfu } : {}) }
    : sig.t === 'beat' ? { ...base, people: sig.people, ...(sig.n ? { n: sig.n } : {}), ...(sig.sfu ? { sfu: sig.sfu } : {}) }
    : sig.t === 'keys' ? { ...base, e: sig.e }
    : sig.t === 'move' ? { ...base, s: sig.s }
    : sig.t === 'offer' || sig.t === 'answer' ? { ...base, to: sig.to, sdp: sig.sdp }
    : base;
  return GROUP_CALL_SIGNAL + JSON.stringify(body);
}

/**
 * The connection description as it goes to the group: relay candidates only, and without the address
 * each one was asked from (raddr), which a browser may write there. Everybody in the group can read
 * an offer, so what it says about this device's address is decided here, not left to the browser.
 */
export function relayOnlySdp(sdp: string): string {
  return sdp.split(/\r?\n/)
    .filter((l) => !l.startsWith('a=candidate:') || /\styp relay(\s|$)/i.test(l))
    .map((l) => (l.startsWith('a=candidate:') ? l.replace(/\sraddr (\S+) rport \d+/i, (_m, a: string) => ` raddr ${a.includes(':') ? '::' : '0.0.0.0'} rport 0`) : l))
    .join('\r\n');
}

/** Whether a signal fits in one group post. A connection offer that does not is not sent. */
export const fitsInPost = (sig: GroupCallSignal) => encodeGroupCallSignal(sig).length <= GROUP_CALL_SIGNAL_MAX;

/**
 * The signal in a group message, or null. `senderInboxId` is who XMTP says sent the message: a signal
 * that claims another sender is dropped, so nobody can join, leave or answer in someone else's name.
 */
export function parseGroupCallSignal(content: unknown, senderInboxId: unknown): GroupCallSignal | null {
  if (typeof content !== 'string' || !content.startsWith(GROUP_CALL_SIGNAL)) return null;
  if (content.length > GROUP_CALL_SIGNAL_MAX) return null;
  let o: Record<string, unknown>;
  try {
    const parsed = JSON.parse(content.slice(GROUP_CALL_SIGNAL.length));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    o = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const sender = String(senderInboxId ?? '').toLowerCase();
  const from = typeof o.from === 'string' ? o.from.toLowerCase() : '';
  if (!from || from.length > 128 || !HEX.test(from) || from !== sender) return null;
  if (typeof o.call !== 'string' || !CALL_ID.test(o.call)) return null;
  if (typeof o.dev !== 'string' || !DEV_ID.test(o.dev)) return null;
  const base = { call: o.call, from, dev: o.dev };
  const to = typeof o.to === 'string' && KEY.test(o.to) ? o.to : null;
  const at = o.sfu && typeof o.sfu === 'object' ? (o.sfu as Record<string, unknown>) : null;
  const s = typeof at?.s === 'string' && PLACE.test(at.s) ? at.s : null;
  // A place that cannot be read is no place: they are called one with one.
  const place = s && typeof at?.pub === 'string' && HYBRID_PUB_RE.test(at.pub) ? { sfu: { s, pub: at.pub } } : {};
  switch (o.t) {
    case 'join':
      return { t: 'join', ...base, ...place };
    case 'leave':
      return { t: 'leave', ...base };
    case 'here':
      return to ? { t: 'here', ...base, to, ...(s && typeof at?.enc === 'string' && HYBRID_ENC_RE.test(at.enc) && typeof at.box === 'string' && BOX_RE.test(at.box) ? { sfu: { s, enc: at.enc, box: at.box } } : {}) } : null;
    case 'keys': {
      const e = o.e && typeof o.e === 'object' && !Array.isArray(o.e) ? Object.entries(o.e as Record<string, unknown>) : [];
      if (!e.length || e.length > KEYS_AT_ONCE || !e.every(([d, b]) => DEV_ID.test(d) && typeof b === 'string' && BOX_RE.test(b))) return null;
      return { t: 'keys', ...base, e: Object.fromEntries(e) as Record<string, string> };
    }
    case 'move':
      return typeof o.s === 'string' && PLACE.test(o.s) ? { t: 'move', ...base, s: o.s } : null;
    case 'beat': {
      if (!Array.isArray(o.people) || o.people.length < 1 || o.people.length > MAX_PEOPLE) return null;
      const people = [...new Set(o.people.map((p) => String(p).toLowerCase()))];
      if (!people.every((p) => p.length <= 128 && HEX.test(p))) return null;
      const n = typeof o.n === 'number' && Number.isInteger(o.n) && o.n > people.length && o.n < 10_000 ? { n: o.n } : {};
      return { t: 'beat', ...base, people, ...n, ...place };
    }
    case 'offer':
    case 'answer':
      if (!to || typeof o.sdp !== 'string' || !o.sdp.startsWith('v=0')) return null;
      return { t: o.t, ...base, to, sdp: o.sdp };
    default:
      return null;
  }
}

/**
 * Who opens the connection between two people in the call: the smaller key. Exactly one side of each
 * pair offers, so no pair is connected twice and two offers never cross.
 */
export const offersTo = (selfKey: string, peerKey: string) => selfKey < peerKey;

export interface GroupCallPeer {
  key: string;
  inbox: string;
  dev: string;
  /** Last time this person's signal or connection said something (this device's clock). */
  seenAt: number;
  /** Their place at the server. Without it, or without mine, we are connected one with one. */
  s?: string;
}

export interface GroupCallRoster {
  call: string;
  self: { inbox: string; dev: string; key: string };
  /** This device is at the server. */
  cloud?: boolean;
  peers: Record<string, GroupCallPeer>;
}

export type GroupCallEffect =
  | { kind: 'send'; signal: GroupCallSignal }
  /** Open (or open again) the connection to this person: this side offers. */
  | { kind: 'offer'; to: string }
  /** Answer this person's offer. */
  | { kind: 'answer'; from: string; sdp: string }
  /** Somebody at the server whose public key I have just heard: they get my secret, and I theirs when they answer. */
  | { kind: 'meet'; key: string; s: string; pub: string }
  /** Their answer to my joining: their place and their secret. */
  | { kind: 'met'; key: string; s: string; enc: string; box: string }
  /** The secret of somebody, new or first. */
  | { kind: 'keys'; key: string; box: string }
  | { kind: 'moved'; key: string; s: string }
  /** This person answered our offer. */
  | { kind: 'accept'; from: string; sdp: string }
  /** Close the connection to this person: they left, or their newer joining replaces this one. */
  | { kind: 'drop'; key: string }
  /** This device leaves the call. */
  | { kind: 'end'; reason: 'other-device' | 'removed' };

export function newRoster(call: string, inbox: string, dev: string): GroupCallRoster {
  const self = { inbox: inbox.toLowerCase(), dev, key: keyOf(inbox.toLowerCase(), dev) };
  return { call, self, peers: {} };
}

/** The first signal this device sends: «I am in this call». */
export const joinSignal = (r: GroupCallRoster, sfu?: CloudPlace): GroupCallSignal => ({ t: 'join', call: r.call, from: r.self.inbox, dev: r.self.dev, ...(sfu ? { sfu } : {}) });
export const leaveSignal = (r: GroupCallRoster): GroupCallSignal => ({ t: 'leave', call: r.call, from: r.self.inbox, dev: r.self.dev });
export const beatSignal = (r: GroupCallRoster, sfu?: CloudPlace): GroupCallSignal => {
  const people = peopleIn(r);
  return { t: 'beat', call: r.call, from: r.self.inbox, dev: r.self.dev, people: people.slice(0, MAX_PEOPLE), ...(people.length > MAX_PEOPLE ? { n: people.length } : {}), ...(sfu ? { sfu } : {}) };
};

/** Everyone in the call, you included, one inbox each. */
export function peopleIn(r: GroupCallRoster): string[] {
  return [...new Set([r.self.inbox, ...Object.values(r.peers).map((p) => p.inbox)])];
}

/** Whose device sends the beat: the smallest key in the call, so one beat a minute, not one per person. */
export const isAnnouncer = (r: GroupCallRoster) => Object.keys(r.peers).every((k) => r.self.key < k);

/**
 * Adds a person (or refreshes them). One tile per person: a newer joining from another device of the
 * same person replaces the older one. Returns the effects for the replaced device.
 */
function admit(r: GroupCallRoster, inbox: string, dev: string, now: number, s?: string): { roster: GroupCallRoster; effects: GroupCallEffect[]; isNew: boolean } {
  const key = keyOf(inbox, dev);
  const effects: GroupCallEffect[] = [];
  const peers = { ...r.peers };
  for (const p of Object.values(peers)) {
    if (p.inbox === inbox && p.key !== key) {
      delete peers[p.key];
      effects.push({ kind: 'drop', key: p.key });
    }
  }
  const isNew = !peers[key];
  peers[key] = { key, inbox, dev, seenAt: now, ...(s ? { s } : {}) };
  return { roster: { ...r, peers }, effects, isNew };
}

/**
 * What one signal of this call changes, and what this device must do about it. Signals of another
 * call, and this device's own, change nothing.
 */
export function hearSignal(r: GroupCallRoster, sig: GroupCallSignal, now: number): { roster: GroupCallRoster; effects: GroupCallEffect[] } {
  const none = { roster: r, effects: [] as GroupCallEffect[] };
  if (sig.call !== r.call) return none;
  const key = keyOf(sig.from, sig.dev);
  if (key === r.self.key) return none;

  if (sig.from === r.self.inbox) {
    // Another device of yours joined this call: it takes your place (one tile per person).
    if (sig.t === 'join') return { roster: r, effects: [{ kind: 'send', signal: leaveSignal(r) }, { kind: 'end', reason: 'other-device' }] };
    return none;
  }

  switch (sig.t) {
    case 'join': {
      if (r.cloud && sig.sfu) {
        const a = admit(r, sig.from, sig.dev, now, sig.sfu.s);
        return { roster: a.roster, effects: [...a.effects, ...(a.isNew ? [] : [{ kind: 'drop', key } as const]), { kind: 'meet', key, ...sig.sfu }] };
      }
      // A joining we already had means that device came back (its network dropped): connect again.
      const had = !!r.peers[key];
      const a = admit(r, sig.from, sig.dev, now);
      const effects: GroupCallEffect[] = [...a.effects];
      if (had) effects.push({ kind: 'drop', key });
      effects.push({ kind: 'send', signal: { t: 'here', call: r.call, from: r.self.inbox, dev: r.self.dev, to: key } });
      if (offersTo(r.self.key, key)) effects.push({ kind: 'offer', to: key });
      return { roster: a.roster, effects };
    }
    case 'here': {
      if (r.cloud && sig.sfu) {
        if (sig.to !== r.self.key) return none; // somebody else's welcome
        const a = admit(r, sig.from, sig.dev, now, sig.sfu.s);
        return { roster: a.roster, effects: [...a.effects, { kind: 'met', key, ...sig.sfu }] };
      }
      if (r.cloud && r.peers[key]?.s) return none;
      const a = admit(r, sig.from, sig.dev, now);
      const effects: GroupCallEffect[] = [...a.effects];
      if (a.isNew && offersTo(r.self.key, key)) effects.push({ kind: 'offer', to: key });
      return { roster: a.roster, effects };
    }
    case 'beat': {
      if (r.cloud && (sig.sfu || r.peers[key]?.s)) {
        if (r.peers[key]) return { roster: touch(r, key, now), effects: [] };
        const a = admit(r, sig.from, sig.dev, now, sig.sfu!.s); // their welcome never came
        return { roster: a.roster, effects: [...a.effects, { kind: 'meet', key, ...sig.sfu! }] };
      }
      const a = admit(r, sig.from, sig.dev, now);
      const effects: GroupCallEffect[] = [...a.effects];
      if (a.isNew && offersTo(r.self.key, key)) effects.push({ kind: 'offer', to: key });
      return { roster: a.roster, effects };
    }
    case 'leave': {
      if (!r.peers[key]) return none;
      const peers = { ...r.peers };
      delete peers[key];
      return { roster: { ...r, peers }, effects: [{ kind: 'drop', key }] };
    }
    case 'keys': {
      const box = r.peers[key]?.s ? sig.e[r.self.dev] : undefined;
      return box ? { roster: touch(r, key, now), effects: [{ kind: 'keys', key, box }] } : none;
    }
    case 'move': {
      const p = r.peers[key]; if (!p?.s || p.s === sig.s) return none;
      return { roster: { ...r, peers: { ...r.peers, [key]: { ...p, s: sig.s, seenAt: now } } }, effects: [{ kind: 'moved', key, s: sig.s }] };
    }
    case 'offer': {
      if (sig.to !== r.self.key) return none;
      // Only the smaller key offers. An offer from the other side of that rule is not ours to answer.
      if (offersTo(r.self.key, key)) return none;
      const a = admit(r, sig.from, sig.dev, now);
      return { roster: a.roster, effects: [...a.effects, { kind: 'answer', from: key, sdp: sig.sdp }] };
    }
    case 'answer': {
      if (sig.to !== r.self.key || !r.peers[key]) return none;
      return { roster: touch(r, key, now), effects: [{ kind: 'accept', from: key, sdp: sig.sdp }] };
    }
  }
}

/** This person's connection said something: they are still here. */
export function touch(r: GroupCallRoster, key: string, now: number): GroupCallRoster {
  const p = r.peers[key];
  if (!p) return r;
  return { ...r, peers: { ...r.peers, [key]: { ...p, seenAt: now } } };
}

/** People silent for longer than GROUP_CALL_PEER_SILENT_MS leave the call on this device. */
export function expireSilent(r: GroupCallRoster, now: number): { roster: GroupCallRoster; effects: GroupCallEffect[] } {
  const gone = Object.values(r.peers).filter((p) => now - p.seenAt > GROUP_CALL_PEER_SILENT_MS);
  if (!gone.length) return { roster: r, effects: [] };
  const peers = { ...r.peers };
  for (const p of gone) delete peers[p.key];
  return { roster: { ...r, peers }, effects: gone.map((p) => ({ kind: 'drop', key: p.key })) };
}

/**
 * The group's member list changed (or was read again). Whoever is no longer in the group is no longer
 * in its call; if that is you, this device leaves. `members` null means the list could not be read:
 * nothing changes on an unknown answer.
 */
export function applyMembers(r: GroupCallRoster, members: readonly string[] | null): { roster: GroupCallRoster; effects: GroupCallEffect[] } {
  if (!members) return { roster: r, effects: [] };
  const inGroup = new Set(members.map((m) => m.toLowerCase()));
  if (!inGroup.has(r.self.inbox)) return { roster: r, effects: [{ kind: 'end', reason: 'removed' }] };
  const gone = Object.values(r.peers).filter((p) => !inGroup.has(p.inbox));
  if (!gone.length) return { roster: r, effects: [] };
  const peers = { ...r.peers };
  for (const p of gone) delete peers[p.key];
  return { roster: { ...r, peers }, effects: gone.map((p) => ({ kind: 'drop', key: p.key })) };
}

// ── «Call in progress · Join» in the group chat ──────────────────────────────────────────────

export interface OngoingCall {
  call: string;
  /** Inboxes heard in the call, from its joins, beats and leaves. */
  people: string[];
  /** When the newest of those signals was sent (the message's own time). */
  lastAt: number;
  /** How many there are, when they are more than the list. */
  n?: number;
}

/**
 * Whether a call is going on in one group, from the signals heard there (the live stream, or the
 * group's history when it opens). Signals are read in the order they were sent. A beat replaces the
 * list of people with the announcer's; a join adds one; a leave takes one away. Two calls at once in
 * the same group (two people tapped «Call» together): the one heard last is shown.
 */
export function noteOngoing(prev: OngoingCall | null, sig: GroupCallSignal, sentAt: number): OngoingCall | null {
  if (sig.t === 'offer' || sig.t === 'answer' || sig.t === 'keys' || sig.t === 'move') {
    if (prev && prev.call === sig.call) return { ...prev, lastAt: Math.max(prev.lastAt, sentAt) };
    return prev;
  }
  const same = prev && prev.call === sig.call ? prev : null;
  if (prev && !same && prev.lastAt > sentAt) return prev; // an older signal of another call
  const people = new Set(same ? same.people : []);
  if (sig.t === 'beat') {
    people.clear();
    for (const p of sig.people) people.add(p);
  } else if (sig.t === 'leave') {
    people.delete(sig.from);
  } else {
    people.add(sig.from);
  }
  if (!people.size) return null;
  const n = sig.t === 'beat' ? sig.n : same?.n;
  return { call: sig.call, people: [...people], lastAt: Math.max(same?.lastAt ?? 0, sentAt), ...(n && n > people.size ? { n } : {}) };
}

/** The call to show in the group, or null when nothing has been heard for GROUP_CALL_STALE_MS. */
export function ongoingNow(o: OngoingCall | null, now: number): OngoingCall | null {
  if (!o || !o.people.length) return null;
  return now - o.lastAt > GROUP_CALL_STALE_MS ? null : o;
}

// ── Who is speaking ──────────────────────────────────────────────────────────────────────────

export interface Speaker { key: string | null; since: number }

/**
 * The loudest voice above SPEAKING_LEVEL. The word «Pablo is speaking» stays at least SPEAKER_HOLD_MS
 * on one person, so it does not flicker between two voices; with nobody above the level it stays
 * until the hold ends, then goes.
 */
export function pickSpeaker(levels: Readonly<Record<string, number>>, prev: Speaker, now: number): Speaker {
  let best: string | null = null;
  let loud = SPEAKING_LEVEL;
  for (const [k, v] of Object.entries(levels)) {
    if (Number.isFinite(v) && v > loud) { loud = v; best = k; }
  }
  if (best === prev.key) return best ? { key: best, since: now } : prev;
  if (prev.key && now - prev.since < SPEAKER_HOLD_MS) return prev;
  return { key: best, since: now };
}

/** Tiles per row: one person alone, two columns up to four (as the boards), three up to nine, and then four and five on a computer. */
export const tileColumns = (count: number) => (count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : 5);
