/**
 * Web Share Target (9 Dec 2026): what another app shares stays on the device and is never sent by
 * itself. lib/chat/share-target.ts, public/sw.js, app/manifest.ts, public/manifest.json,
 * app/share-target/route.ts, components/chat/SharedTextBanner.tsx.
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  SHARE_CACHE, SHARE_KEY, SHARE_MAX_CHARS, SHARE_TTL_MS,
  capChars, clearPendingShare, composeShared, isFreshShare, MAX_SHARED_FILES, mergeIntoDraft, peekPendingShare, readSharedFiles,
} from '@/lib/chat/share-target';

const read = (p: string) => readFileSync(p, 'utf8');

/** A Cache Storage with one cache, enough for the helpers. */
function fakeCaches(initial?: unknown) {
  const store = new Map<string, string>();
  if (initial !== undefined) store.set(SHARE_KEY, typeof initial === 'string' ? initial : JSON.stringify(initial));
  const opened: string[] = [];
  const cache = {
    match: async (k: string) => (store.has(k) ? { json: async () => JSON.parse(store.get(k)!) } : undefined),
    delete: async (k: string) => store.delete(k),
  };
  return { store, opened, impl: { open: async (name: string) => { opened.push(name); return cache as unknown as Cache; } } };
}

describe('composeShared', () => {
  it('text first, then the link unless the text holds it; title only without text', () => {
    expect(composeShared({ text: 'Look at this', url: 'https://example.org/a' })).toBe('Look at this\nhttps://example.org/a');
    expect(composeShared({ text: 'Look https://example.org/a', url: 'https://example.org/a' })).toBe('Look https://example.org/a');
    expect(composeShared({ title: 'Page', url: 'https://example.org/a' })).toBe('Page\nhttps://example.org/a');
    expect(composeShared({ title: 'Page', text: 'Words' })).toBe('Words');
    expect(composeShared({ url: 'https://example.org/a' })).toBe('https://example.org/a');
  });
  it('empty, missing or not text gives null', () => {
    expect(composeShared(null)).toBeNull();
    expect(composeShared({})).toBeNull();
    expect(composeShared({ text: '   ', title: '\n' })).toBeNull();
    expect(composeShared({ text: 42, url: {} })).toBeNull();
  });
  it('normalises line ends, folds runs of blank lines, and caps the length', () => {
    expect(composeShared({ text: 'a\r\n\r\n\r\n\r\nb' })).toBe('a\n\nb');
    const long = 'x'.repeat(SHARE_MAX_CHARS + 50);
    expect(Array.from(composeShared({ text: long })!).length).toBe(SHARE_MAX_CHARS);
  });
  it('never splits a character made of two UTF-16 units', () => {
    expect(capChars('ab😀c', 3)).toBe('ab😀');
    expect(capChars('😀😀😀', 2)).toBe('😀😀');
  });
});

describe('isFreshShare', () => {
  const now = 1_800_000_000_000;
  it('accepts a share from the last 30 minutes and refuses the rest', () => {
    expect(isFreshShare({ at: now }, now)).toBe(true);
    expect(isFreshShare({ at: now - SHARE_TTL_MS }, now)).toBe(true);
    expect(isFreshShare({ at: now - SHARE_TTL_MS - 1 }, now)).toBe(false);
    expect(isFreshShare({ at: now + 10 * 60_000 }, now)).toBe(false);
    expect(isFreshShare({ at: String(now) }, now)).toBe(false);
    expect(isFreshShare({}, now)).toBe(false);
    expect(isFreshShare(null, now)).toBe(false);
  });
});

describe('mergeIntoDraft', () => {
  it('the share alone, or after what is already typed on a new line', () => {
    expect(mergeIntoDraft('', 'shared')).toBe('shared');
    expect(mergeIntoDraft('   \n', 'shared')).toBe('shared');
    expect(mergeIntoDraft('hello  \n', 'shared')).toBe('hello\nshared');
  });
});

describe('peekPendingShare and clearPendingShare', () => {
  const now = 1_800_000_000_000;
  it('reads the kept share without removing it, from the cache the worker writes', async () => {
    const c = fakeCaches({ text: 'hi', url: 'https://example.org', at: now });
    expect(await peekPendingShare(c.impl, now)).toEqual({ text: 'hi\nhttps://example.org', files: [], left: 0 });
    expect(c.store.has(SHARE_KEY)).toBe(true);
    expect(c.opened.every((n) => n === SHARE_CACHE)).toBe(true);
    await clearPendingShare(c.impl);
    expect(c.store.has(SHARE_KEY)).toBe(false);
    expect(await peekPendingShare(c.impl, now)).toBeNull();
  });
  it('drops a stale, unreadable or empty share', async () => {
    for (const bad of [{ text: 'old', at: now - SHARE_TTL_MS - 1 }, { text: '', at: now }, 'not json']) {
      const c = fakeCaches(bad);
      expect(await peekPendingShare(c.impl, now)).toBeNull();
      expect(c.store.has(SHARE_KEY)).toBe(false);
    }
  });
  it('nothing kept, or no Cache Storage at all: null, no error', async () => {
    expect(await peekPendingShare(fakeCaches().impl, now)).toBeNull();
    const broken = { open: async () => { throw new Error('SecurityError'); } } as unknown as Pick<CacheStorage, 'open'>;
    expect(await peekPendingShare(broken, now)).toBeNull();
    await clearPendingShare(broken);
  });
});

