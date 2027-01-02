/**
 * lib/wire/client.ts: our own message engine, seen through the contract that the chat already speaks (lib/xmtp/contract.ts).
 *
 * The rest of the app does not know which network it is on. What this file decides:
 *
 * - Names. The app tells a group (32 digits) from a person (64) and from an address by their length. A conversation goes by
 *   the first 32 digits of its name, and a message by its name, its device and its group, in 64. A group that comes from the old
 *   network keeps the name that it had there: our server, and what the person pinned or silenced, know it by that one.
 * - "Done" means that the server has it. What cannot leave now stays in the engine, which sends it by itself later: the call
 *   fails, so that the bubble does not say "sent", and nobody has to write the message again.
 * - Which conversations a person accepted or blocked are settings of the person. They reach their other devices sealed.
 */
import type {
  ChatClient, ChatConsent, ChatConversations, ChatDm, ChatGroup, ChatGroupOptions, ChatIdentifier, ChatInboxState,
  ChatListQuery, ChatMember, ChatMessage, ChatMessageQuery, ChatPreferences, ChatStream, ChatStreamOptions,
} from '@/lib/xmtp/contract';
import { wireAccount } from './account';
import { calledBefore } from './carried';
import { fromHex, toHex, type WireChat, type WireLink, type WireMe, type WireMessage, type WireNote, type WirePerson } from './core';

const TEXT = { authorityId: 'xmtp.org', typeId: 'text', versionMajor: 1, versionMinor: 0 };
const MS = 1_000_000n;
const WAIT_MS = 15_000;
/** A connection that is just opening, or that broke a moment ago, is given this long. */
const CONNECT_MS = 4_000;
/** Somebody who was not here may come. Somebody who is here stays. */
const NOBODY_FOR_MS = 60_000;
/**
 * What a group is called comes right after it. One that has no name at all is told after this long: more than the 8.5 seconds
 * that the engine may take to say it to whoever came in by itself (TELL_MS in engine/crates/wire-core/src/group.rs).
 */
const NAMELESS_MS = 10_000;

export class WireOfflineError extends Error {
  constructor(what = 'no connection with the message server') { super(what); this.name = 'WireOfflineError'; }
}

const shortId = (group: string) => group.slice(0, 32);
/** Told to the other devices of the person: what a group was called in the old network (lib/wire/import/bring.ts). */
export const WAS = 'was/';
/** One of the old network keeps the name that it had: others answer to it by that name. */
const messageId = (m: { id: string; device: string; group: string }) => (m.id.length === 64 ? m.id : m.id + m.device.slice(0, 16) + m.group.slice(0, 16));
const identifier = (address: string): ChatIdentifier => ({ identifier: address.toLowerCase(), identifierKind: 'Ethereum' });
/** The hour, and inside it the place in the group: two messages of the same millisecond keep their order. */
const nsOf = (m: WireMessage) => m.ns ? BigInt(m.ns) : BigInt(m.at) * MS + BigInt((m.seq ?? 999_999) % 1_000_000);

function toMessage(m: WireMessage, conversationId: string): ChatMessage {
  return {
    id: messageId(m),
    conversationId,
    senderInboxId: m.account,
    sentAtNs: nsOf(m),
    kind: 'application',
    deliveryStatus: m.state === 'sent' ? 'published' : m.state === 'failed' ? 'failed' : 'unpublished',
    content: m.text,
    contentType: TEXT,
  };
}

