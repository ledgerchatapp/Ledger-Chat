// Picks the transport for LEDGERCHAT_NETWORK. Each is loaded only when chosen, so its native library is
// never loaded for the other network.
import { AgentCredentialSource } from './credentials.js';
import { WireTokenSource, chatIsOnWire } from './wire/token.js';

/** How often an agent that is running asks if the chat has moved to the other network. */
export const LOOK_AGAIN_MS = 15 * 60_000;

const wireTokens = (cfg, credentials) => new WireTokenSource({ appUrl: cfg.appUrl, agentKey: cfg.agentKey, ...(credentials instanceof AgentCredentialSource ? { fetchImpl: credentials.fetchImpl, nowSeconds: credentials.nowSeconds } : {}) });

export async function makeTransport({ cfg, keyBytes, credentials, log }) {
  if (cfg.network === 'auto') return new AutoTransport({ cfg, keyBytes, credentials, log });
  if (cfg.network === 'ledger') {
    const { WireTransport } = await import('./wire/transport.js');
    return new WireTransport({ cfg, keyBytes, tokens: wireTokens(cfg, credentials), log });
  }
  if (cfg.network === 'labs') {
    const { LabsTransport } = await import('./labs-transport.js');
    return new LabsTransport({ cfg, keyBytes, credentials, log });
  }
  const { XmtpTransport } = await import('./xmtp-transport.js');
  return new XmtpTransport({ cfg, keyBytes, credentials, log });
}

/**
 * The network where the chat is. Ledger Chat moves from the XMTP Labs network to its own one day, for everybody at once, and
 * can go back. Ledger Chat says where it is; the agent looks when it starts and every fifteen minutes, and follows.
 */
export class AutoTransport {
  #now = null;
  #where = null;
  #timer = null;
  #args = null;
  #moving = null;

  constructor({ cfg, keyBytes, credentials, log = () => {}, tokens = wireTokens(cfg, credentials), make = makeTransport, every = LOOK_AGAIN_MS }) {
    Object.assign(this, { cfg, keyBytes, credentials, log, tokens, make, every });
  }
  get idempotentSends() { return this.#now?.idempotentSends ?? true; }
  address() { return this.#now?.address() ?? null; }
  health() { return this.#now?.health() ?? { state: 'stopped', since: null, lastError: null, reconnects: 0, caughtUp: 0 }; }
  async identity() { return (await this.#of(this.#where ?? 'labs')).identity(); }
  #of(network) { return this.make({ cfg: { ...this.cfg, network }, keyBytes: this.keyBytes, credentials: this.credentials, log: this.log }); }
  async #look() { return (await chatIsOnWire(this.tokens)) ? 'ledger' : 'labs'; }

  async probe() { return (await this.#of(await this.#look())).probe(); }

  async start(onMessage, opts) {
    this.#args = [onMessage, opts];
    await this.#go(await this.#look());
    this.#timer ??= setInterval(() => { this.follow().catch((e) => this.log(`ledgerchat-agent: ${e?.message ?? e}`)); }, this.every);
    this.#timer.unref?.();
  }
  async #go(where) {
    const next = await this.#of(where);
    await next.start(...this.#args);
    [this.#now, this.#where] = [next, where];
  }
  /** Asks where the chat is now, and moves if it is not here. If the other one does not answer, this one stays. */
  follow() {
    this.#moving ??= (async () => {
      const where = await this.#look();
      if (!this.#timer || where === this.#where) return false;
      const before = this.#now;
      await this.#go(where);
      this.log(`ledgerchat-agent: Ledger Chat is on ${networkLabel({ ...this.cfg, network: where })} now, and so is this agent`);
      await before?.stop();
      return true;
    })().finally(() => { this.#moving = null; });
    return this.#moving;
  }

  async send(text, key) {
    if (!this.#now) throw new Error('Not connected.');
    return this.#now.send(text, key);
  }
  async stop() {
    clearInterval(this.#timer);
    this.#timer = null;
    await this.#moving?.catch(() => {});
    await this.#now?.stop();
    this.#now = null;
  }
}

export function networkLabel(cfg) {
  if (cfg.network === 'auto') return 'the network Ledger Chat is on';
  if (cfg.network === 'ledger') return "Ledger Chat's own network";
  return cfg.network === 'labs' ? `XMTP Labs network (${cfg.labsEnv})` : `XMTP backend ${cfg.backendUrl}`;
}
