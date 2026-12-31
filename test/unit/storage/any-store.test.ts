// @vitest-environment node
/**
 * The encrypted files can live in any store that speaks S3, and move from one to another with people inside (lib/storage/r2.ts,
 * lib/storage/move.ts). The stores here are small and misbehave on purpose. A real one, that checks each signature with code that is
 * not ours, is in test/storage/real.test.ts.
 */
import fs from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytesOn, moveStore, moveUntilStill, onDisk, type Flight } from '@/lib/storage/move';
import { oldStoreFromEnv, r2ConfigFromEnv, r2List, r2PresignGet, storeName, storeProblem, type R2Config } from '@/lib/storage/r2';

const KEYS = { R2_BUCKET_NAME: 'files', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'secret' };
const id = (n: number) => n.toString(16).padStart(32, '0');

/** A store in memory. `hook` may answer in its place, to misbehave. */
class Store {
  files = new Map<string, { bytes: Buffer; type: string }>(); asked: string[] = []; page = 1000;
  hook: ((method: string, key: string) => number | Buffer | undefined) | undefined;
  server!: Server; cfg!: R2Config;
  async start() {
    this.server = createServer((req, res) => {
      const u = new URL(req.url!, 'http://x'), key = decodeURIComponent(u.pathname).replace(/^\/files\/?/, ''), parts: Buffer[] = [];
      req.on('data', (b) => parts.push(b)).on('end', () => {
        this.asked.push(`${req.method} ${key}`);
        const h = this.hook?.(req.method!, key);
        if (typeof h === 'number') { res.writeHead(h).end(); return; }
        const f = this.files.get(key);
        if (!key) {
          const all = [...this.files.keys()].filter((k) => k.startsWith(u.searchParams.get('prefix') ?? '')).sort(), from = Number(u.searchParams.get('continuation-token') ?? 0), more = from + this.page < all.length;
          res.end(`<ListBucketResult><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + this.page}</NextContinuationToken>` : ''}${all.slice(from, from + this.page).map((k) => `<Contents><Key>${k}</Key><Size>${this.files.get(k)!.bytes.length}</Size></Contents>`).join('')}</ListBucketResult>`);
        } else if (req.method === 'PUT') { this.files.set(key, { bytes: Buffer.concat(parts), type: String(req.headers['content-type']) }); res.end(); }
        else if (req.method === 'DELETE') { this.files.delete(key); res.writeHead(204).end(); }
        else if (!f) res.writeHead(404).end();
        else { res.setHeader('content-type', f.type); res.end(req.method === 'HEAD' ? undefined : h ?? f.bytes); }
      });
    });
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.cfg = { endpoint: `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`, bucket: 'files', accessKeyId: 'id', secretAccessKey: 'secret' };
  }
  put(key: string, text: string, type = 'application/octet-stream') { this.files.set(key, { bytes: Buffer.from(text), type }); }
}
const old = new Store(), now = new Store();
beforeAll(async () => { await old.start(); await now.start(); });
afterAll(() => { old.server.close(); now.server.close(); });
beforeEach(() => { for (const s of [old, now]) { s.files.clear(); s.asked = []; s.hook = undefined; s.page = 1000; } });
const move = (o = {}) => moveStore(old.cfg, now.cfg, { wait: async () => {}, ...o });
const same = () => { expect([...now.files.keys()].sort()).toEqual([...old.files.keys()].sort()); for (const [k, f] of old.files) expect(now.files.get(k), k).toEqual(f); };

describe('which store it is', () => {
  it('Cloudflare with an account, any other with its address, and none when something is missing', () => {
    expect(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct' })).toMatchObject({ accountId: 'acct', bucket: 'files' });
    expect(new URL(r2PresignGet(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct' })!, 'avatars/a')).host).toBe('acct.r2.cloudflarestorage.com');
    const other = r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct', R2_STORE_ENDPOINT: 'https://s3.example.org:9000', R2_STORE_REGION: 'eu-central-1' })!;
    const u = new URL(r2PresignGet(other, 'avatars/a'));
    expect([u.origin, u.pathname]).toEqual(['https://s3.example.org:9000', '/files/avatars/a']);
    expect(u.searchParams.get('X-Amz-Credential')).toContain('/eu-central-1/s3/');
    expect(r2ConfigFromEnv(KEYS)).toBeNull();
    for (const k of Object.keys(KEYS)) expect(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct', [k]: ' ' }), k).toBeNull();
  });
  it('an address that is wrong is no store: the files do not go to Cloudflare instead, nor in the clear', () => {
    for (const R2_STORE_ENDPOINT of ['s3.example.org', 'http://s3.example.org', 'https://user:pass@s3.example.org', 'https://s3.example.org/another-bucket', 'https://s3.example.org/?x=1', 'ftp://s3.example.org', 'http://localhost.example.org']) {
      expect(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct', R2_STORE_ENDPOINT }), R2_STORE_ENDPOINT).toBeNull();
    }
    expect(r2ConfigFromEnv({ ...KEYS, R2_STORE_ENDPOINT: 'http://127.0.0.1:9000' })).not.toBeNull();
  });
  it('some panels give the address with the bucket behind: it is the same store', () => {
    for (const R2_STORE_ENDPOINT of ['https://s3.example.org', 'https://s3.example.org/', 'https://s3.example.org/files', ' https://s3.example.org/files/ ']) expect(storeName(r2ConfigFromEnv({ ...KEYS, R2_STORE_ENDPOINT })!)).toBe('https://s3.example.org/files');
    expect(storeName(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'a' })!)).not.toBe(storeName(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'b' })!));
  });
  it('a wrong address is seen in /api/health, and an ordinary name that somebody may have put there before changes nothing', async () => {
    expect(storeProblem({ ...KEYS, R2_ACCOUNT_ID: 'acct' })).toBeNull();
    expect(storeProblem({ ...KEYS, R2_STORE_ENDPOINT: 's3.example.org' })).toContain('R2_STORE_ENDPOINT');
    expect(storeProblem({ ...KEYS, R2_ACCOUNT_ID: 'acct', R2_OLD_STORE_ENDPOINT: 'x' })).toContain('R2_OLD_STORE_ENDPOINT');
    expect(r2ConfigFromEnv({ ...KEYS, R2_ACCOUNT_ID: 'acct', R2_ENDPOINT: 'nonsense', R2_REGION: 'weur' })).toEqual({ accountId: 'acct', bucket: 'files', accessKeyId: 'id', secretAccessKey: 'secret' });
  });
  it('there is an old store only while there is a new one', () => {
    const OLD = { R2_OLD_ACCOUNT_ID: 'before', R2_OLD_BUCKET_NAME: 'b', R2_OLD_ACCESS_KEY_ID: 'i', R2_OLD_SECRET_ACCESS_KEY: 's' };
    expect(oldStoreFromEnv(OLD)).toBeNull();
    expect(oldStoreFromEnv({ ...KEYS, R2_STORE_ENDPOINT: 'https://s3.example.org', ...OLD })).toMatchObject({ accountId: 'before' });
  });
});

describe('moving the files', () => {
  it('all of them, page by page, with what the browser is told that they are; and again it sends nothing', async () => {
    old.page = 7; now.page = 7;
    for (let i = 0; i < 40; i++) old.put(`chat-attachments/${id(i)}`, `file ${i}`);
    old.put(`avatars/${id(1)}`, 'face', 'image/webp'); old.put(`status-media/${id(2)}`, 'story'); old.put('something-else/x', 'not ours');
    old.put('avatars/config.json', 'nor this'); old.put(`avatars/${id(9)}/../../x`, 'nor this');
    expect(await move()).toMatchObject({ seen: 42, copied: 42, same: 0, gone: 0, other: 2, bad: [] });
    for (const k of [...old.files.keys()]) if (!/^[a-z-]+\/[0-9a-f]{32}$/.test(k)) old.files.delete(k);
    same();
    expect(now.files.get(`avatars/${id(1)}`)!.type).toBe('image/webp');
    now.asked = [];
    expect(await move()).toMatchObject({ copied: 0, same: 42 });
    expect(now.asked.filter((a) => a.startsWith('PUT'))).toEqual([]);
    expect(old.asked.filter((a) => /^(PUT|DELETE)/.test(a))).toEqual([]);
  });
  it('is stopped halfway and goes on', async () => {
    for (let i = 0; i < 30; i++) old.put(`chat-attachments/${id(i)}`, `file ${i}`);
    let sent = 0; now.hook = (m) => (m === 'PUT' && ++sent > 11 ? 503 : undefined);
    const first = await move();
    expect(first.copied).toBe(11); expect(first.bad).toHaveLength(19);
    now.hook = undefined;
    expect(await move()).toMatchObject({ copied: 19, same: 11, bad: [] });
    same();
  });
  it('a store that is slow to answer is asked again, and nothing is lost by it', async () => {
    for (let i = 0; i < 12; i++) old.put(`chat-attachments/${id(i)}`, `file ${i}`);
    let n = 0; now.hook = () => (++n % 3 === 0 ? 500 : undefined); let k = 0; old.hook = () => (++k % 5 === 0 ? 500 : undefined);
    expect((await move({ tries: 8 })).bad).toEqual([]);
    now.hook = old.hook = undefined; same();
  });
  it('a file that the new store spoils does not stay there, and is said', async () => {
    old.put(`chat-attachments/${id(1)}`, 'good'); old.put(`chat-attachments/${id(2)}`, 'fine');
    now.hook = (m, key) => (m === 'GET' && key.endsWith(id(1)) && now.files.has(key) ? Buffer.from('bad!') : undefined);
    const m = await move();
    expect(m.bad).toEqual([{ key: `chat-attachments/${id(1)}`, why: 'the new store gave back other bytes' }]);
    expect([...now.files.keys()]).toEqual([`chat-attachments/${id(2)}`]);
    expect(old.files.size).toBe(2);
  });
  it('one with the same name and other bytes in the new store is put right', async () => {
    old.put(`avatars/${id(1)}`, 'right'); now.put(`avatars/${id(1)}`, 'wrong');
    expect(await move()).toMatchObject({ copied: 1 }); same();
  });
  it('what somebody deletes while it is on its way does not come back', async () => {
    const key = `status-media/${id(5)}`; old.put(key, 'gone');
    now.hook = (m) => { if (m === 'PUT') old.files.delete(key); return undefined; };
    expect(await move()).toMatchObject({ copied: 0, gone: 1, bad: [] });
    expect(now.files.size).toBe(0);
  });
  it('nor when a store does not answer just then, whichever of the two', async () => {
    const key = `status-media/${id(5)}`;
    for (const fail of ['old', 'new'] as const) {
      old.files.clear(); now.files.clear(); old.put(key, 'gone'); let once = 0;
      now.hook = (m) => { if (m === 'PUT') old.files.delete(key); return fail === 'new' && m === 'DELETE' && once++ < 1 ? 503 : undefined; };
      old.hook = (m) => (fail === 'old' && m === 'HEAD' && once++ < 1 ? 503 : undefined);
      expect(await move(), fail).toMatchObject({ copied: 0, bytes: 0, gone: 1, bad: [] });
      expect(once, fail).toBeGreaterThan(0); expect(now.files.size, fail).toBe(0);
    }
  });
  it('nor when the program is killed in the middle: what it was writing is looked at first the next time', async () => {
    const names = new Set<string>(), flight: Flight = { left: () => [...names], add: (k) => names.add(k), done: (k) => names.delete(k) };
    const lost = `status-media/${id(6)}`, kept = `avatars/${id(1)}`;
    old.put(lost, 'gone'); old.put(kept, 'face');
    // Killed after writing: nothing that it asks from then on is answered.
    let dead = false; now.hook = (m) => { if (dead) return 500; if (m === 'PUT') dead = true; return undefined; };
    expect((await move({ at: 1, flight })).bad.length).toBeGreaterThan(0); expect(names.size).toBeGreaterThan(0);
    now.hook = undefined; now.put(lost, 'gone'); names.add(lost); old.files.delete(lost);
    expect(await move({ flight })).toMatchObject({ bad: [] });
    same(); expect([...now.files.keys()]).toEqual([kept]); expect(names.size).toBe(0);
  });
  it('an answer that is not a list stops it, instead of passing for an empty store', async () => {
    old.hook = (_, key) => (key ? undefined : 403);
    await expect(move()).rejects.toThrow('LIST failed with 403');
    old.hook = undefined; let say = ''; old.server.removeAllListeners('request'); old.server.on('request', (_q, r) => r.end(say));
    for (say of ['', '<Page><IsTruncated>false</IsTruncated></Page>', '<html><body>Welcome</body></html>', '<Error><Code>SlowDown</Code></Error>', '<ListBucketResult></ListBucketResult>', '<x:ListBucketResult xmlns:x="y"><x:IsTruncated>false</x:IsTruncated></x:ListBucketResult>',
      '<ListBucketResult><KeyCount>3</KeyCount><IsTruncated>false</IsTruncated></ListBucketResult>', '<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Size>1</Size></Contents></ListBucketResult>']) await expect(move({ tries: 1 }), say).rejects.toThrow('not a list');
    say = '<ListBucketResult><IsTruncated>true</IsTruncated></ListBucketResult>'; await expect(r2List(old.cfg, 'avatars/')).rejects.toThrow('there is more');
    say = '<ListBucketResult><KeyCount>0</KeyCount><IsTruncated>false</IsTruncated></ListBucketResult>'; expect(await r2List(old.cfg, 'avatars/')).toEqual({ items: [] });
    old.server.close(); await old.start();
  });
});

describe('the app while files are being moved', () => {
  const env = (move: boolean) => {
    for (const [k, v] of Object.entries({ ...KEYS, R2_STORE_ENDPOINT: now.cfg.endpoint! })) vi.stubEnv(k, v);
    vi.stubEnv('R2_ACCOUNT_ID', '');
    for (const [k, v] of Object.entries({ R2_OLD_STORE_ENDPOINT: old.cfg.endpoint!, R2_OLD_BUCKET_NAME: 'files', R2_OLD_ACCESS_KEY_ID: 'id', R2_OLD_SECRET_ACCESS_KEY: 'secret' })) vi.stubEnv(k, move ? v : '');
    return import('@/lib/storage/chat-attachment-store');
  };
  afterEach(() => vi.unstubAllEnvs());
  const where = async (url: string | null) => (new URL(url!).origin === now.cfg.endpoint ? 'new' : 'old');
  it('each file is downloaded from the store that has it, the new one first', async () => {
    const s = await env(true);
    old.put(`chat-attachments/${id(1)}`, 'one'); old.put(`chat-attachments/${id(2)}`, 'two'); now.put(`chat-attachments/${id(2)}`, 'two');
    expect([await where(await s.readUrl('attachment', id(1))), await where(await s.readUrl('attachment', id(2))), await where(await s.readUrl('attachment', id(3)))]).toEqual(['old', 'new', 'new']);
    expect(Buffer.from((await s.getChatAttachment(id(1)))!).toString()).toBe('one');
    expect(await (await fetch((await s.readUrl('attachment', id(1)))!)).text()).toBe('one');
  });
  it('what is sent goes only to the new one, and what is deleted goes from both', async () => {
    const s = await env(true);
    await s.putStatusMediaObject(id(7), Buffer.from('story'));
    expect([now.files.size, old.files.size]).toEqual([1, 0]);
    old.put(`status-media/${id(7)}`, 'story'); await s.deleteStatusMediaObject(id(7));
    expect([now.files.size, old.files.size]).toEqual([0, 0]);
  });
  it('what is deleted goes from the one that answers, and whoever asked hears that the other did not', async () => {
    const s = await env(true);
    for (const silent of [old, now]) {
      old.hook = now.hook = undefined; for (const x of [old, now]) x.put(`status-media/${id(8)}`, 'story');
      silent.hook = (m) => (m === 'DELETE' ? 403 : undefined);
      await expect(s.deleteStatusMediaObject(id(8))).rejects.toThrow('DELETE failed with 403');
      expect((silent === old ? now : old).files.size).toBe(0);
    }
  });
  it('a store that does not answer changes nothing: the person sees what they would without a move', async () => {
    const s = await env(true); now.hook = () => 503; old.put(`avatars/${id(1)}`, 'face');
    expect(await where(await s.readUrl('avatar', id(1)))).toBe('new');
    now.hook = undefined; old.hook = () => 503;
    expect(await where(await s.readUrl('avatar', id(1)))).toBe('new');
  });
  it('when nothing is being moved, a download asks the stores nothing', async () => {
    const s = await env(false);
    expect(await where(await s.readUrl('attachment', id(1)))).toBe('new');
    expect([now.asked, old.asked]).toEqual([[], []]);
  });
});

describe('the files come to the disk of a server of ours', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'files-home-'));
  afterAll(() => { vi.unstubAllEnvs(); fs.rmSync(dir, { recursive: true, force: true }); });
  const home = async () => {
    vi.unstubAllEnvs(); vi.resetModules();
    for (const [k, v] of Object.entries({ CHAT_ATTACHMENTS_DIR: dir, FILES_HERE: '1', R2_OLD_STORE_ENDPOINT: old.cfg.endpoint!, R2_OLD_BUCKET_NAME: 'files', R2_OLD_ACCESS_KEY_ID: 'id', R2_OLD_SECRET_ACCESS_KEY: 'secret', R2_BUCKET_NAME: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '' })) vi.stubEnv(k, v);
    return import('@/lib/storage/chat-attachment-store');
  };
  const text = (b: Uint8Array | null) => b && Buffer.from(b).toString();

  it('while they come, the app reads each one from where it is; what is sent stays here', async () => {
    const s = await home(); old.put(`chat-attachments/${id(1)}`, 'one'); old.put(`avatars/${id(2)}`, 'face');
    expect(s.isR2Enabled()).toBe(false);
    expect([text(await s.getChatAttachment(id(1))), text(await s.getAvatarObject(id(2))), await s.getChatAttachment(id(9))]).toEqual(['one', 'face', null]);
    await s.putChatAttachment(id(3), Buffer.from('new')); old.asked = [];
    expect(text(await s.getChatAttachment(id(3)))).toBe('new'); expect(old.asked).toEqual([]);
    old.hook = () => 503; expect(await s.getChatAttachment(id(1))).toBeNull();
  });
  it('all of them come, are looked at one by one, and then the store is not asked for anything', async () => {
    const s = await home();
    for (let i = 10; i < 40; i++) old.put(`${['chat-attachments', 'avatars', 'status-media'][i % 3]}/${id(i)}`, `file ${i}`);
    const go = () => moveStore(old.cfg, onDisk(dir), { wait: async () => {} });
    expect(await go()).toMatchObject({ seen: 30, copied: 30, bad: [] }); expect(await go()).toMatchObject({ seen: 30, copied: 0, same: 30, bad: [] });
    old.hook = () => 503; old.asked = [];
    for (let i = 10; i < 40; i++) expect(text(await [s.getChatAttachment, s.getAvatarObject, s.getStatusMediaObject][i % 3](id(i)))).toBe(`file ${i}`);
    expect(old.asked).toEqual([]); expect(fs.readdirSync(dir).filter((f) => f.endsWith('.new'))).toEqual([]);
  });
  it('one that was sent with an address of before arrives late to the old store, and comes too: only then is that one left', async () => {
    const to = fs.mkdtempSync(path.join(os.tmpdir(), 'late-')); let t = 0, pass = 0; old.files.clear(); old.put(`chat-attachments/${id(70)}`, 'first');
    const once = async () => { pass++; if (pass === 3) old.put(`chat-attachments/${id(71)}`, 'late'); return moveStore(old.cfg, onDisk(to), { wait: async () => {} }); };
    const r = await moveUntilStill(once, { settleMs: 960_000, now: () => t, wait: async (ms) => { t += ms; } });
    expect(r.still).toBe(true); expect(t).toBeGreaterThanOrEqual(960_000); expect(fs.readdirSync(to).sort()).toEqual([`${id(70)}.bin`, `${id(71)}.bin`]); expect(await bytesOn(to)).toBe(9);
    // One that cannot come is not «all».
    old.hook = (m, k) => (m === 'GET' && k.endsWith(id(72)) ? 500 : undefined); old.put(`chat-attachments/${id(72)}`, 'x'); expect((await moveUntilStill(once, { settleMs: 0, now: () => t, wait: async () => {}, passes: 3 })).still).toBe(false); fs.rmSync(to, { recursive: true });
  });
  it('a disk with no room left keeps no halves, neither of what comes nor of what is sent', async () => {
    const to = fs.mkdtempSync(path.join(os.tmpdir(), 'full-')), s = await home(), real = fs.promises.rename; const no = vi.spyOn(fs.promises, 'rename').mockImplementation(async () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); });
    try { await expect(s.putChatAttachment(id(60), Buffer.from('x'))).rejects.toThrow('no space'); } finally { no.mockRestore(); } expect(fs.promises.rename).toBe(real); expect(fs.readdirSync(dir).filter((f) => f.includes(id(60)))).toEqual([]);
    fs.mkdirSync(path.join(to, `${id(61)}.bin`)); await expect(onDisk(to).put(`chat-attachments/${id(61)}`, Buffer.from('x'), 't')).rejects.toThrow(); expect(fs.readdirSync(to)).toEqual([`${id(61)}.bin`]); fs.rmSync(to, { recursive: true });
  });
  it('when the disk is full nothing of before is deleted to make room: here it is the only copy', async () => {
    const s = await home(); await s.putChatAttachment(id(50), Buffer.from('of before')); const before = fs.readdirSync(dir).length;
    const real = fs.promises.writeFile, full = vi.spyOn(fs.promises, 'writeFile').mockImplementation(async () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); });
    try { await expect(s.putChatAttachment(id(51), Buffer.from('x'))).rejects.toThrow('no space'); } finally { full.mockRestore(); }
    expect(fs.promises.writeFile).toBe(real); expect(fs.readdirSync(dir).length).toBe(before); expect(text(await s.getChatAttachment(id(50)))).toBe('of before');
  });
});