/** Values as they come, for whoever iterates or takes them by a callback. */
class Stream<T> implements ChatStream<T> {
  private ready: T[] = [];
  private waiting: ((r: IteratorResult<T>) => void) | null = null;
  private over = false;
  private off: () => void = () => {};
  constructor(private readonly o: ChatStreamOptions<T> = {}) {}
  from(off: () => void): this { this.off = off; return this; }
  push(value: T): void {
    if (this.over) return;
    this.o.onValue?.(value);
    const w = this.waiting;
    this.waiting = null;
    if (w) w({ value, done: false });
    // A stream that is only heard through its callback keeps nothing.
    else if (!this.o.onValue) this.ready.push(value);
  }
  async next(): Promise<IteratorResult<T>> {
    if (this.ready.length) return { value: this.ready.shift()!, done: false };
    if (this.over) return { value: undefined, done: true };
    return new Promise((resolve) => { this.waiting = resolve; });
  }
  async return(): Promise<IteratorResult<T>> { await this.end(); return { value: undefined, done: true }; }
  async end(): Promise<void> {
    if (this.over) return;
    this.over = true;
    this.off();
    this.waiting?.({ value: undefined, done: true });
    this.waiting = null;
    this.o.onEnd?.();
  }
  [Symbol.asyncIterator](): this { return this; }
}

export interface WireClientOptions {
  link: WireLink;
  /** The person signs with their wallet: to take one of their devices out. */
  sign: (text: string) => Promise<string>;
}

export async function wireClient(o: WireClientOptions): Promise<ChatClient & { readonly ownEngine: true }> {
  const { link } = o;
  const me = await link.call('me', {});
  const client = new Client(link, o.sign, me);
  await client.chats();
  return client;
}

class Client implements ChatClient {
  /** For the few places that repair by hand what this engine repairs by itself (lib/xmtp/settle.ts). */
  readonly ownEngine = true as const;
  readonly inboxId: string;
  readonly installationId: string;
  readonly accountIdentifier: ChatIdentifier;
  readonly conversations: Conversations;
  readonly preferences: Preferences;

  private readonly known = new Map<string, WireChat>();
  /** The names of the groups that come from the old network: the one of here, and the one of there. */
  private readonly before = new Map<string, string>();
  private readonly nobody = new Map<string, number>();
  private consents: Record<string, string> | null = null;
  private readonly off: () => void;

  constructor(readonly link: WireLink, private readonly sign: (text: string) => Promise<string>, me: WireMe) {
    this.inboxId = me.account;
    this.installationId = me.device;
    this.accountIdentifier = identifier(me.address);
    this.conversations = new Conversations(this);
    this.preferences = new Preferences(this);
    this.off = link.onNote((n) => {
      if (n.kind === 'settings') { this.consents = null; this.known.clear(); }
      if (n.kind === 'group') {
        const id = shortId(n.group);
        // By all the names that it has: a private chat of before is also kept by the one that it had in the old network (2 Jan 2027).
        for (const [name, c] of this.known) if (shortId(c.id) === id) this.known.delete(name);
      }
      if (n.kind === 'old') { this.known.clear(); this.consents = null; }
    });
  }

  // ---- What the pieces share ------------------------------------------------------------------------------------------

  async chats(): Promise<WireChat[]> {
    const [all, told] = [await this.link.call('chats', {}), await this.link.call('settings', { start: WAS })];
    for (const c of all) {
      const id = shortId(c.id);
      // From its own history, from another device of this person that had it, or because our server names a channel by it.
      const was = c.kind === 'group' ? (c.was?.[0] ?? told[WAS + id] ?? calledBefore(id)) : undefined;
      if (was) this.before.set(id, was);
      this.known.set(id, c);
      c.was?.forEach((x) => this.known.set(x, c));
      if (was) this.known.set(was, c);
    }
    return all;
  }
  async chat(id: string): Promise<WireChat | undefined> {
    const short = id.toLowerCase();
    if (!this.known.has(short)) await this.chats();
    return this.known.get(short);
  }
  /** What the app calls a conversation. */
  nameOf(group: string): string { return this.before.get(shortId(group)) ?? shortId(group); }
  message(m: WireMessage): ChatMessage { return toMessage(m, this.nameOf(m.group)); }
  wrap(c: WireChat): ChatDm | ChatGroup {
    return c.kind === 'private' ? new Dm(this, c) : new Group(this, c);
  }
  async consentOf(kind: 'c' | 'i', id: string): Promise<ChatConsent> {
    this.consents ??= await this.link.call('settings', { start: 'consent/' });
    const v = this.consents[`consent/${kind}/${id.toLowerCase()}`];
    return v === '1' ? 1 : v === '2' ? 2 : 0;
  }
  async setConsent(all: { kind: 'c' | 'i'; id: string; state: ChatConsent }[]): Promise<void> {
    if (!all.length) return;
    this.consents = null;
    await this.link.call('set', { all: Object.fromEntries(all.map((x) => [`consent/${x.kind}/${x.id.toLowerCase()}`, x.state ? String(x.state) : ''])) });
    this.consents = null;
  }

