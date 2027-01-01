// Ledger Chat's own message network, for the agent: the same engine and the same service as the app (docs/protocol/WIRE_SPEC.md
// in the Ledger Chat repository). Same contract as the other two transports: { start(onMessage, { since }), send(text, key),
// address(), stop(), health(), probe() }.
//
//  - The agent has an account of its own on this network, with the key it already had: its address does not change.
//  - A message counts as the owner's only when the account that signed it is the owner's, in the private chat of the two.
//  - The engine keeps what it sends and receives in an encrypted database, so nothing is lost while there is no connection.
//    Sending twice with one key is one message.
//  - A revoked agent gets no permission from Ledger Chat, and is asked for one again before it sends.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { ethAddress, personalSign } from '../labs-transport.js';
import { toHex } from './core.js';
import { openEngine } from './engine.js';
import { Runner } from './runner.js';

/** Several agents can run at once on one computer (a session of Claude Code each): each has files, and a device, of its own. */
export const PLACES = 5;
const PATIENCE_MS = 45_000;
const LEAVES_MS = 20_000;

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
/** The account of an address on this network. The same rule as in the app (lib/wire/account.ts). */
export const accountOf = (address) => sha256(`${address.toLowerCase()}1`);
/** The name a message has in the app (lib/wire/client.ts): its own, its device's and its chat's. */
export const messageName = (m) => m.id + m.device.slice(0, 16) + m.group.slice(0, 16);

export class WireTransport {
  idempotentSends = true;
  #address; #account; #owner;
  #engine = null;
  #runner = null;
  #dm = null;
  #device = null;
  #url = null;
  #reading = Promise.resolve();
  #health = { state: 'stopped', since: null, lastError: null, reconnects: 0, caughtUp: 0, network: 'ledger' };

  constructor({ cfg, keyBytes, tokens, log = () => {}, engine = openEngine, connect = (url) => new WebSocket(url), patience = PATIENCE_MS, leaves = LEAVES_MS }) {
    Object.assign(this, { cfg, keyBytes, tokens, log, engine, connect, patience, leaves });
    this.#address = keyBytes ? ethAddress(keyBytes) : null;
    this.#account = this.#address && accountOf(this.#address);
    this.#owner = cfg?.owner ? accountOf(cfg.owner) : null;
  }

