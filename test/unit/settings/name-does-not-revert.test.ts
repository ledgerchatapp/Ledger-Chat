/**
 * 29 Dec 2026: a name you changed does not go back by itself. The settings engine keeps your name
 * with every other setting in one object, and sent and read that object whole. Three ways to lose it:
 *  - three failed saves unlocked the reading of the old copy, which replaced the new name;
 *  - another device with an old copy changed the wallpaper, and sent its old name with it;
 *  - a new device that could not read the settings once saved the defaults over them, with no name.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const W = '0x' + '7'.repeat(40);

function storage() {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); }, clear: () => m.clear(),
  };
}

/** The real route's rule (lib/settings/store.ts) over an object, and a switch for the failures. */
const server = { row: {} as Record<string, any>, read: true, write: true };
async function answer(_url: string, init?: any) {
  const { mergeChanged } = await import('@/lib/settings/merge');
  if (!init?.method || init.method === 'GET') return server.read ? { ok: true, json: async () => ({ settings: { ...server.row } }) } : { ok: false, status: 500, json: async () => ({}) };
  if (!server.write) throw new TypeError('Failed to fetch');
  const { settings, changed } = JSON.parse(init.body);
  server.row = mergeChanged(server.row, settings, changed);
  return { ok: true, json: async () => ({ settings: { ...server.row } }) };
}

/** A device: its own memory, its own storage, the same server. */
async function device() {
  vi.resetModules();
  const s = storage();
  const w: any = { localStorage: s, dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} };
  const enter = () => { (globalThis as any).window = w; (globalThis as any).localStorage = s; };
  enter();
  const { pxeEngine } = await import('@/lib/wallet/SettingsEnginePXE');
  return { engine: pxeEngine, enter, storage: s };
}
const settle = () => new Promise((r) => setTimeout(r, 90));

describe('the name you chose stays', () => {
  const g = globalThis as any;
  const before = { window: g.window, localStorage: g.localStorage, fetch: g.fetch };
  beforeEach(() => {
    server.row = { displayName: 'Ana', theme: 'light', last_synced_at: 1_000 };
    server.read = true; server.write = true;
    g.fetch = vi.fn(answer);
  });
  afterEach(async () => { await settle(); Object.assign(g, before); });

  it('several failed saves, and then the network comes back: the new name is kept and sent', async () => {
    const a = await device();
    await a.engine.mountNode(W);
    server.write = false;
    await a.engine.mutate(W, 'displayName', 'Ana Ruiz');
    await settle();
    for (let i = 0; i < 4; i++) await a.engine.refresh(W, { force: true });
    expect(a.engine.get(W).displayName).toBe('Ana Ruiz');
    server.write = true;
    await a.engine.refresh(W, { force: true });
    await settle();
    expect(a.engine.get(W).displayName).toBe('Ana Ruiz');
    expect(server.row.displayName).toBe('Ana Ruiz');
  });

  it('another device with an old copy changes something else: only that changes', async () => {
    const old = await device();
    await old.engine.mountNode(W);
    server.row = { ...server.row, displayName: 'Ana Ruiz', last_synced_at: Date.now() }; // changed on the phone
    await old.engine.mutate(W, 'bio', 'Hola');
    await settle();
    expect(server.row.displayName).toBe('Ana Ruiz');
    expect(server.row.bio).toBe('Hola');
    await old.engine.refresh(W, { force: true });
    expect(old.engine.get(W).displayName).toBe('Ana Ruiz');
  });

  it('a new device that cannot read the settings does not write empty ones over them', async () => {
    server.read = false;
    const fresh = await device();
    await fresh.engine.mountNode(W);
    await settle();
    expect(server.row.displayName).toBe('Ana');
    server.read = true;
    await fresh.engine.refresh(W, { force: true });
    expect(fresh.engine.get(W).displayName).toBe('Ana');
  });

  it('a name changed with no signal survives closing the app, even if another device saved something later', async () => {
    const a = await device();
    await a.engine.mountNode(W);
    server.write = false;
    await a.engine.mutate(W, 'displayName', 'Ana Ruiz');
    await settle();
    server.row = { ...server.row, bio: 'Desde el PC', last_synced_at: Date.now() + 60_000 };
    server.write = true;
    // The same storage, a new page.
    vi.resetModules();
    a.enter();
    const { pxeEngine } = await import('@/lib/wallet/SettingsEnginePXE');
    await pxeEngine.mountNode(W);
    await settle();
    expect(pxeEngine.get(W).displayName).toBe('Ana Ruiz');
    expect(pxeEngine.get(W).bio).toBe('Desde el PC');
    expect(server.row).toMatchObject({ displayName: 'Ana Ruiz', bio: 'Desde el PC' });
  });
});