  /** Waits for something that the engine tells. False if it does not come in time. */
  until(good: (n: WireNote) => boolean, ms = WAIT_MS): { done: Promise<boolean>; stop: () => void } {
    let stop = () => {};
    const done = new Promise<boolean>((resolve) => {
      const end = (v: boolean) => { clearTimeout(timer); off(); resolve(v); };
      const timer = setTimeout(() => end(false), ms);
      const off = this.link.onNote((n) => { if (good(n)) end(true); });
      stop = () => end(false);
    });
    return { done, stop };
  }
  /** Until what the server has is here. Fails without a connection, which is what whoever asks wants to know. */
  async caughtUp(): Promise<void> {
    const idle = this.until((n) => n.kind === 'idle');
    if ((await this.link.call('me', {})).idle) return idle.stop();
    if (!(await idle.done)) throw new WireOfflineError();
  }
  /** Until nothing of this conversation waits to leave. */
  async sent(group: string): Promise<void> {
    const end = Date.now() + WAIT_MS;
    for (;;) {
      const changed = this.until((n) => (n.kind === 'message' && n.group === group) || n.kind === 'idle' || n.kind === 'off', Math.max(1, end - Date.now()));
      const [me, last] = [await this.link.call('me', {}), await this.link.call('messages', { group, newestFirst: true, limit: 50 })];
      const waits = last.some((m) => m.state === 'waiting' && m.device === this.installationId);
      if (!waits) return changed.stop();
      if (!me.on) {
        changed.stop();
        const on = this.until((n) => n.kind === 'on', CONNECT_MS);
        if ((await this.link.call('me', {})).on) { on.stop(); continue; }
        if (await on.done) continue;
        throw new WireOfflineError();
      }
      // Connected, with nothing left to say, and still here: there is nobody on the other side yet, or they are being let in.
      if (!(await changed.done) || Date.now() >= end) throw new WireOfflineError('the message has not left yet');
    }
  }
  async person(account: string): Promise<WirePerson | null> {
    const known = await this.link.call('person', { account });
    if (known?.devices.length || Date.now() < (this.nobody.get(account) ?? 0)) return known;
    const came = this.until((n) => n.kind === 'person' && n.account === account);
    await this.link.call('lookUp', { account });
    if (!(await came.done)) throw new WireOfflineError();
    const now = await this.link.call('person', { account });
    if (!now?.devices.length) this.nobody.set(account, Date.now() + NOBODY_FOR_MS);
    return now;
  }
  async accountOf(who: ChatIdentifier): Promise<string> {
    const a = who.identifierKind === 'Ethereum' ? wireAccount(who.identifier) : null;
    if (!a) throw new Error(`not an account: ${who.identifierKind}`);
    return a;
  }
  async reachable(account: string): Promise<void> {
    if (!(await this.person(account))?.devices.length) throw new Error('this account is not registered on the network');
  }

  // ---- The contract ---------------------------------------------------------------------------------------------------

