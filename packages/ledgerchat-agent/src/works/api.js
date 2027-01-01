// The only file that talks to Anthropic about works: Claude Managed Agents, with the person's own key.
// Paths and shapes as the official SDK (@anthropic-ai/sdk 1.25.0) sends them. The key goes in one header, to one address, and is
// taken out of anything that could be shown or kept.
export const ORIGIN = 'https://api.anthropic.com';
const VERSION = '2026-10-21';
const BETA = 'managed-agents-2026-04-01';
const WAIT_MS = 30_000;
const MAX_RESULT = 200_000;
const MAX_PAGES = 10;

/**
 * kind: 'offline' | 'key' | 'credit' | 'forbidden' | 'missing' | 'rate' | 'busy' | 'declined'.
 * `unsure`: it may have been done all the same (no answer came back), so a POST must not be repeated blindly.
 */
export class ApiError extends Error {
  constructor(kind, { status = 0, message = '', waitMs = 0, unsure = false } = {}) {
    super(message || kind);
    this.kind = kind; this.status = status; this.waitMs = waitMs; this.unsure = unsure;
  }
}

export const looksLikeKey = (k) => /^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(String(k ?? ''));

function kindOf(status, type, message) {
  if (/credit balance|billing/i.test(message) || type === 'billing_error' || status === 402) return 'credit';
  if (status === 401 || type === 'authentication_error') return 'key';
  if (status === 403 || type === 'permission_error') return 'forbidden';
  if (status === 404 || type === 'not_found_error') return 'missing';
  if (status === 429 || type === 'rate_limit_error') return 'rate';
  if (status >= 500 || type === 'overloaded_error' || type === 'api_error') return 'busy';
  return 'declined';
}

export class Api {
  #key;
  constructor({ key, fetchImpl = (u, i) => fetch(u, i), waitMs = WAIT_MS }) {
    if (!looksLikeKey(key)) throw new ApiError('key', { message: 'That is not an Anthropic API key.' });
    this.#key = key;
    this.fetchImpl = fetchImpl;
    this.waitMs = waitMs;
  }

  #clean(s) { return String(s ?? '').split(this.#key).join('[key]').slice(0, 300); }

