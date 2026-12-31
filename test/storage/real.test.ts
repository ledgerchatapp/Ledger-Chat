// @vitest-environment node
/**
 * The same against a real store, that checks each signature with code that is not ours (s3s-fs, a server of S3 in Rust). S3S=/path/to/s3s-fs
 * (.github/workflows/store.yml). Without it there is nothing to try against, and it says so.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { moveStore } from '@/lib/storage/move';
import { r2Delete, r2Get, r2GetTyped, r2Has, r2List, r2PresignGet, r2PresignPut, r2Put, type R2Config } from '@/lib/storage/r2';

const S3S = process.env.S3S, running: ChildProcess[] = [];
async function store(port: number, secretAccessKey: string): Promise<R2Config> {
  const dir = mkdtempSync(path.join(tmpdir(), 'store-')); mkdirSync(path.join(dir, 'files'));
  running.push(spawn(S3S!, ['--host', '127.0.0.1', '--port', String(port), '--access-key', 'AKIDEXAMPLE', '--secret-key', secretAccessKey, dir], { stdio: 'ignore' }));
  const cfg = { endpoint: `http://127.0.0.1:${port}`, region: 'us-east-1', bucket: 'files', accessKeyId: 'AKIDEXAMPLE', secretAccessKey };
  for (let i = 0; i < 100; i++) { if (await r2List(cfg, 'x').then(() => true, () => false)) return cfg; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('the store did not start');
}

describe.skipIf(!S3S)('a real store', () => {
  let old: R2Config, now: R2Config;
  beforeAll(async () => { old = await store(8014, 'one-secret'); now = await store(8015, 'another-secret'); }, 30_000);
  afterAll(() => running.forEach((p) => p.kill()));
  const body = randomBytes(300_000), key = `chat-attachments/${'0123456789abcdef'.repeat(2)}`;

  it('takes what we sign: to keep, to look, to read, to list and to delete', async () => {
    await r2Put(old, key, body, 'image/webp');
    expect(await r2Has(old, key)).toBe(true);
    expect(Buffer.compare(Buffer.from((await r2Get(old, key))!), body)).toBe(0);
    expect((await r2GetTyped(old, key))!.contentType).toBe('image/webp');
    expect(await r2List(old, 'chat-attachments/')).toEqual({ items: [{ key, size: 300_000 }] });
    await r2Delete(old, key); await r2Delete(old, key);
    expect([await r2Has(old, key), await r2Get(old, key)]).toEqual([false, null]);
  });
  it('takes the address that we give to a browser, for that file and nothing else', async () => {
    const put = r2PresignPut(old, key, { contentType: 'application/octet-stream' });
    expect((await fetch(put, { method: 'PUT', body, headers: { 'content-type': 'application/octet-stream' } })).status).toBe(200);
    const get = r2PresignGet(old, key);
    expect(Buffer.compare(Buffer.from(await (await fetch(get)).arrayBuffer()), body)).toBe(0);
    for (const bad of [get.replace(/Signature=./, (m) => `${m.slice(0, -1)}${m.endsWith('0') ? '1' : '0'}`), get.replace('0123', '1123'), r2PresignGet({ ...old, secretAccessKey: 'wrong' }, key)]) expect((await fetch(bad)).ok, bad).toBe(false);
    await expect(r2Put({ ...old, secretAccessKey: 'wrong' }, key, body)).rejects.toThrow(/PUT failed with 403/);
  });
  it('more files than fit in one page of a list go from one to the other, and arrive the same', async () => {
    const files = new Map(Array.from({ length: 1_300 }, (_, i) => [`chat-attachments/${i.toString(16).padStart(32, '0')}`, randomBytes(1 + (i * 977) % 6_000)] as const));
    for (const [k, b] of files) await r2Put(old, k, b);
    const m = await moveStore(old, now);
    expect(m).toMatchObject({ seen: 1_301, copied: 1_301, bad: [] });
    for (const [k, b] of files) expect(Buffer.compare(Buffer.from((await r2Get(now, k))!), b), k).toBe(0);
    expect(await moveStore(old, now)).toMatchObject({ copied: 0, same: 1_301 });
  }, 240_000);
});