describe('the worker, the manifests and the server route agree', () => {
  const sw = read('public/sw.js');
  it('the worker uses the same cache and key, answers the POST itself, and keeps the share across updates', () => {
    expect(sw).toContain(`const SHARE_CACHE = '${SHARE_CACHE}';`);
    expect(sw).toContain(`const SHARE_KEY = '${SHARE_KEY}';`);
    expect(sw).toContain("const SHARE_PATH = '/share-target';");
    expect(sw).toMatch(/target\.pathname === SHARE_PATH\) event\.respondWith\(receiveShare\(req\)\)/);
    // V02/V03 (18 Dec 2026): activation keeps only the current build's pages and the kept caches, the share among them.
    expect(sw).toMatch(/k !== SHELL_CACHE && k !== STATIC_CACHE && k !== SHARE_CACHE/);
    expect(sw).toMatch(/new URL\('\/chat\?shared=1', self\.location\.origin\);[\s\S]*Response\.redirect\(chat\.href, 303\)/);
    // Texts are capped. Files are kept as they came, so many at most.
    expect(sw).toMatch(/typeof v === 'string' \? v\.slice\(0, 8000\)/);
    expect(sw).toContain(`const MAX_SHARED_FILES = ${MAX_SHARED_FILES};`);
  });
  it('the worker sends nothing anywhere while receiving a share', () => {
    const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
    expect(body).not.toMatch(/fetch\(/);
  });
  it('both manifests declare the same POST share target', () => {
    const json = JSON.parse(read('public/manifest.json'));
    expect(json.share_target).toEqual({ action: '/share-target', method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'files', accept: ['image/*', 'video/*', 'audio/*', 'text/*', 'application/*'] }] } });
    const ts = read('app/manifest.ts');
    expect(ts).toContain("files: [{ name: 'files', accept: ['image/*', 'video/*', 'audio/*', 'text/*', 'application/*'] }]");
    expect(JSON.parse(read('android/twa-manifest.json')).shareTarget.params).toEqual(json.share_target.params);
    expect(ts).toMatch(/action: '\/share-target'/);
    expect(ts).toMatch(/method: 'POST'/);
    expect(ts).toMatch(/enctype: 'multipart\/form-data'/);
  });
  it('without a worker, the server redirects and never reads what was shared', () => {
    const route = read('app/share-target/route.ts');
    expect(route).not.toMatch(/formData|\.text\(\)|\.json\(\)|req\.body|console\./);
    expect(route).toMatch(/new URL\('\/chat', req\.url\)[\s\S]*NextResponse\.redirect\(chat, 303\)/);
  });
  it('the chat never sends a share by itself: it only goes into the message box', () => {
    const banner = read('components/chat/SharedTextBanner.tsx');
    expect(banner).not.toMatch(/sendMessage|\.send\(|fetch\(/);
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/<SharedTextBanner place="composer" onInsert=\{\(text\) => setInputText\(\(cur\) => mergeIntoDraft\(cur, text\)\)\} onFiles=\{isOffline \? undefined : sendSharedFiles\} \/>/);
    expect(chat).toMatch(/<SharedTextBanner place="list" \/>/);
  });
});

describe('the Android app shares into its own edition (lib/edition/play.ts)', () => {
  const sw = read('public/sw.js');
  const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
  const receive = runInNewContext(`${body}; receiveShare`, {
    URL, Response, self: { location: { origin: 'https://ledgerchat.org' } }, SHARE_CACHE: 'c', SHARE_KEY: 'k', MAX_SHARED_FILES,
    caches: { open: async () => ({ put: async () => undefined }) },
  }) as (r: { url: string; formData: () => Promise<FormData> }) => Promise<Response>;
  const shared = async (query: string) => (await receive({ url: `https://ledgerchat.org/share-target${query}`, formData: async () => new FormData() })).headers.get('location');

  it('the worker tells the chat which edition the share came from, and nothing else', async () => {
    expect(await shared('')).toBe('https://ledgerchat.org/chat?shared=1');
    expect(await shared('?source=twa')).toBe('https://ledgerchat.org/chat?shared=1&source=twa');
    expect(await shared('?source=%2F%2Fevil.example&next=/wallet')).toBe('https://ledgerchat.org/chat?shared=1');
  });
  it('so does the server when no worker answers', async () => {
    const { GET, POST } = await import('@/app/share-target/route');
    const to = (r: Response) => r.headers.get('location');
    expect(to(POST(new Request('https://ledgerchat.org/share-target?source=twa', { method: 'POST' })))).toBe('https://ledgerchat.org/chat?source=twa');
    expect(to(GET(new Request('https://ledgerchat.org/share-target?source=x')))).toBe('https://ledgerchat.org/chat');
  });
});