  async canMessage(people: ChatIdentifier[]): Promise<Map<string, boolean>> {
    const each = people.map(async (p) => {
      const a = wireAccount(p.identifier);
      return [p.identifier.toLowerCase(), !!a && !!(await this.person(a))?.devices.length] as const;
    });
    return new Map(await Promise.all(each));
  }
  async findInboxIdByIdentifier(who: ChatIdentifier): Promise<string | undefined> {
    const a = await this.accountOf(who);
    return (await this.person(a))?.devices.length ? a : undefined;
  }
  /** Here the server checks a key package before it keeps it, and the devices replace them by themselves. */
  async getKeyPackageStatusesForInstallationIds(ids: string[]) {
    return new Map(ids.map((id) => [id, {}] as const));
  }
  async signWithInstallationKey(text: string): Promise<Uint8Array> {
    return fromHex(await this.link.call('sign', { text }));
  }
  async verifySignedWithPublicKey(text: string, signature: Uint8Array, publicKey: Uint8Array): Promise<boolean> {
    if (signature.length !== 64 || publicKey.length !== 32) return false;
    return this.link.call('verify', { key: toHex(publicKey), text, signature: toHex(signature) });
  }
  async revokeInstallations(ids: Uint8Array[]): Promise<void> {
    for (const device of ids.map(toHex)) {
      const { text, at } = await this.link.call('goodbyeText', { device });
      await this.link.call('goodbye', { device, at, signature: (await this.sign(text)).replace(/^0x/, '') });
      await this.caughtUp();
    }
  }
  /** How far the history of the old network came (./import/bring.ts). */
  async oldMark(): Promise<string> { return (await this.link.call('oldMark', {})).mark; }
  close(): void {
    this.off();
    this.link.close();
  }
}

class Conversation {
  constructor(protected readonly c: Client, protected chat: WireChat) {}
  get id(): string { return this.c.nameOf(this.chat.id); }
  get createdAtNs(): bigint { return BigInt(this.chat.born) * MS; }
  get createdAt(): Date { return new Date(this.chat.born); }
  get isCommitLogForked(): boolean { return false; }

