/**
 * lib/storage/chat-attachment-store.ts
 *
 * Unified storage provider for encrypted chat attachments and chunked large files (up to 32 GB).
 *
 * Primary: a store that speaks S3, Cloudflare R2 in production (R2_* env vars, lib/storage/r2.ts). While the files are moved
 * to another one, what is not there yet is read from where it was (R2_OLD_*, docs/runbooks/mudar-almacen.md).
 * Fallback: Local filesystem storage across writable candidate directories:
 *   1. process.env.CHAT_ATTACHMENTS_DIR
 *   2. <cwd>/.data/chat-attachments
 *   3. <tmpdir>/hl-chat-attachments (guaranteed writable even when container /app is read-only/root-owned)
 *
 * Reads check all candidate directories so a file written under any fallback is always retrievable.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { oldStoreFromEnv, r2ConfigFromEnv, r2Delete, r2Has, r2Put, r2Get, r2PresignPut, r2PresignGet } from './r2';
import { redisClient } from '@/lib/redis/client';

const ID_RE = /^[0-9a-f]{32}$/;
const DEFAULT_QUOTA_BYTES_PER_HOUR = 64 * 1024 * 1024 * 1024; // 64 GiB/hour per wallet (2x 32 GiB transfers)
const AVATAR_MIMES = new Map<string, string>([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
]);

export type StorageScope = 'attachment' | 'status' | 'avatar';

export function objectKeyForScope(scope: StorageScope, id: string): string {
  if (scope === 'status') return `status-media/${id}`;
  if (scope === 'avatar') return `avatars/${id}`;
  return `chat-attachments/${id}`;
}

export function isR2Enabled(): boolean {
  return r2ConfigFromEnv() !== null;
}

export function presignObjectPut(scope: StorageScope, id: string, opts: { expiresSec?: number; contentType?: string } = {}): string | null {
  if (!ID_RE.test(id)) throw new Error('Invalid object ID format');
  const r2 = r2ConfigFromEnv();
  if (!r2) return null;
  return r2PresignPut(r2, objectKeyForScope(scope, id), {
    expiresSec: opts.expiresSec ?? 900,
    contentType: opts.contentType ?? 'application/octet-stream',
  });
}

export function presignObjectGet(scope: StorageScope, id: string, expiresSec = 300): string | null {
  if (!ID_RE.test(id)) return null;
  const r2 = r2ConfigFromEnv();
  if (!r2) return null;
  return r2PresignGet(r2, objectKeyForScope(scope, id), { expiresSec });
}

/**
 * Where a browser downloads it from. While files are moved from one store to another, each is read from the one that has it:
 * the new one first. It costs one question more for each download, only while that lasts.
 */
export async function readUrl(scope: StorageScope, id: string, expiresSec = 300): Promise<string | null> {
  const url = presignObjectGet(scope, id, expiresSec);
  const now = r2ConfigFromEnv(), old = oldStoreFromEnv();
  if (!url || !now || !old) return url;
  const key = objectKeyForScope(scope, id);
  // If the new one does not answer, its address all the same: the person sees what they would without a move.
  if (await r2Has(now, key, 5_000).catch(() => true)) return url;
  return (await r2Has(old, key, 5_000).catch(() => false)) ? r2PresignGet(old, key, { expiresSec }) : url;
}

/**
 * Enforces an hourly encrypted-storage upload byte quota per caller in Redis.
 * Fails open if Redis is unavailable/mocked so single-node setups never break.
 */