describe('photos and files (30 Dec 2026)', () => {
  const sw = read('public/sw.js');
  const body = sw.slice(sw.indexOf('async function receiveShare'), sw.indexOf("self.addEventListener('fetch'"));
  /** The Cache Storage of one phone, for the worker and for the page. `room`: how many files fit. */
  function phone(room = 99) {
    const kept = new Map<string, Response>();
    const cache = {
      put: async (k: string, r: Response) => { if (/\/\d+$/.test(k) && Number(k.split('/').pop()) >= room) throw new DOMException('full', 'QuotaExceededError'); kept.set(k, r); },
      match: async (k: string) => kept.get(k)?.clone(), delete: async (k: string) => kept.delete(k), keys: async () => [...kept.keys()],
    };
    const impl = { open: async () => cache as unknown as Cache };
    const receive = runInNewContext(`${body}; receiveShare`, { URL, Response, self: { location: { origin: 'https://ledgerchat.org' } }, SHARE_CACHE, SHARE_KEY, MAX_SHARED_FILES, caches: impl }) as (r: unknown) => Promise<Response>;
    const share = (files: File[], text = '') => { const f = new FormData(); if (text) f.set('text', text); for (const x of files) f.append('files', x); return receive({ url: 'https://ledgerchat.org/share-target?source=twa-near', formData: async () => f }); };
    return { kept, impl, share };
  }
  const photo = (n: number, bytes = 'photo') => new File([`${bytes}${n}`], `IMG_${n}.jpg`, { type: 'image/jpeg' });

  it('wait on the phone, in their order, and come out as they went in', async () => {
    const p = phone();
    expect((await p.share([photo(1), photo(2)], 'the beach')).headers.get('location')).toBe('https://ledgerchat.org/chat?shared=1&source=twa-near');
    const s = (await peekPendingShare(p.impl))!;
    expect(s).toEqual({ text: 'the beach', files: [{ name: 'IMG_1.jpg', type: 'image/jpeg', size: 6 }, { name: 'IMG_2.jpg', type: 'image/jpeg', size: 6 }], left: 0 });
    const files = await readSharedFiles(s.files, p.impl);
    expect(files.map((f) => [f.name, f.type])).toEqual([['IMG_1.jpg', 'image/jpeg'], ['IMG_2.jpg', 'image/jpeg']]);
    expect(await Promise.all(files.map((f) => f.text()))).toEqual(['photo1', 'photo2']);
    await clearPendingShare(p.impl);
    expect(p.kept.size).toBe(0);
  });
  it('one share at a time: a new one leaves nothing of the one before', async () => {
    const p = phone();
    await p.share([photo(1), photo(2), photo(3)]); await p.share([photo(9)]);
    expect((await peekPendingShare(p.impl))!.files.map((f) => f.name)).toEqual(['IMG_9.jpg']);
    expect(p.kept.size).toBe(2);
  });
  it('more than ten, or no room: those that fit, and it says that there were more', async () => {
    const many = phone(); await many.share(Array.from({ length: 13 }, (_, i) => photo(i)));
    expect((await peekPendingShare(many.impl))).toMatchObject({ files: { length: 10 }, left: 3 });
    const full = phone(1); await full.share([photo(1), photo(2)]);
    expect((await peekPendingShare(full.impl))).toMatchObject({ files: { length: 1 }, left: 1 });
  });
  it('an old one goes with its files; an empty file is nothing', async () => {
    const p = phone(); await p.share([photo(1)]);
    expect(await peekPendingShare(p.impl, Date.now() + SHARE_TTL_MS + 60_000)).toBeNull();
    expect(p.kept.size).toBe(0);
    const e = phone(); await e.share([new File([], 'x.jpg', { type: 'image/jpeg' })]);
    expect(await peekPendingShare(e.impl)).toBeNull();
  });
  it('go the way of a file picked in the chat, and one photo opens the editor first', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    const f = chat.slice(chat.indexOf('const sendSharedFiles = async'), chat.indexOf('const sendPickedFile = async'));
    expect(f).toContain('for (const file of files) await sendPickedFile(file, peer);');
    expect(f).toContain('setPhotoEdit({ file: files[0], peer })');
  });
});