  protected async fresh(): Promise<WireChat> {
    this.chat = (await this.c.link.call('chat', { group: this.chat.id })) ?? this.chat;
    return this.chat;
  }
  async sync(): Promise<void> {
    await this.c.caughtUp();
    await this.fresh();
  }
  async isActive(): Promise<boolean> {
    const { state, kind } = await this.fresh();
    // Anybody can go on with a private chat of before. With a group, only its owner, and then it is not "old" any more.
    return state === 'old' ? kind === 'private' : state !== 'out' && state !== 'stopped';
  }
  async members(): Promise<ChatMember[]> {
    const chat = await this.fresh();
    const inside = chat.state === 'in' || chat.state === 'opening' || chat.state === 'old' ? await this.c.link.call('members', { group: chat.id }) : [];
    const all = await Promise.all(inside.map(async (m): Promise<ChatMember> => ({
      inboxId: m.account,
      accountIdentifiers: m.address ? [identifier(m.address)] : [],
      installationIds: m.devices,
      consentState: await this.c.consentOf('i', m.account),
      permissionLevel: m.role === 'owner' ? 2 : m.role === 'admin' ? 1 : 0,
    })));
    // A private chat is of two people from the start, also while the other one has not been let in or this device has not.
    for (const account of chat.kind === 'private' ? [this.c.inboxId, chat.peer!] : []) {
      if (all.some((m) => m.inboxId === account)) continue;
      const p = await this.c.person(account).catch(() => null);
      all.push({ inboxId: account, accountIdentifiers: p?.address ? [identifier(p.address)] : [], installationIds: [], consentState: await this.c.consentOf('i', account), permissionLevel: 2 });
    }
    return all;
  }
  async messages(q: ChatMessageQuery = {}): Promise<ChatMessage[]> {
    const newestFirst = q.direction === 1;
    const limit = q.limit === undefined ? undefined : Number(q.limit);
    // The engine counts in milliseconds. A little more is asked for and what is left over is cut here.
    const all = await this.c.link.call('messages', {
      group: this.chat.id,
      newestFirst,
      ...(q.sentAfterNs !== undefined && q.sentAfterNs > 0n ? { after: Math.max(0, Number(q.sentAfterNs / MS) - 1) } : {}),
      ...(q.sentBeforeNs !== undefined ? { before: Number(q.sentBeforeNs / MS) + 1 } : {}),
      ...(limit === undefined ? {} : { limit: q.sentAfterNs || q.sentBeforeNs ? limit + 64 : limit }),
    });
    const inside = all.map((m) => this.c.message(m)).filter((m) => (q.sentAfterNs === undefined || m.sentAtNs > q.sentAfterNs) && (q.sentBeforeNs === undefined || m.sentAtNs < q.sentBeforeNs));
    return limit === undefined ? inside : inside.slice(0, limit);
  }
  async lastMessage(): Promise<ChatMessage | undefined> {
    return (await this.messages({ limit: 1n, direction: 1 }))[0];
  }
  async sendOptimistic(content: string): Promise<string> {
    // The name is made here: if the window that has the engine goes away in the middle, asking again is still one message.
    const id = toHex(crypto.getRandomValues(new Uint8Array(16)));
    await this.c.link.call('send', { group: this.chat.id, text: content, id });
    if ((await this.consentState()) === 0) await this.updateConsentState(1);
    return messageId({ id, device: this.c.installationId, group: this.chat.id });
  }
  async send(content: string): Promise<string> {
    const id = await this.sendOptimistic(content);
    await this.publishMessages();
    return id;
  }
  async publishMessages(): Promise<void> { await this.c.sent(this.chat.id); }
  async consentState(): Promise<ChatConsent> { return this.c.consentOf('c', shortId(this.chat.id)); }
  async updateConsentState(state: ChatConsent): Promise<void> { await this.c.setConsent([{ kind: 'c', id: shortId(this.chat.id), state }]); }
  async pausedForVersion(): Promise<undefined> { return undefined; }
  async debugInfo() {
    const { state } = await this.fresh();
    if (state === 'old') return { epoch: 0n, maybeForked: false, forkDetails: '' };
    const { epoch } = await this.c.link.call('fingerprint', { group: this.chat.id });
    return { epoch: BigInt(epoch), maybeForked: false, forkDetails: '' };
  }
  async stream(o?: ChatStreamOptions<ChatMessage>): Promise<ChatStream<ChatMessage>> {
    return this.c.conversations.follow(o, async (m) => m.group === this.chat.id);
  }
}

class Dm extends Conversation implements ChatDm {
  async peerInboxId(): Promise<string> { return this.chat.peer!; }
  /** There cannot be two: the name of a private chat comes from its two people. */
  async getDuplicateDms(): Promise<unknown[]> { return []; }
}

class Group extends Conversation implements ChatGroup {
  get name(): string | undefined { return this.chat.name ?? undefined; }
  get description(): string | undefined { return this.chat.description ?? undefined; }
  get imageUrl(): string | undefined { return this.chat.image ?? undefined; }

  /** Asks the others to take this person out: nobody can take themselves out of an MLS group (lib/xmtp/groups.ts, leaveGroup). */
  async requestRemoval(): Promise<void> {
    await this.c.link.call('leave', { group: this.chat.id });
    await this.publishMessages();
  }
  private async rename(what: { name?: string; description?: string; image?: string }): Promise<void> {
    await this.c.link.call('name', { group: this.chat.id, ...what });
    await this.fresh();
  }
  updateName(name: string) { return this.rename({ name }); }
  updateDescription(description: string) { return this.rename({ description }); }
  updateImageUrl(image: string) { return this.rename({ image }); }