  async #call(method, path, { body, query, raw = false } = {}) {
    const url = new URL(path, ORIGIN);
    for (const [k, v] of Object.entries(query ?? {})) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== null) url.searchParams.append(Array.isArray(v) ? `${k}[]` : k, String(x));
    let res;
    try {
      res = await this.fetchImpl(String(url), {
        method,
        headers: { 'x-api-key': this.#key, 'anthropic-version': VERSION, 'anthropic-beta': BETA, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(this.waitMs),
      });
    } catch (e) { throw new ApiError('offline', { message: this.#clean(e?.message), unsure: method !== 'GET' }); }
    if (!res.ok) {
      let type = ''; let message = '';
      try { const j = await res.json(); type = String(j?.error?.type ?? ''); message = String(j?.error?.message ?? ''); } catch { /* the status says enough */ }
      const wait = Number(res.headers?.get?.('retry-after'));
      throw new ApiError(kindOf(res.status, type, message), {
        status: res.status, message: this.#clean(message), waitMs: Number.isFinite(wait) && wait > 0 ? Math.min(3600, wait) * 1000 : 0,
        unsure: method !== 'GET' && res.status >= 500,
      });
    }
    try {
      if (raw) return (await res.text()).slice(0, MAX_RESULT);
      return res.status === 204 ? {} : await res.json();
    } catch (e) { throw new ApiError('offline', { message: this.#clean(e?.message), unsure: method !== 'GET' }); }
  }

  #id(v) { if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(v))) throw new ApiError('declined', { message: 'Unexpected id.' }); return v; }

  /** Free, sends nothing of the person's, and fails if the key cannot make works. */
  async check() { await this.#call('GET', '/v1/agents', { query: { limit: 1 } }); }
  async createAgent(spec) { return this.#id((await this.#call('POST', '/v1/agents', { body: spec })).id); }
  async createEnvironment(spec) { return this.#id((await this.#call('POST', '/v1/environments', { body: spec })).id); }

  async createSession({ agent, environment, cents, title, mark, events }) {
    const s = await this.#call('POST', '/v1/sessions', { body: {
      agent, environment_id: environment, title, metadata: { ledger_work: mark },
      budget: { type: 'limit', max_list_cost: { amount: String(cents), currency: 'USD' } },
      initial_events: events,
    } });
    return this.#id(s.id);
  }

  /** The session made for this mark, if the answer to its creation was lost. */
  async findSession({ agent, mark, since }) {
    let page;
    for (let i = 0; i < MAX_PAGES; i++) {
      const r = await this.#call('GET', '/v1/sessions', { query: { agent_id: agent, 'created_at[gte]': new Date(since).toISOString(), include_archived: true, limit: 100, page } });
      const s = (r.data ?? []).find((x) => x?.metadata?.ledger_work === mark);
      if (s) return this.#id(s.id);
      if (!r.next_page) return null;
      page = r.next_page;
    }
    return null;
  }

  /** { status, outcome, why, cents } */
  async session(id) {
    const s = await this.#call('GET', `/v1/sessions/${this.#id(id)}`);
    const o = (s.outcome_evaluations ?? []).at(-1);
    const cents = Number(s.usage?.list_cost?.amount);
    return { status: String(s.status), outcome: o ? String(o.result) : null, why: o?.explanation ? String(o.explanation) : '', cents: Number.isFinite(cents) ? cents : null };
  }

  /** What the agent said and each time it paused, oldest first. Tool results, which can be large, are not asked for. */
  async events(id) {
    const out = [];
    let page;
    for (let i = 0; i < MAX_PAGES; i++) {
      const r = await this.#call('GET', `/v1/sessions/${this.#id(id)}/events`, { query: { types: ['agent.message', 'session.status_idle'], order: 'asc', limit: 100, page } });
      for (const e of r.data ?? []) {
        if (e?.type === 'agent.message') out.push({ id: String(e.id), type: 'said', text: (e.content ?? []).filter((c) => c?.type === 'text').map((c) => String(c.text)).join('\n') });
        else if (e?.type === 'session.status_idle') out.push({ id: String(e.id), type: 'idle', why: String(e.stop_reason?.type ?? ''), at: Date.parse(e.processed_at) || 0 });
      }
      if (!r.next_page) break;
      page = r.next_page;
    }
    return out;
  }

  async say(id, text) { await this.#call('POST', `/v1/sessions/${this.#id(id)}/events`, { body: { events: [{ type: 'user.message', content: [{ type: 'text', text }] }] } }); }
  async interrupt(id) { await this.#call('POST', `/v1/sessions/${this.#id(id)}/events`, { body: { events: [{ type: 'user.interrupt' }] } }); }
  async raise(id, cents) { await this.#call('POST', `/v1/sessions/${this.#id(id)}`, { body: { budget: { type: 'limit', max_list_cost: { amount: String(cents), currency: 'USD' } } } }); }

  /** The answer it wrote, or null if it is not there (yet: a file can take a few seconds to be listed). */
  async result(id) {
    const r = await this.#call('GET', '/v1/files', { query: { scope_id: this.#id(id), limit: 100 } });
    const f = (r.data ?? []).filter((x) => /(^|\/)result\.md$/.test(String(x?.filename))).at(-1);
    return f ? this.#call('GET', `/v1/files/${this.#id(f.id)}/content`, { raw: true }) : null;
  }

  /** Its history and its files, for good. Already gone counts as done. */
  async erase(id) { try { await this.#call('DELETE', `/v1/sessions/${this.#id(id)}`); } catch (e) { if (e?.kind !== 'missing') throw e; } }
}
