// The works: pieces of work that Claude does in Anthropic's cloud while this computer, and the phone, may be off.
//
// This program only starts them, looks at how they go and tells the owner. What it knows is in works.json, and it is written there
// before it is done, so that killing this program at any moment neither loses a work nor pays for one twice:
//   - a session is created only after "I am about to" is on disk, with a mark of its own that Anthropic keeps with it;
//   - if the answer to that creation is lost, the session is looked for by its mark before another one is made.
//
// It asks Anthropic every minute instead of keeping a line open: a work takes minutes or hours, and it says at most one thing every
// fifteen minutes. Nothing here can write to anybody else, pay, or reach the chat the work came from: the phone gives a code, no name.
import { randomBytes } from 'node:crypto';
import { STATE_VERSION } from '../state.js';
import { notice, withAction } from '../notices.js';
import { ApiError } from './api.js';
import { read } from './machine.js';
import { LIVE, PART, partMessage, plain, reportMessage, workMessage } from './message.js';
import { DEFAULT_MODEL } from './model.js';
import { PARTS_WAIT_MS, checkOrder, readOrder } from './order.js';
import { agentSpec, environmentSpec, outcome, progress, wordsOf } from './prompt.js';

/** At the same time. The others wait for their turn. */
export const MAX_LIVE = 3;
export const PROGRESS_MS = 15 * 60_000;
/** After an answer is lost, this long before looking for the session it may have made. */
export const LOST_MS = 60_000;
const SOON_MS = 15_000;
const LOOK_MS = 60_000;
const FIRST_MS = 2 * 60_000;
const IDLE_MS = 3600_000;
const KEEP_MS = 30 * 24 * 3600_000;
const MAX_KEPT_RESULT = 60_000;
const PARTS_AT_ONCE = 4;
/** How many times an answer's file is looked for before the last words are taken instead. */
const FILE_TRIES = 4;
const MAX_HANDLED = 300;

const usd = (cents) => `$${(cents / 100).toFixed(2)}`;
const empty = () => ({ v: STATE_VERSION, made: {}, pieces: {}, works: {}, handled: [], night: null });