  async addMembers(people: string[]): Promise<void> {
    await Promise.all(people.map((a) => this.c.reachable(a.toLowerCase())));
    await this.c.link.call('add', { group: this.chat.id, people: people.map((a) => a.toLowerCase()) });
    await this.c.caughtUp();
  }
  async addMembersByIdentifiers(people: ChatIdentifier[]): Promise<void> {
    await this.addMembers(await Promise.all(people.map((p) => this.c.accountOf(p))));
  }
  async removeMembers(people: string[]): Promise<void> {
    await this.c.link.call('putOut', { group: this.chat.id, people: people.map((a) => a.toLowerCase()) });
    await this.c.caughtUp();
  }
  async removeMembersByIdentifiers(people: ChatIdentifier[]): Promise<void> {
    await this.removeMembers(await Promise.all(people.map((p) => this.c.accountOf(p))));
  }
  async isAdmin(account: string): Promise<boolean> { return (await this.listAdmins()).includes(account.toLowerCase()); }
  async isSuperAdmin(account: string): Promise<boolean> { return (await this.fresh()).owner === account.toLowerCase(); }
  async listAdmins(): Promise<string[]> { return (await this.fresh()).admins ?? []; }
  private async admins(change: (all: string[]) => string[]): Promise<void> {
    await this.c.link.call('rules', { group: this.chat.id, admins: change(await this.listAdmins()) });
    await this.c.caughtUp();
  }
  /** It comes from the old network, this person was in it, and whoever runs it has not opened the app since the change. */
  async waitsForOwner(): Promise<boolean> {
    const { state, inside } = await this.fresh();
    return state === 'old' && inside === true;
  }
  /** Who can do what, in the words of SDK 5.2 (0: anybody, 1: nobody, 2: an admin, 3: the owner), for the screen of the group. */
  async permissions() {
    const { membersInvite } = await this.fresh();
    return {
      policyType: 2,
      policySet: {
        addMemberPolicy: membersInvite ? 0 : 2, removeMemberPolicy: 2, addAdminPolicy: 3, removeAdminPolicy: 3,
        updateGroupNamePolicy: 2, updateGroupDescriptionPolicy: 2, updateGroupImageUrlSquarePolicy: 2, updateMessageDisappearingPolicy: 1, updateAppDataPolicy: 1,
      },
    };
  }
  addAdmin(a: string) { return this.admins((all) => [...new Set([...all, a.toLowerCase()])]); }
  removeAdmin(a: string) { return this.admins((all) => all.filter((x) => x !== a.toLowerCase())); }
}

class Conversations implements ChatConversations {
  constructor(private readonly c: Client) {}
  async sync(): Promise<void> { await this.c.caughtUp(); }
  async syncAll(): Promise<void> { await this.c.caughtUp(); }

  private async all(keep: (c: WireChat) => boolean, q: ChatListQuery = {}): Promise<(ChatDm | ChatGroup)[]> {
    // The group of the person's own devices is not a chat, and one where this device is no more is only its history.
    const chats = (await this.c.chats()).filter((c) => (c.kind === 'private' || c.kind === 'group') && keep(c));
    const wanted = await Promise.all(chats.map(async (c) => !q.consentStates || q.consentStates.includes(await this.c.consentOf('c', shortId(c.id)))));
    const list = chats.filter((_, i) => wanted[i]).map((c) => this.c.wrap(c));
    return q.limit === undefined ? list : list.slice(0, Number(q.limit));
  }
  list(q?: ChatListQuery) { return this.all(() => true, q); }
  async listDms(q?: ChatListQuery) { return (await this.all((c) => c.kind === 'private', q)) as ChatDm[]; }
  async listGroups(q?: ChatListQuery) { return (await this.all((c) => c.kind === 'group', q)) as ChatGroup[]; }
  async getConversationById(id: string) {
    const c = await this.c.chat(id);
    return c && (c.kind === 'private' || c.kind === 'group') ? this.c.wrap(c) : undefined;
  }
  async getDmByInboxId(account: string): Promise<ChatDm | undefined> {
    const c = (await this.c.chats()).find((x) => x.kind === 'private' && x.peer === account.toLowerCase());
    return c && (this.c.wrap(c) as ChatDm);
  }
  async getDmByIdentifier(who: ChatIdentifier) { return this.getDmByInboxId(await this.c.accountOf(who)); }
  async getMessageById(id: string): Promise<ChatMessage | undefined> {
    const name = id.toLowerCase();
    const m = (await this.c.link.call('message', { id: name })) ?? (await this.c.link.call('message', { id: name.slice(0, 32) }));
    return m ? this.c.message(m) : undefined;
  }