export async function checkAttachmentQuota(caller: string, addBytes: number): Promise<{ allowed: boolean; usedBytes: number; limitBytes: number }> {
  const parsed = Number(process.env.CHAT_UPLOAD_QUOTA_BYTES_PER_HOUR || '');
  const limitBytes = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_QUOTA_BYTES_PER_HOUR;
  if (!Number.isFinite(addBytes) || addBytes <= 0) return { allowed: true, usedBytes: 0, limitBytes };

  if (!redisClient || (redisClient as any).__isMock) {
    return { allowed: addBytes <= limitBytes, usedBytes: 0, limitBytes };
  }

  const key = `quota:att:bytes:${caller.toLowerCase()}`;
  const lua = `
    local next = redis.call('INCRBY', KEYS[1], ARGV[1])
    if next == tonumber(ARGV[1]) then
      redis.call('EXPIRE', KEYS[1], 3600)
    end
    if next > tonumber(ARGV[2]) then
      redis.call('DECRBY', KEYS[1], ARGV[1])
      return -1
    end
    return next
  `;
  try {
    const res = Number(await Promise.race([
      redisClient.eval(lua, 1, key, Math.ceil(addBytes), limitBytes),
      new Promise<number>((resolve) => setTimeout(() => resolve(0), 1000)),
    ]));
    if (res < 0) return { allowed: false, usedBytes: limitBytes, limitBytes };
    return { allowed: true, usedBytes: res, limitBytes };
  } catch {
    return { allowed: true, usedBytes: 0, limitBytes };
  }
}

function candidateStoreDirs(): string[] {
  const dirs: string[] = [];
  if (process.env.CHAT_ATTACHMENTS_DIR) dirs.push(process.env.CHAT_ATTACHMENTS_DIR);
  dirs.push(path.join(process.cwd(), '.data', 'chat-attachments'));
  dirs.push(path.join(os.tmpdir(), 'hl-chat-attachments'));
  return [...new Set(dirs)];
}

function getWritableStoreDir(): string {
  for (const dir of candidateStoreDirs()) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next candidate directory (handles EACCES / EROFS in container environments)
    }
  }
  throw new Error('No writable directory available for attachment storage');
}

/** Whole or not at all: half of one, or an empty one, would be given to whoever asks, and would hide a good one that is in the next folder. */
async function writeWhole(file: string, bytes: Buffer): Promise<void> {
  const half = `${file}.${process.pid}.new`;
  try { await fs.promises.writeFile(half, bytes); await fs.promises.rename(half, file); } catch (e) { await fs.promises.rm(half, { force: true }).catch(() => {}); throw e; }
}

/**
 * Reclaims disk space on ENOSPC by removing the oldest pieces. Only where the disk is what is used while the store fails: when the disk is
 * the store, those are the only copy of what people sent, and a new file that does not go in is better than an old one that is gone.
 */
async function reclaimOldFiles(dir: string): Promise<void> {
  try {
    const names = await fs.promises.readdir(dir);
    const stats = await Promise.all(
      names.map(async (name) => {
        const p = path.join(dir, name);
        const st = await fs.promises.stat(p).catch(() => null);
        return st ? { p, mtimeMs: st.mtimeMs } : null;
      }),
    );
    const oldest = stats
      .filter((x): x is { p: string; mtimeMs: number } => x !== null)
      .sort((a, b) => a.mtimeMs - b.mtimeMs);
    const cutoff = Math.max(1, Math.ceil(oldest.length * 0.25));
    for (let i = 0; i < cutoff; i++) {
      await fs.promises.unlink(oldest[i].p).catch(() => {});
    }
  } catch { /* best-effort cleanup */ }
}

