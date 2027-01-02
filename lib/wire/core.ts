/**
 * lib/wire/core.ts: what the message engine offers to whoever runs it (engine/crates/wire-app).
 *
 * In a browser it is WebAssembly in a worker (lib/wire/worker.ts). In the tests, and in the agent, it is the same engine as
 * a program. Both are asked in the same way, so everything above this line is the same code.
 */

import type { OldChat, OldMessage, OldPerson } from './import/old';

/** What the engine tells without being asked. It says what to look at, not what there is. */
export type WireNote =
  | { kind: 'message'; group: string; id: string }
  | { kind: 'group'; group: string }
  | { kind: 'person'; account: string }
  | { kind: 'settings' }
  /** The person has to sign this text for the device to come in. `at` goes back with the signature. */
  | { kind: 'sign'; text: string; at: number }
  /** The account has ten devices. One has to go first. */
  | { kind: 'full'; devices: WireDevice[] }
  /** There is room in the account now. Only told to whoever did not ask to come in. */
  | { kind: 'room' }
  /** The device is in its account. */
  | { kind: 'in' }
  /** The account took this device out. */
  | { kind: 'out' }
  /** There is a connection. */
  | { kind: 'on' }
  /** And nothing left to ask: what the server had is here, and what could leave has left. */
  | { kind: 'idle' }
  /** The server did not accept the token or the device. */
  | { kind: 'refused' }
  /** Something about the log of accounts is not as it should be. `troubles` and `log` say what (lib/wire/log.ts). */
  | { kind: 'log' }
  /** Said by lib/wire itself: how the history of the old network is coming (lib/wire/import). */
  | { kind: 'old'; state: 'coming' | 'here' | 'later'; messages: number }
  /** Said by lib/wire itself: the person did not sign. */
  | { kind: 'declined'; why: string }
  /** Said by lib/wire itself: there is no connection now. */
  | { kind: 'off' };

export interface WireDevice { id: string; since: number }
export interface WireMe { account: string; address: string; device: string; devices: WireDevice[]; in: boolean; on: boolean; idle: boolean }
export interface WireChat {
  id: string;
  kind: 'private' | 'own' | 'group' | 'unknown';
  /** Only with "in" can this device read and write. "old": it is only from before, and nobody has gone on with it here yet. */
  state: 'opening' | 'in' | 'coming in' | 'out' | 'stopped' | 'old';
  born: number;
  peer: string | null;
  name: string | null;
  description: string | null;
  image: string | null;
  owner: string | null;
  admins: string[] | null;
  announcements: boolean;
  /** Anybody who is in it can let others in, and not only its admins. */
  membersInvite: boolean;
  /** What it was called in the old network, if it comes from there. */
  was?: string[];
  /** Only with "old": this person was still in it. */
  inside?: boolean;
}
export interface WireMessage {
  id: string;
  group: string;
  account: string;
  device: string;
  /** Its place in the group, the same for everybody. Without one it has not left this device. */
  seq: number | null;
  /** When the server took it, or when it was written. Milliseconds. */
  at: number;
  sentAt: number;
  /** Only in one of the old network: its hour as it was counted there, in nanoseconds. Its `id` has 64 digits. */
  ns?: string;
  state: 'waiting' | 'sent' | 'failed';
  kind: number;
  text: string;
}
export interface WireMember { account: string; address: string | null; devices: string[]; role: 'owner' | 'admin' | 'member' }
export interface WirePerson { account: string; address: string | null; devices: WireDevice[] }
export interface WireTrouble { group: string; seq: number; what: string }
/** A state of the log of accounts, signed by the message server. */
export interface WireHead { era: number; size: number; root: string; at: number; signature: string }

/** The questions and orders, with what each one takes and gives (engine/crates/wire-app/src/ask.rs). */
export interface WireCalls {
  me: [Record<string, never>, WireMe];
  /** Asks again for the signature to come in, if it is still missing. */
  signIn: [Record<string, never>, null];
  chats: [Record<string, never>, WireChat[]];
  chat: [{ group: string }, WireChat | null];
  messages: [{ group: string; after?: number; before?: number; newestFirst?: boolean; limit?: number }, WireMessage[]];
  message: [{ id: string }, WireMessage | null];
  /** With an `id` of its own it can be asked twice and is still one message. */
  send: [{ group: string; text: string; id?: string }, string];
  openPrivate: [{ account: string }, string];
  openGroup: [{ people: string[]; name?: string; description?: string; image?: string; membersInvite?: boolean }, string];
  name: [{ group: string; name?: string; description?: string; image?: string }, null];
  add: [{ group: string; people: string[] }, null];
  putOut: [{ group: string; people: string[] }, null];
  leave: [{ group: string }, null];
  rules: [{ group: string; admins?: string[]; announcements?: boolean; membersInvite?: boolean }, null];
  members: [{ group: string }, WireMember[]];
  fingerprint: [{ group: string }, { epoch: number; print: string }];
  lookUp: [{ account: string }, null];
  person: [{ account: string }, WirePerson | null];
  /** An empty value takes the setting away. They reach the person's other devices. `at`: decided before now. */
  set: [{ all: Record<string, string>; at?: number }, null];
  settings: [{ start?: string }, Record<string, string>];
  goodbyeText: [{ device: string }, { text: string; at: number }];
  goodbye: [{ device: string; at: number; signature: string }, null];
  sign: [{ text: string }, string];
  verify: [{ key: string; text: string; signature: string }, boolean];
  renew: [Record<string, never>, null];
  /** Some of the history of the old network. `mark` is for whoever brings it, to go on from there. */
  keepOld: [{ mark: string; people?: OldPerson[]; chats?: OldChat[]; messages?: OldMessage[] }, { leftOut: number; messages: number }];
  oldMark: [Record<string, never>, { mark: string; messages: number }];
  /**
   * The old network has been heard whole, or nobody is there any more. Until it is said, the groups of before can be read and do not go on: this
   * browser may not know that somebody was put out of one of them, and it would let them in again.
   */
  oldSettled: [Record<string, never>, null];
  troubles: [Record<string, never>, WireTrouble[]];
  /** From here on nothing that the server says of anybody's devices is believed without its proof. Each time that the engine opens. */
  trustLog: [{ key: string }, null];
  /** How far this device has seen the log, and two states of it that cannot both be true, if it has found them. */
  log: [Record<string, never>, { seen: WireHead | null; two: [WireHead, WireHead] | null }];
}
export type WireCallName = keyof WireCalls;

type Now<T> = T | Promise<T>;
export interface WireCore {
  opened(token: string): Now<void>;
  closed(): Now<void>;
  received(bytes: Uint8Array): Now<void>;
  outgoing(): Now<Uint8Array[]>;
  /** When to look at outgoing() again although nothing comes. */
  wakeAt(): Now<number | null>;
  news(): Now<WireNote[]>;
  signed(signature: Uint8Array, at: number): Now<void>;
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]): Now<WireCalls[N][1]>;
}

/** What the app holds: the engine, wherever it runs, with somebody taking care of its connection. */
export interface WireLink {
  call<N extends WireCallName>(name: N, args: WireCalls[N][0]): Promise<WireCalls[N][1]>;
  onNote(listener: (note: WireNote) => void): () => void;
  close(): void;
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function fromHex(s: string): Uint8Array {
  const t = s.replace(/^0x/, '');
  if (!/^([0-9a-f]{2})*$/i.test(t)) throw new Error('not hexadecimal');
  return Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16));
}