  private async opened(id: string): Promise<ChatDm | ChatGroup> {
    const c = (await this.c.chats()).find((x) => x.id === id);
    if (!c) throw new Error('the conversation did not open');
    const conversation = this.c.wrap(c);
    if ((await conversation.consentState()) === 0) await conversation.updateConsentState(1);
    return conversation;
  }
  async newDm(account: string): Promise<ChatDm> {
    const a = account.toLowerCase();
    const there = await this.getDmByInboxId(a);
    if (there) return there;
    await this.c.reachable(a);
    return (await this.opened(await this.c.link.call('openPrivate', { account: a }))) as ChatDm;
  }
  async newDmWithIdentifier(who: ChatIdentifier) { return this.newDm(await this.c.accountOf(who)); }
  async newGroup(people: string[], o: ChatGroupOptions = {}): Promise<ChatGroup> {
    await Promise.all(people.map((a) => this.c.reachable(a.toLowerCase())));
    const group = await this.make(people, o);
    await this.c.caughtUp();
    return group;
  }
  private async make(people: string[], o: ChatGroupOptions): Promise<ChatGroup> {
    const id = await this.c.link.call('openGroup', {
      people: people.map((a) => a.toLowerCase()),
      ...(o.name === undefined ? {} : { name: o.name }),
      ...(o.description === undefined ? {} : { description: o.description }),
      ...(o.imageUrlSquare === undefined ? {} : { image: o.imageUrlSquare }),
      // As in the groups that the app makes today: a community counts on it, so that whoever joins does not wait for an admin.
      membersInvite: true,
    });
    return (await this.opened(id)) as ChatGroup;
  }
  async newGroupWithIdentifiers(people: ChatIdentifier[], o?: ChatGroupOptions) {
    return this.newGroup(await Promise.all(people.map((p) => this.c.accountOf(p))), o);
  }
  newGroupOptimistic(o: ChatGroupOptions = {}) { return this.make([], o); }