async function putScopedObject(scope: StorageScope, subDir: string, id: string, body: Uint8Array, contentType = 'application/octet-stream'): Promise<void> {
  if (!ID_RE.test(id)) {
    throw new Error('Invalid attachment ID format');
  }

  const r2 = r2ConfigFromEnv();
  if (r2) {
    try {
      await r2Put(r2, objectKeyForScope(scope, id), body, contentType);
      return;
    } catch (err) {
      console.warn(`[chat-attachment-store] R2 put (${scope}) failed, falling back to local storage:`, err instanceof Error ? err.message : err);
    }
  }

  const buf = Buffer.from(body);
  let lastErr: unknown;
  for (const baseDir of candidateStoreDirs()) {
    const dir = subDir ? path.join(baseDir, subDir) : baseDir;
    try {
      if (!fs.existsSync(dir)) await fs.promises.mkdir(dir, { recursive: true });
      const filePath = path.join(dir, `${id}.bin`);
      await writeWhole(filePath, buf);
      return;
    } catch (err: any) {
      lastErr = err;
      if (err?.code === 'ENOSPC' && r2) {
        await reclaimOldFiles(dir);
        try {
          await writeWhole(path.join(dir, `${id}.bin`), buf);
          return;
        } catch (retryErr) {
          lastErr = retryErr;
        }
      }
      // Continue trying next writable candidate directory (e.g. /tmp fallback on EACCES)
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to store attachment');
}

async function getScopedObject(scope: StorageScope, subDir: string, id: string): Promise<Uint8Array | null> {
  if (!ID_RE.test(id)) {
    return null;
  }

  const r2 = r2ConfigFromEnv();
  if (r2) {
    try {
      const key = objectKeyForScope(scope, id), old = oldStoreFromEnv();
      const data = await r2Get(r2, key) ?? (old ? await r2Get(old, key) : null);
      if (data) return data;
    } catch (err) {
      console.warn(`[chat-attachment-store] R2 get (${scope}) failed, checking local storage:`, err instanceof Error ? err.message : err);
    }
  }

  for (const baseDir of candidateStoreDirs()) {
    const dir = subDir ? path.join(baseDir, subDir) : baseDir;
    const filePath = path.join(dir, `${id}.bin`);
    try {
      if (fs.existsSync(filePath)) {
        const buffer = await fs.promises.readFile(filePath);
        return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      }
    } catch (err) {
      console.error(`[chat-attachment-store] local read failed (${scope}) for id`, id, err);
    }
  }

  // The files are coming to this disk, and this one has not yet.
  const from = r2 ? null : oldStoreFromEnv();
  if (from) return r2Get(from, objectKeyForScope(scope, id)).catch((err) => { console.warn(`[chat-attachment-store] the old store (${scope}) failed:`, err instanceof Error ? err.message : err); return null; });

  void getWritableStoreDir;
  return null;
}

export async function putChatAttachment(id: string, body: Uint8Array): Promise<void> {
  return putScopedObject('attachment', '', id, body);
}

export async function getChatAttachment(id: string): Promise<Uint8Array | null> {
  return getScopedObject('attachment', '', id);
}

export async function putStatusMediaObject(id: string, body: Uint8Array): Promise<void> {
  return putScopedObject('status', 'status-media', id, body);
}

/** The encrypted photo or video of a status that has ended or was taken down (lib/ops/clean.ts). */
export async function deleteStatusMediaObject(id: string): Promise<void> {
  if (!ID_RE.test(id)) throw new Error('Invalid object ID format');
  const r2 = r2ConfigFromEnv(), old = oldStoreFromEnv();
  // The old one first: whoever moves files looks there last, and does not leave in the new one what is gone from the old. If one of
  // them does not answer, it goes from the other all the same, and whoever asked hears that it is not finished.
  let failed: unknown;
  for (const store of [old, r2]) if (store) await r2Delete(store, objectKeyForScope('status', id)).catch((e) => { failed ??= e; });
  // A file that went to the disk while R2 was failing.
  await Promise.all(candidateStoreDirs().map((dir) => fs.promises.rm(path.join(dir, 'status-media', `${id}.bin`), { force: true })));
  if (failed) throw failed;
}

export async function getStatusMediaObject(id: string): Promise<Uint8Array | null> {
  return getScopedObject('status', 'status-media', id);
}

export function parseAvatarDataUrl(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!m) return null;
  const mime = AVATAR_MIMES.get(m[1].toLowerCase());
  if (!mime) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.byteLength === 0 || buf.byteLength > 500_000) return null;
  return { bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), mime };
}

export async function putAvatarObject(id: string, body: Uint8Array, mime: string): Promise<void> {
  return putScopedObject('avatar', 'avatars', id, body, mime);
}

export async function getAvatarObject(id: string): Promise<Uint8Array | null> {
  return getScopedObject('avatar', 'avatars', id);
}
