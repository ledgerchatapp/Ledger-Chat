import { b64, unb64 } from '@/lib/nearby/note';
import { readFromApp, type Bridge, type FromApp } from '@/lib/nearby/bridge';

/** The part of the app: what NearService.java does with what the page says. */
export class Phone implements Bridge {
  on = true; open = true; marks = new Set<string>(); carries = new Map<string, string>(); inbox = new Map<string, string>(); dropped: string[] = []; log: Array<Record<string, unknown>> = [];
  private f: ((m: FromApp) => void) | null = null;
  private n = 0;
  say(m: Record<string, unknown>) { const x = readFromApp(JSON.stringify({ v: 1, ...m })); if (this.open && this.f && x) this.f(x); }
  state() { this.say({ op: 'state', on: this.on, why: 'ok', near: 1, carried: 0, waiting: 0 }); }
  give() { const all = [...this.inbox].map(([id, note]) => ({ id, note })); for (let i = 0; i < all.length; i += 32) this.say({ op: 'notes', items: all.slice(i, i + 32) }); }
  listen(f: (m: FromApp) => void) { this.f = f; return () => { this.f = null; }; }
  post(m: Record<string, unknown>) {
    if (!this.open) return false;
    this.log.push(m);
    if (m.op === 'hello') { this.state(); this.give(); }
    if (m.op === 'want') {
      const b = unb64(m.marks as string), got = [];
      for (let i = 0; i < b.length; i += 8) got.push(b64(b.slice(i, i + 8)));
      if (m.first && !m.add) this.marks = new Set();
      for (const g of got) this.marks.add(g);
      if (m.last) this.look();
    }
    if (m.op === 'send') { const ids = (m.notes as string[]).map((note) => { const id = (++this.n + this.salt).toString(16); this.carries.set(id, note); return id; }); this.say({ op: 'kept', id: m.id, ids, all: true }); }
    if (m.op === 'got') for (const id of m.ids as string[]) this.inbox.delete(id);
    if (m.op === 'drop') for (const id of m.ids as string[]) { this.carries.delete(id); this.dropped.push(id); }
    return true;
  }
  constructor(private salt: number) {}
  look() { let any = false; for (const [id, note] of this.carries) { if (!this.taken.has(id) && this.marks.has(b64(unb64(note).slice(2, 10)))) { this.taken.add(id); this.inbox.set(id, note); any = true; } } if (any) this.give(); }
  private taken = new Set<string>();
  /** Two phones close to each other: each takes what the other has. */
  static meet(a: Phone, b: Phone) { for (const [x, y] of [[a, b], [b, a]]) for (const [id, note] of [...x.carries]) if (!y.carries.has(id) && !y.dropped.includes(id)) y.carries.set(id, note); a.look(); b.look(); }
}