  /** Each message once: those of others when they come, and those of this device when the server has them. */
  follow(o: ChatStreamOptions<ChatMessage> | undefined, keep: (m: WireMessage) => Promise<boolean>): ChatStream<ChatMessage> {
    const s = new Stream<ChatMessage>(o);
    const said = new Set<string>();
    let turn = Promise.resolve();
    return s.from(this.c.link.onNote((n) => {
      if (n.kind !== 'message') return;
      // One after another, so that they come out in the order in which they came in.
      turn = turn.then(async () => {
        const m = await this.c.link.call('message', { id: n.id });
        if (!m || m.state !== 'sent' || said.has(messageId(m)) || !(await keep(m))) return;
        said.add(messageId(m));
        if (said.size > 5_000) said.delete(said.values().next().value!);
        s.push(this.c.message(m));
      }).catch((e) => o?.onError?.(e as Error));
    }));
  }
  private wanted(consents: ChatConsent[] | undefined, kinds: WireChat['kind'][]) {
    return async (m: WireMessage) => {
      const c = await this.c.chat(shortId(m.group));
      return !!c && kinds.includes(c.kind) && (!consents || consents.includes(await this.c.consentOf('c', shortId(m.group))));
    };
  }
  async streamAllMessages(o?: ChatStreamOptions<ChatMessage> & { consentStates?: ChatConsent[] }) {
    return this.follow(o, this.wanted(o?.consentStates, ['private', 'group']));
  }
  async streamAllGroupMessages(o?: ChatStreamOptions<ChatMessage> & { consentStates?: ChatConsent[] }) {
    return this.follow(o, this.wanted(o?.consentStates, ['group']));
  }
  private async newOnes<T>(kind: WireChat['kind']): Promise<ChatStream<T>> {
    const known = new Set((await this.c.chats()).filter((c) => c.kind === kind).map((c) => c.id));
    const waiting = new Set<string>();
    const s = new Stream<T>();
    const tell = (c: WireChat) => { if (known.has(c.id)) return; known.add(c.id); s.push(this.c.wrap(c) as T); };
    const look = async (group: string, late = false): Promise<void> => {
      const c = await this.c.link.call('chat', { group });
      if (!c || c.kind !== kind || c.state !== 'in' || known.has(c.id)) return;
      // Whoever is invited comes in first, and what the group is called arrives a moment later. By its name and its description
      // the chat knows whether it is a chat at all: a community's channel, or the group that keeps one's own devices in step, is not.
      if (kind !== 'group' || c.name || c.description) return tell(c);
      // Still without a name, and nobody in it but one's own devices: the next change of the group brings us here again.
      if (late) return (await (this.c.wrap(c) as ChatGroup).members()).some((m) => m.inboxId !== this.c.inboxId) ? tell(c) : undefined;
      if (waiting.has(c.id)) return;
      waiting.add(c.id);
      setTimeout(() => { waiting.delete(c.id); void look(group, true).catch(() => {}); }, NAMELESS_MS);
    };
    return s.from(this.c.link.onNote((n) => {
      if (n.kind === 'old' && n.state === 'here') {
        // The history of before has arrived, with all its conversations.
        void this.c.chats().then((all) => all.filter((c) => c.kind === kind).forEach(tell)).catch(() => {});
      }
      if (n.kind === 'group' && !known.has(n.group)) void look(n.group).catch(() => {});
    }));
  }
  /** Groups and private chats that appear, as SDK 5.2 gives them. */
  streamGroups() { return this.newOnes<ChatGroup>('group'); }
  streamDms() { return this.newOnes<ChatDm>('private'); }
}

class Preferences implements ChatPreferences {
  constructor(private readonly c: Client) {}
  private state(p: WirePerson): ChatInboxState {
    const who = identifier(p.address ?? '');
    return {
      inboxId: p.account,
      identifiers: p.address ? [who] : [],
      installations: p.devices.map((d) => ({ id: d.id, bytes: fromHex(d.id), clientTimestampNs: BigInt(d.since) * MS })),
      recoveryIdentifier: who,
    };
  }
  async inboxState(refresh?: boolean): Promise<ChatInboxState> {
    if (refresh) await this.c.caughtUp().catch(() => {}); // what is known here is good too
    const me = await this.c.link.call('me', {});
    return this.state({ account: me.account, address: me.address, devices: me.devices });
  }
  async inboxStateFromInboxIds(accounts: string[], refresh?: boolean): Promise<ChatInboxState[]> {
    const all = await Promise.all(accounts.map(async (a) => {
      const account = a.toLowerCase();
      if (account === this.c.inboxId) return this.inboxState(refresh);
      const p = await this.c.person(account);
      return p ? this.state(p) : null;
    }));
    return all.filter((s): s is ChatInboxState => !!s);
  }
  async setConsentStates(records: { entity: string; entityType: 0 | 1; state: ChatConsent }[]): Promise<void> {
    await this.c.setConsent(await Promise.all(records.map(async (r) => ({ kind: r.entityType === 0 ? 'c' as const : 'i' as const, id: await this.entity(r.entityType, r.entity), state: r.state }))));
  }
  getConsentState(entityType: 0 | 1, entity: string): Promise<ChatConsent> {
    return this.entity(entityType, entity).then((id) => this.c.consentOf(entityType === 0 ? 'c' : 'i', id));
  }
  /** What a person decided is written by the name of here: it is the same in all their devices. */
  private async entity(type: 0 | 1, name: string): Promise<string> {
    const c = type === 0 ? await this.c.chat(name) : undefined;
    return c ? shortId(c.id) : name;
  }
}
