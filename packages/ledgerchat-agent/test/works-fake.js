// Anthropic's Managed Agents, as far as the works use it: real requests go through src/works/api.js to this, in memory.
// Shapes taken from the official SDK 1.25.0. `cut(n)` loses the answer of the next creation after doing it, as a dropped line does.
import { Bridge } from '../src/bridge.js';
import { MemoryStateStore } from '../src/state.js';
import { Api } from '../src/works/api.js';
import { Works } from '../src/works/works.js';
import { FakeTransport, clock } from './helpers.js';

export const KEY = `sk-ant-${'k'.repeat(40)}`;

export class FakeAnthropic {
  constructor(now) { this.now = now; this.agents = new Map(); this.environments = new Map(); this.sessions = new Map(); this.calls = []; this.fail = []; this.n = 0; }
  #id(p) { return `${p}_${String(++this.n).padStart(4, '0')}`; }
  #json(body, status = 200) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); }
  #error(status, type, message) { return this.#json({ type: 'error', error: { type, message } }, status); }

  /** { on: 'POST /v1/sessions', how: 'before' | 'after' | [status, type, message], times } */
  breaks(f) { this.fail.push({ times: 1, ...f }); }

  fetch = async (url, init) => {
    const u = new URL(url);
    const route = `${init.method} ${u.pathname}`;
    const body = init.body ? JSON.parse(init.body) : null;
    this.calls.push({ route, search: u.search, body, headers: init.headers });
    const f = this.fail.find((x) => x.times > 0 && (x.on instanceof RegExp ? x.on.test(route) : x.on === route));
    if (f) {
      f.times--;
      if (f.how === 'before') throw new TypeError('fetch failed');
      if (Array.isArray(f.how)) return this.#error(...f.how);
    }
    const r = this.#do(route, u, body);
    if (f?.how === 'after') throw new TypeError('fetch failed');
    return r;
  };