  address() { return this.#address; }
  health() { return { ...this.#health }; }
  async identity() { return { identity: { identifier: this.#address, kind: 'ethereum' } }; }
  #set(p) { this.#health = { ...this.#health, ...p }; }

  /** The files that no other agent of this computer has open. */
  async #files() {
    const key = new Uint8Array(createHmac('sha256', Buffer.from(this.keyBytes)).update('ledgerchat-agent:wire-db:v1').digest());
    for (let n = 1; ; n++) {
      const folder = join(this.cfg.home, n === 1 ? 'wire' : `wire-${n}`);
      try {
        return await this.engine({ folder, name: `${this.#account}.db`, key, address: this.#address });
      } catch (e) {
        if (!e?.inUse || n >= PLACES) throw e;
      }
    }
  }

  /** Resolves with the first thing that `look` accepts, or with null when the time is over. */
  #until(look, ms = this.patience) {
    let off = () => {}, late;
    return new Promise((ok) => {
      late = setTimeout(() => ok(null), ms);
      off = this.#runner?.onNote((n) => { const v = look(n); if (v) ok(v); });
    }).finally(() => { clearTimeout(late); off?.(); });
  }

  /** Connected, and in its account. The agent signs by itself: the key is its own. */
  async #comeIn() {
    const { url, log } = await this.tokens.credential();
    this.#url = url;
    this.#engine = await this.#files();
    const runner = new Runner({
      core: this.#engine.core,
      token: async () => { const c = await this.tokens.credential(); this.#url = c.url; return c.token; },
      connect: () => this.connect(this.#url),
      sign: async (text) => toHex(personalSign(this.keyBytes, text)),
      log,
      report: (code, e) => { this.log(`ledger network: ${code}: ${e?.message ?? e ?? ''}`); if (e) this.#set({ lastError: String(e?.message ?? e) }); },
    });
    this.#runner = runner;
    runner.onNote((n) => {
      if (n.kind === 'on') this.#set({ state: 'live', since: new Date().toISOString(), lastError: null });
      if (n.kind === 'off') this.#set({ state: 'reconnecting', reconnects: this.#health.reconnects + 1 });
      if (n.kind === 'out') { this.log('ledger network: this computer was taken out of the agent\'s account; it signs in again'); void runner.call('signIn', {}).catch(() => {}); }
      if (n.kind === 'log') void this.#logTrouble();
      if (n.kind === 'full') void this.#makeRoom(n.devices).catch((e) => this.log(`ledger network: no room: ${e?.message ?? e}`));
    });
    const inside = this.#until((n) => n.kind === 'in');
    runner.start();
    const me = await runner.call('me', {});
    this.#device = me.device;
    if (!me.in) {
      await runner.call('signIn', {});
      if (!(await inside)) throw new Error(this.#health.lastError ?? `no answer from ${new URL(this.#url).host}`);
    }
  }
  /** The message server has not proven which devices somebody has, or has signed two things that cannot both be true. */
  async #logTrouble() {
    const all = await this.#runner?.call('troubles', {}).catch(() => []);
    const last = all?.filter((t) => /^0+$/.test(t.group)).at(-1);
    this.log(`ledger network: about the list of devices: ${last?.what ?? 'something is not as it should be'}`);
  }
  /** Ten devices at most. Those of an agent are old copies of itself, so the oldest goes. */
  async #makeRoom(devices) {
    const oldest = [...devices].sort((a, b) => a.since - b.since)[0];
    if (!oldest || !this.#runner) return;
    const { text, at } = await this.#runner.call('goodbyeText', { device: oldest.id });
    await this.#runner.call('goodbye', { device: oldest.id, at, signature: toHex(personalSign(this.keyBytes, text)) });
    await this.#until((n) => n.kind === 'room');
    await this.#runner?.call('signIn', {});
  }

  async #ownerIsThere() {
    const known = await this.#runner.call('person', { account: this.#owner });
    if (known?.devices.length) return true;
    const came = this.#until((n) => n.kind === 'person' && n.account === this.#owner);
    await this.#runner.call('lookUp', { account: this.#owner });
    if (!(await came)) throw new Error(this.#health.lastError ?? 'the message server did not answer');
    return Boolean((await this.#runner.call('person', { account: this.#owner }))?.devices.length);
  }

  async #close() {
    this.#runner?.close();
    this.#runner = null;
    this.#dm = null;
    const engine = this.#engine;
    this.#engine = null;
    // What was being asked of the engine ends first; a program that is asked from outside does not answer at once.
    await new Promise((r) => { setTimeout(r, 0); });
    await engine?.close();
  }

  /** For doctor: connects, looks for the owner and leaves. Opens no chat and sends nothing. */
  async probe() {
    try {
      await this.#comeIn();
      return { address: this.#address, ownerHasInbox: await this.#ownerIsThere(), network: 'ledger' };
    } finally {
      await this.#close();
      this.#set({ state: 'stopped' });
    }
  }

  async start(onMessage, { since = null } = {}) {
    this.#set({ state: 'connecting', lastError: null });
    const from = typeof since === 'function' ? since() : Number.isFinite(since) ? since : Date.now();
    try {
      await this.#comeIn();
      if (!(await this.#ownerIsThere())) throw new Error(`The owner ${this.cfg.owner} is not on Ledger Chat's own network yet. Open Ledger Chat once with that account.`);
      const group = await this.#runner.call('openPrivate', { account: this.#owner });
      // Each message is told once when it comes. First those that came while nobody was listening, then the rest, in order.
      this.#runner.onNote((n) => { if (n.kind === 'message' && n.group === group) this.#read(async () => this.#deliver(await this.#runner?.call('message', { id: n.id }), onMessage)); });
      const missed = await this.#runner.call('messages', { group, after: Math.max(0, Math.floor(from) - 1) });
      this.#read(async () => { let n = 0; for (const m of missed) n += this.#deliver(m, onMessage); this.#set({ caughtUp: this.#health.caughtUp + n }); });
      await this.#reading;
      this.#dm = group;
    } catch (e) {
      await this.#close();
      const why = this.tokens.lastError ?? e;
      this.#set({ state: 'stopped', lastError: why?.message ?? String(why) });
      throw why;
    }
  }
  #read(f) { this.#reading = this.#reading.then(f).catch((e) => this.log(`ledger network: a message could not be read: ${e?.message ?? e}`)); }

  #deliver(m, onMessage) {
    if (!m || m.account === this.#account || m.state !== 'sent') return 0;
    onMessage({ id: messageName(m), fromOwner: m.account === this.#owner, text: m.text, sentAt: m.at });
    return 1;
  }

  async send(text, key) {
    if (!this.#dm) throw new Error('Not connected.');
    // Ledger Chat still lists this agent, or it says why not.
    await this.tokens.credential();
    const id = (key ? sha256(`ledgerchat-agent:${key}`) : randomBytes(16).toString('hex')).slice(0, 32);
    await this.#runner.call('send', { group: this.#dm, text, id });
    const end = Date.now() + this.leaves;
    let state;
    while ((state = (await this.#runner?.call('message', { id }))?.state) === 'waiting' && Date.now() < end) {
      await this.#until((n) => n.kind === 'message' && n.id === id, 500);
    }
    if (state === 'failed') throw new Error('the message was refused');
    if (state !== 'sent') throw Object.assign(new Error('there is no connection now'), { kept: true });
    return messageName({ id, device: this.#device, group: this.#dm });
  }

  async stop() {
    await this.#close();
    this.#set({ state: 'stopped' });
  }
}