/** An answer in pieces, cut at a paragraph or a sentence where it can. */
function pieces(text) {
  const out = [];
  let rest = plain(text).trim();
  while (rest) {
    if (rest.length <= PART) { out.push(rest); break; }
    let cut = rest.lastIndexOf('\n\n', PART);
    if (cut < PART * 0.5) cut = rest.lastIndexOf('\n', PART);
    if (cut < PART * 0.5) cut = rest.lastIndexOf('. ', PART) + 1;
    if (cut < PART * 0.5) cut = rest.lastIndexOf(' ', PART);
    if (cut < PART * 0.5) cut = PART;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return out;
}

export class Works {
  #d;
  #stopped = false;
  #wake = null;
  #poked = false;
  #ticking = null;
  #off = null;

  /** `api`: null when this computer has no key; the orders are then answered with how to give it one. */
  constructor({ bridge, api, store, language = 'en', model = DEFAULT_MODEL, isLocked = () => false, now = () => Date.now(), log = () => {}, makeMark = () => randomBytes(8).toString('hex') }) {
    this.bridge = bridge; this.api = api; this.store = store; this.lang = language; this.model = model;
    this.isLocked = isLocked; this.now = now; this.log = log; this.makeMark = makeMark;
    const had = store.load();
    this.#d = had && typeof had === 'object' ? { ...empty(), ...had } : empty();
    if (this.#d.night) bridge.quiet(this.#d.night.until); // before anything is sent
    this.#off = bridge.onOrder(() => this.poke());
  }

  #t(key) { return notice(this.lang, 'work')[key]; }
  #save() { this.store.save(this.#d); }
  #all() { return Object.values(this.#d.works); }
  get night() { return this.#d.night; }
  get live() { return this.#all().filter((w) => LIVE.has(w.state)).length; }
  has(code) { return Object.hasOwn(this.#d.works, String(code).toUpperCase()); }
  /** For tests and `log`: never the order or the answer. */
  summary() { return this.#all().map(({ code, state, cents, step, total }) => ({ code, state, cents: cents ?? null, step: step ?? null, total: total ?? null })); }

  #mark(w, dirty, reply = false) {
    w.rev = (w.rev ?? 0) + 1;
    if (w.dirty !== 'state') w.dirty = dirty;
    if (reply) w.reply = true;
  }

  #set(w, state, why = null) {
    if (w.state === state && (w.why ?? null) === why) return;
    w.state = state;
    w.why = why;
    if (!LIVE.has(state)) { w.endedAt = this.now(); delete w.stopping; }
    this.#mark(w, 'state');
  }

  // ---------- what the daemon hands over: "/stop K7Q2", "/more K7Q2", "/lock" ----------

  /** True if the code is a work's: the daemon then leaves it alone. */
  stop(code) {
    const w = this.#d.works[String(code).toUpperCase()];
    if (!w) return false;
    if (LIVE.has(w.state)) { w.stopping = true; w.dueAt = 0; w.reply = true; } else this.#mark(w, 'state', true);
    this.#save();
    this.poke();
    return true;
  }

  more(code) {
    const w = this.#d.works[String(code).toUpperCase()];
    if (!w) return false;
    w.wantsMore = true;
    this.#save();
    this.poke();
    return true;
  }

  stopAll() { for (const w of this.#all()) if (LIVE.has(w.state)) { w.stopping = true; w.dueAt = 0; } this.#save(); this.poke(); }

  // ---------- orders ----------

  async #orders() {
    for (const o of this.bridge.orders()) {
      if (!this.#d.handled.includes(o.id)) {
        await this.#order(o);
        this.#d.handled = [...this.#d.handled, o.id].slice(-MAX_HANDLED);
      }
      this.#save(); // first here, then out of the bridge: an order handled twice is recognised, one lost is not
      this.bridge.orderKept(o.id);
    }
    for (const [code, p] of Object.entries(this.#d.pieces)) {
      if (this.now() - p.at < PARTS_WAIT_MS) continue;
      delete this.#d.pieces[code];
      this.#refuse(code, 'pieces');
    }
  }

  /** A work that never started, so that the phone has a state to show for its code. */
  #refuse(code, why) {
    if (!code || this.#d.works[code]) return;
    this.#d.works[code] = { code, mark: this.makeMark(), createdAt: this.now(), endedAt: this.now(), state: 'failed', why };
    this.#mark(this.#d.works[code], 'state', true);
  }

  #say(key, ...args) {
    return this.bridge.post(notice(this.lang, key, ...args), { reply: true }).catch((e) => this.log(`ledgerchat-agent: not sent (${e?.message ?? e})`));
  }

  async #order({ text, at, cut }) {
    const o = cut ? { kind: 'bad', code: readOrder(text, this.now()).code } : readOrder(text, this.now());
    const w = o.code ? this.#d.works[o.code] : null;
    switch (o.kind) {
      case 'work': {
        if (w) return this.#mark(w, 'state', true); // the same code is the same work
        let p = this.#d.pieces[o.code];
        if (!p || p.n !== o.n) p = this.#d.pieces[o.code] = { n: o.n, at: this.now(), got: {} };
        p.got[o.i] = o.piece;
        if (Object.keys(p.got).length < p.n) return undefined;
        delete this.#d.pieces[o.code];
        if (!this.api) return this.#refuse(o.code, 'noKey');
        if (this.isLocked()) return this.#refuse(o.code, 'locked');
        let order;
        try { order = checkOrder(Array.from({ length: p.n }, (_, i) => p.got[i + 1]).join('')); } catch (e) { return this.#refuse(o.code, e.message); }
        this.#d.works[o.code] = { code: o.code, mark: this.makeMark(), createdAt: this.now(), askedAt: at, state: 'queued', why: null, order, cents: null, cap: order.cap };
        return this.#mark(this.#d.works[o.code], 'state', true);
      }
      case 'answer':
        if (!w) return this.#refuse(o.code, 'unknown');
        if (w.state !== 'asks' || !o.text) return this.#mark(w, 'state', true);
        w.answers = [...(w.answers ?? []), o.text];
        if (w.answers.length < w.asks.length) return this.#mark(w, 'state', true);
        w.send = w.asks.map((d, i) => `${d.q}\n${this.#chosen(d, w.answers[i])}`).join('\n\n');
        w.decided = (w.decided ?? 0) + w.asks.length;
        delete w.asks; delete w.answers;
        return this.#resume(w);
      case 'cap':
        if (!w) return this.#refuse(o.code, 'unknown');
        if (w.state !== 'parked') return this.#mark(w, 'state', true);
        if (o.cents <= Math.max(w.cents ?? 0, w.cap)) { w.note = 'notRaised'; return this.#mark(w, 'state', true); }
        w.cap = o.cents; w.raise = o.cents;
        return this.#resume(w);
      case 'done':
        if (!w) return this.#refuse(o.code, 'unknown');
        w.erase = true; w.dueAt = 0;
        if (LIVE.has(w.state)) w.stopping = true;
        return undefined;
      case 'night':
        this.#d.night = { until: o.until, label: o.label, began: this.now() };
        this.bridge.quiet(null);
        await this.#say('nightOn', o.clock); // the last thing said: from here on, nothing until they write again
        return this.bridge.quiet(o.until, at);
      case 'nightOff':
        if (!this.#d.night) return undefined;
        this.#d.night = null;
        this.bridge.quiet(null);
        await this.#say('nightOff');
        return this.bridge.flushHeld();
      case 'badNight': return this.#say('nightBad');
      default: return o.code ? (w ? this.#mark(w, 'state', true) : this.#refuse(o.code, 'unreadable')) : undefined;
    }
  }

  /** "2" or the option's own words → the option; anything else, the person's words. */
  #chosen(d, answer) { const n = Number(answer.match(/^\s*(\d)\s*$/)?.[1]); return n >= 1 && n <= d.options.length ? d.options[n - 1] : answer; }

  #resume(w) {
    w.startedAt = this.now(); w.dueAt = 0; w.tries = 0;
    this.#set(w, 'working', 'resumed');
    w.reply = true;
  }

  // ---------- Anthropic ----------

  async #advance(w) {
    if (w.dueAt > this.now()) return;
    try {
      if (w.erase && !LIVE.has(w.state)) { await this.#erase(w); return; }
      if (!LIVE.has(w.state)) return;
      if (!this.api) { if (!w.session) this.#set(w, 'failed', 'noKey'); w.dueAt = this.now() + IDLE_MS; return; }
      if (!w.session) { await this.#create(w); return; }
      await this.#drive(w);
      if (LIVE.has(w.state)) await this.#look(w);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      this.#trouble(w, e);
    }
  }

  async #create(w) {
    if (w.stopping && !w.trying) { this.#set(w, 'stopped', 'stopped'); return; }
    const going = this.#all().filter((x) => LIVE.has(x.state) && x !== w && (x.session || x.trying)).length;
    if (going >= MAX_LIVE && !w.trying) {
      if (w.why !== 'turn') { w.why = 'turn'; this.#mark(w, 'state'); }
      w.dueAt = this.now() + LOOK_MS;
      return;
    }
    if (w.trying) {
      if (this.now() - w.trying.at < LOST_MS) { w.dueAt = w.trying.at + LOST_MS; return; }
      const id = await this.api.findSession({ agent: w.trying.agent, mark: w.mark, since: w.trying.at - 3600_000 });
      if (id) { this.#began(w, id); return; }
      delete w.trying; // it never got there: it can be made without paying twice
      if (w.stopping) { this.#set(w, 'stopped', 'stopped'); return; }
    }
    const made = await this.#agentFor(w.order.web);
    w.trying = { at: this.now(), agent: made.agent };
    this.#save(); // if this fails, it throws, and nothing is created
    try {
      const id = await this.api.createSession({ agent: made.agent, environment: made.environment, cents: w.cap, title: `Ledger Chat ${w.code}`, mark: w.mark, events: [outcome(w.order)] });
      this.#began(w, id);
    } catch (e) {
      if (!e?.unsure) delete w.trying;
      if (e?.kind === 'missing') { delete this.#d.made[w.order.web ? 'web' : 'closed']; w.lost = (w.lost ?? 0) + 1; if (w.lost < 3) { w.dueAt = 0; return; } }
      throw e;
    }
  }

  #began(w, id) {
    w.session = id;
    delete w.trying;
    w.startedAt = this.now();
    w.dueAt = this.now() + SOON_MS;
    w.state = 'working';
    w.why = 'queued';
    this.#mark(w, 'state');
    this.#save();
  }

  async #agentFor(web) {
    const kind = web ? 'web' : 'closed';
    const { spec, hash } = agentSpec({ web, model: this.model });
    const had = this.#d.made[kind];
    if (had?.hash === hash) return had;
    const agent = await this.api.createAgent(spec);
    const environment = await this.api.createEnvironment(environmentSpec({ web }));
    this.#d.made[kind] = { hash, agent, environment };
    this.#save();
    return this.#d.made[kind];
  }

  /** What is waiting to be told to the session: stop, a higher limit, the owner's answers. */
  async #drive(w) {
    if (w.stopping && !w.interrupted) { await this.api.interrupt(w.session); w.interrupted = true; w.dueAt = this.now() + 5_000; }
    if (w.raise) { await this.api.raise(w.session, w.raise); delete w.raise; }
    if (w.send) {
      // Its answer was lost the last time: if the session is moving, it did get there.
      if (w.sendTried) { const s = await this.api.session(w.session); if (s.status === 'running' || s.status === 'rescheduling') { delete w.send; delete w.sendTried; return; } }
      w.sendTried = true;
      this.#save();
      await this.api.say(w.session, `${w.send}\n\nGo on with this. Update result.md, and end with a new SUMMARY line.`);
      delete w.send; delete w.sendTried;
    }
  }

  async #look(w) {
    const s = await this.api.session(w.session);
    const events = await this.api.events(w.session);
    if (s.cents !== null) w.cents = s.cents;
    w.errors = 0;
    const said = events.filter((e) => e.type === 'said').map((e) => e.text);
    const pause = events.filter((e) => e.type === 'idle').at(-1);
    const fresh = pause && pause.id !== w.seenPause ? pause : null;
    const p = progress(said);
    const asks = p.decisions.slice(w.decided ?? 0, (w.decided ?? 0) + 5);
    const now = this.now();
    if (fresh && w.pausedAt?.id !== fresh.id) w.pausedAt = { id: fresh.id, at: now };
    const r = read({ status: s.status, idle: fresh?.why ?? null, outcome: s.outcome, asks: asks.length, stopping: w.stopping === true, idleFor: fresh ? now - w.pausedAt.at : 0 });

    if (r.state === 'working') {
      if (p.total !== (w.total ?? null) || p.step !== (w.step ?? null) || p.doing !== (w.doing ?? '')) {
        w.total = p.total; w.step = p.step; w.doing = p.doing; w.why = null;
        this.#mark(w, 'progress');
      }
      w.dueAt = now + (w.stopping ? 5_000 : now - w.startedAt < FIRST_MS ? SOON_MS : LOOK_MS);
      return;
    }

    // It has paused: what it wrote, before saying so. Without the file, its last words.
    let text = null;
    if (s.status !== 'terminated') {
      text = await this.api.result(w.session);
      if (text === null && (r.state === 'ready' || r.state === 'asks') && (w.tries = (w.tries ?? 0) + 1) < FILE_TRIES) { w.dueAt = now + 5_000; return; }
    }
    text = (text ?? wordsOf(said.at(-1) ?? '')).trim();
    if (text) w.result = text.slice(0, MAX_KEPT_RESULT);
    w.at = 0;
    w.total = p.total; w.step = r.state === 'ready' ? p.total : p.step; w.doing = '';
    w.brief = p.summary;
    if (r.state === 'asks') w.asks = asks;
    if (pause) w.seenPause = pause.id;
    delete w.pausedAt; delete w.interrupted;
    this.#set(w, r.state, r.why ?? null);
  }

  async #erase(w) {
    if (w.session) await this.api?.erase(w.session);
    for (const k of ['session', 'order', 'result', 'brief', 'asks', 'answers', 'doing', 'step', 'total', 'erase', 'send']) delete w[k];
    this.#set(w, 'erased', 'erased');
    w.reply = true;
  }

  #trouble(w, e) {
    const now = this.now();
    this.log(`ledgerchat-agent: work ${w.code}: ${e.kind}${e.status ? ` ${e.status}` : ''}${e.message && e.message !== e.kind ? ` (${e.message})` : ''}`);
    const passing = e.kind === 'offline' || e.kind === 'busy' || e.kind === 'rate';
    if (!passing && w.session && e.kind === 'missing') { delete w.session; w.erase ? this.#set(w, 'erased', 'erased') : this.#set(w, 'failed', 'ended'); return; }
    if (!passing && !w.session && !w.trying) { this.#set(w, 'failed', e.kind === 'missing' ? 'declined' : e.kind); return; }
    // It goes on in the cloud whatever happens here: try again later, and say once if the owner has something to fix.
    if ((e.kind === 'key' || e.kind === 'credit' || e.kind === 'forbidden') && w.why !== e.kind) { w.why = e.kind; this.#mark(w, 'state'); }
    w.errors = (w.errors ?? 0) + 1;
    w.dueAt = now + Math.max(e.waitMs ?? 0, Math.min(5 * 60_000, SOON_MS * 2 ** Math.min(5, w.errors - 1)));
  }

  // ---------- the owner ----------

  #view(w) {
    const t = (k) => { const x = this.#t(k); return typeof x === 'function' ? x(usd(w.cap ?? 0)) : x; };
    const base = { code: w.code, state: w.state, step: w.step, total: w.total, cents: w.cents, more: Boolean(w.result) && !LIVE.has(w.state) };
    const note = w.note ? `${t(w.note)}\n` : '';
    if (w.state === 'asks') { const d = w.asks[(w.answers ?? []).length]; return { ...base, body: d.q, options: d.options }; }
    if (w.state === 'ready') return { ...base, body: [w.why ? t(w.why) : '', w.brief || (w.why ? '' : t('ready'))].filter(Boolean).join('\n') };
    if (LIVE.has(w.state)) return { ...base, body: (w.why && t(w.why)) || w.doing || t(w.state) };
    return { ...base, body: note + (t(w.why ?? w.state) ?? t(w.state)) };
  }

  async #tell() {
    const now = this.now();
    for (const w of this.#all()) {
      if (w.wantsMore) { await this.#sendParts(w); continue; }
      if (!w.dirty || w.tellAt > now) continue;
      if (this.#d.night && !w.reply) continue;
      const first = w.dirty === 'progress' && w.step === 0 && !w.planTold;
      if (w.dirty === 'progress' && !w.reply && !first && now - (w.toldAt ?? 0) < PROGRESS_MS) continue;
      if (!(await this.#post(w, workMessage(this.#view(w)), `${w.mark}:${w.rev}`, w.reply === true))) continue;
      if (w.step === 0) w.planTold = true;
      w.dirty = null; w.reply = false; delete w.note; w.toldAt = now;
      this.#save();
    }
  }

  /** True when it went, or waits on this computer for a connection. */
  async #post(w, text, key, reply) {
    try { await this.bridge.post(text, { key, reply }); return true; } catch (e) {
      if (e?.code === 'SEND_WAITING') return true;
      if (e?.code === 'QUIET') { w.reply = false; return false; }
      this.log(`ledgerchat-agent: work ${w.code} not told (${e?.message ?? e})`);
      w.tellAt = this.now() + LOOK_MS;
      return false;
    }
  }

  async #sendParts(w) {
    const all = pieces(w.result ?? '');
    if (!all.length) { w.wantsMore = false; this.#mark(w, 'state', true); return; }
    const from = w.at > 0 && w.at < all.length ? w.at : 0;
    const to = Math.min(all.length, from + PARTS_AT_ONCE);
    for (let i = from; i < to; i++) {
      const text = partMessage(w.code, i + 1, all.length, all[i]);
      const last = i === to - 1 && to < all.length;
      if (!(await this.#post(w, last ? withAction(text, '/more', w.code) : text, `${w.mark}:${w.rev}:part:${i}:${this.now()}`, true))) break;
      w.at = i + 1;
    }
    w.wantsMore = false;
    this.#save();
  }

  /** At the hour: one message with what happened. If there is nothing to say, none. */
  async #morning() {
    const night = this.#d.night;
    if (!night || this.now() < night.until || night.tryAt > this.now()) return;
    const order = ['asks', 'ready', 'parked', 'failed', 'stopped', 'working', 'queued'];
    const list = this.#all().filter((w) => w.state !== 'erased' && !w.erase && (w.dirty === 'state' || LIVE.has(w.state) || w.state === 'asks' || w.state === 'parked'))
      .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.createdAt - b.createdAt);
    if (list.length) {
      const { text, shown } = reportMessage(night.label, list.map((w) => this.#view(w)), (n) => notice(this.lang, 'reportMore', n));
      try { await this.bridge.post(text, { key: `report:${night.until}` }); } catch (e) {
        if (e?.code !== 'SEND_WAITING') { night.tryAt = this.now() + LOOK_MS; this.log(`ledgerchat-agent: report not sent (${e?.message ?? e})`); return; }
      }
      for (const w of list.slice(0, shown)) { w.dirty = null; w.reply = false; w.toldAt = this.now(); }
    }
    this.#d.night = null;
    this.bridge.quiet(null);
    this.#save();
    await this.bridge.flushHeld();
  }

  // ---------- the loop ----------

  /** One pass. Never two at once; never throws for what Anthropic or the network do. */
  tick() {
    this.#ticking ??= this.#pass().finally(() => { this.#ticking = null; });
    return this.#ticking;
  }

  async #pass() {
    await this.#orders();
    for (const w of this.#all()) await this.#advance(w);
    for (const w of this.#all()) if (!LIVE.has(w.state) && !w.dirty && !w.session && this.now() - (w.endedAt ?? 0) > KEEP_MS) delete this.#d.works[w.code];
    this.#save();
    await this.#morning();
    await this.#tell();
    this.#save();
  }

  #next() {
    const now = this.now();
    const at = [now + IDLE_MS];
    for (const w of this.#all()) {
      if (LIVE.has(w.state) || w.erase) at.push(w.dueAt ?? now);
      if (w.dirty && (!this.#d.night || w.reply)) at.push(w.dirty === 'progress' && !w.reply ? (w.toldAt ?? 0) + PROGRESS_MS : Math.max(w.tellAt ?? 0, now + 1000));
    }
    for (const p of Object.values(this.#d.pieces)) at.push(p.at + PARTS_WAIT_MS);
    if (this.#d.night) at.push(Math.max(this.#d.night.until, this.#d.night.tryAt ?? 0));
    return Math.max(500, Math.min(...at) - now);
  }

  poke() { if (this.#wake) this.#wake(); else this.#poked = true; }

  async loop() {
    while (!this.#stopped) {
      try { await this.tick(); } catch (e) { this.log(`ledgerchat-agent: works: ${e?.stack ?? e}`); await new Promise((r) => { setTimeout(r, 5_000).unref?.(); }); }
      if (this.#poked || this.#stopped) { this.#poked = false; continue; }
      // At most a minute: a laptop that wakes up must notice that hours have gone by.
      await new Promise((resolve) => {
        const done = () => { clearTimeout(t); this.#wake = null; resolve(); };
        const t = setTimeout(done, Math.min(this.#next(), LOOK_MS));
        this.#wake = done;
      });
    }
  }

  async stopLoop() { this.#stopped = true; this.#off?.(); this.poke(); await this.#ticking?.catch(() => {}); }
}