  #do(route, u, body) {
    const iso = () => new Date(this.now()).toISOString();
    if (route === 'GET /v1/agents') return this.#json({ data: [], next_page: null });
    if (route === 'POST /v1/agents') { const id = this.#id('agent'); this.agents.set(id, body); return this.#json({ id }); }
    if (route === 'POST /v1/environments') { const id = this.#id('env'); this.environments.set(id, body); return this.#json({ id }); }
    if (route === 'POST /v1/sessions') {
      if (!this.agents.has(body.agent)) return this.#error(404, 'not_found_error', 'agent not found');
      const id = this.#id('sesn');
      this.sessions.set(id, { id, ...body, status: 'running', events: [], cents: 2, outcome: 'running', why: null, files: {}, created_at: iso() });
      return this.#json(this.#view(this.sessions.get(id)));
    }
    if (route === 'GET /v1/sessions') {
      const since = Date.parse(u.searchParams.get('created_at[gte]'));
      return this.#json({ data: [...this.sessions.values()].filter((s) => s.agent === u.searchParams.get('agent_id') && Date.parse(s.created_at) >= since).map((s) => this.#view(s)), next_page: null });
    }
    if (route === 'GET /v1/files') { const s = this.sessions.get(u.searchParams.get('scope_id')); return this.#json({ data: Object.keys(s?.files ?? {}).map((filename) => ({ id: `file_${s.id}_${filename.replace(/\W/g, '')}`, filename })), next_page: null }); }
    let m = route.match(/^GET \/v1\/files\/file_(sesn_\d+)_(\w+)\/content$/);
    if (m) { const s = this.sessions.get(m[1]); return new Response(Object.entries(s.files).find(([k]) => k.replace(/\W/g, '') === m[2])[1]); }
    m = route.match(/^(GET|POST|DELETE) \/v1\/sessions\/(\w+)(\/events)?$/);
    const s = m && this.sessions.get(m[2]);
    if (!s) return this.#error(404, 'not_found_error', 'not found');
    if (m[3]) {
      if (m[1] === 'GET') return this.#json({ data: s.events.filter((e) => u.searchParams.getAll('types[]').includes(e.type)), next_page: null });
      for (const e of body.events) { s.heard = [...(s.heard ?? []), e]; if (e.type === 'user.interrupt') { s.outcome = 'interrupted'; this.pause(s.id, 'end_turn'); } else s.status = 'running'; }
      return this.#json({ data: [] });
    }
    if (m[1] === 'POST') { s.budget = body.budget; s.status = 'running'; return this.#json(this.#view(s)); }
    if (m[1] === 'DELETE') { this.sessions.delete(s.id); return this.#json({ id: s.id, type: 'session_deleted' }); }
    return this.#json(this.#view(s));
  }

  #view(s) { return { id: s.id, type: 'session', status: s.status, metadata: s.metadata, title: s.title, created_at: s.created_at, outcome_evaluations: s.outcome ? [{ type: 'outcome_evaluation', result: s.outcome, explanation: null }] : [], usage: { list_cost: { amount: String(s.cents), currency: 'USD' } } }; }

  // ---------- what the agent in the cloud does ----------
  get only() { if (this.sessions.size !== 1) throw new Error(`${this.sessions.size} sessions`); return [...this.sessions.values()][0]; }
  says(id, text) { this.sessions.get(id).events.push({ id: this.#id('evt'), type: 'agent.message', content: [{ type: 'text', text }], processed_at: new Date(this.now()).toISOString() }); }
  pause(id, why, outcome) { const s = this.sessions.get(id); s.status = 'idle'; if (outcome) s.outcome = outcome; s.events.push({ id: this.#id('evt'), type: 'session.status_idle', stop_reason: { type: why }, processed_at: new Date(this.now()).toISOString() }); }
  finishes(id, { text = 'The answer.', summary = 'Three venues.', outcome = 'satisfied' } = {}) { if (text !== null) this.sessions.get(id).files['result.md'] = text; if (summary) this.says(id, `SUMMARY: ${summary}`); this.pause(id, 'end_turn', outcome); }
}

/** An agent with everything around it. `restart()` is the program killed and started again: only what was on disk stays. */
export async function rig({ key = KEY, start = Date.UTC(2027, 0, 1, 20), language = 'en', locked = () => false } = {}) {
  const now = clock(start);
  const cloud = new FakeAnthropic(now);
  const disk = { bridge: new MemoryStateStore(), works: new MemoryStateStore() };
  const logs = [];
  const r = { now, cloud, disk, logs, sent: [] };
  const open = async () => {
    r.t = new FakeTransport();
    const send = r.t.send.bind(r.t);
    r.t.send = async (text, k) => { const id = await send(text, k); r.sent.push(text); return id; };
    r.bridge = new Bridge({ transport: r.t, agentName: 'Home', now, store: disk.bridge, language, takesOrders: true, sleep: async () => {}, awayAfterMs: 0, log: (l) => logs.push(l) });
    r.works = new Works({ bridge: r.bridge, api: key ? new Api({ key, fetchImpl: cloud.fetch }) : null, store: disk.works, language, now, isLocked: locked, log: (l) => logs.push(l) });
    await r.bridge.start();
  };
  r.restart = async () => { await r.bridge.stop(); await open(); };
  r.hear = (text, extra = {}) => r.t.fromOwner(text, { sentAt: now(), ...extra });
  /** Time goes by, with the program looking as often as it would. */
  r.pass = async (ms, step = 15_000) => { for (let t = 0; t < ms; t += step) { now.advance(Math.min(step, ms - t)); await r.works.tick(); } };
  r.take = () => r.sent.splice(0);
  await open();
  return r;
}

export const order = (code, o = {}, n = 1) => {
  const json = JSON.stringify({ v: 1, goal: 'Compare venues for 80 people', done: ['There are three'], cap: 100, web: true, quotes: [], lang: 'en', ...o });
  const size = Math.ceil(json.length / n);
  return Array.from({ length: n }, (_, i) => `/work ${code} ${i + 1}/${n}\n${json.slice(i * size, (i + 1) * size)}`);
};
