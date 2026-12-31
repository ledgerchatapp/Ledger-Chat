/**
 * lib/storage/r2.ts — minimal client of a store that speaks S3 (AWS Signature V4). In production, Cloudflare R2.
 *
 * It is any store, and not a company (31 Dec 2026): with R2_STORE_ENDPOINT it is whichever answers there. The names keep
 * their R2_ so that nothing has to change in production, and the new ones are names that nobody had put there before,
 * not even to be passed over. How to move from one to another with people
 * inside: docs/runbooks/mudar-almacen.md, lib/storage/move.ts.
 *
 * Server only. Holds ciphertext for chat attachments (lib/chat/remote-attachment.ts);
 * it is never given plaintext. The bucket should be PRIVATE: objects are served
 * through /api/chat/attachments/[id], not from a public bucket URL.
 *
 * Written against the SigV4 spec instead of pulling in @aws-sdk/client-s3,
 * which is only a transitive dependency of this repo. signV4() is checked
 * against AWS's published "GET Object" example in
 * test/unit/chat/remote-attachment.test.ts.
 *
 * Env: R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_ACCOUNT_ID (Cloudflare) or R2_STORE_ENDPOINT, with
 * R2_STORE_REGION if that store asks for one. While files are moved, the store that they come from has the same six with
 * R2_OLD_ in front.
 * Recommended: an R2 lifecycle rule that deletes objects under
 * "chat-attachments/" after 30 days (Ledger Chat keeps decrypted copies on
 * the devices that received them; the server copy is only for delivery).
 */
import { createHash, createHmac } from 'crypto';

export interface R2Config {
  /** Of Cloudflare. Not needed with an endpoint, which wins. */
  accountId?: string;
  /** `https://s3.example.org`: only the origin. Plain http is for a store on this same machine. */
  endpoint?: string;
  /** 'auto' for R2. Others want theirs, such as 'eu-central-1'. */
  region?: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** The origin of a store, or null when it is not one that files may be sent to. Some panels give it with the bucket behind. */
function originOf(endpoint: string, bucket: string): string | null {
  let u: URL;
  try { u = new URL(endpoint); } catch { return null; }
  if (u.username || u.password || u.search || u.hash || ![`/`, `/${bucket}`, `/${bucket}/`].includes(u.pathname)) return null;
  const here = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
  return u.protocol === 'https:' || (u.protocol === 'http:' && here) ? u.origin : null;
}

/** Written whole, so that whoever looks for one finds it. */
const NAMES = {
  now: { account: 'R2_ACCOUNT_ID', endpoint: 'R2_STORE_ENDPOINT', region: 'R2_STORE_REGION', bucket: 'R2_BUCKET_NAME', id: 'R2_ACCESS_KEY_ID', secret: 'R2_SECRET_ACCESS_KEY' },
  old: { account: 'R2_OLD_ACCOUNT_ID', endpoint: 'R2_OLD_STORE_ENDPOINT', region: 'R2_OLD_STORE_REGION', bucket: 'R2_OLD_BUCKET_NAME', id: 'R2_OLD_ACCESS_KEY_ID', secret: 'R2_OLD_SECRET_ACCESS_KEY' },
} as const;

function configFrom(env: Record<string, string | undefined>, which: keyof typeof NAMES): R2Config | null {
  const n = NAMES[which], get = (name: string) => env[name]?.trim() || undefined;
  const accountId = get(n.account), endpoint = get(n.endpoint), region = get(n.region);
  const bucket = get(n.bucket), accessKeyId = get(n.id), secretAccessKey = get(n.secret);
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  // An endpoint that is wrong is no store at all: falling back to Cloudflare would send the files where nobody asked.
  if (endpoint) { const at = originOf(endpoint, bucket); return at ? { endpoint: at, region, bucket, accessKeyId, secretAccessKey } : null; }
  return accountId ? { accountId, region, bucket, accessKeyId, secretAccessKey } : null;
}

export function r2ConfigFromEnv(env: Record<string, string | undefined> = process.env): R2Config | null {
  return configFrom(env, 'now');
}

/** What is wrong with the address of the store, in words, or null. The app goes on without one, on its own disk, and has to say it. */
export function storeProblem(env: Record<string, string | undefined> = process.env): string | null {
  for (const n of [NAMES.now, NAMES.old]) {
    const endpoint = env[n.endpoint]?.trim();
    if (endpoint && !originOf(endpoint, env[n.bucket]?.trim() ?? '')) return `${n.endpoint} is not the address of a store`;
  }
  return null;
}

/** One store and not another: what names it, without its keys. */
export const storeName = (c: R2Config) => `${c.endpoint ?? `https://${c.accountId}.r2.cloudflarestorage.com`}/${c.bucket}`;

/**
 * The store that the files are being moved from. Null when nothing is being moved, which is nearly always. They go to another store, or, with
 * FILES_HERE=1, to the disk of this server (`./ledgerchat files-home`).
 */
export function oldStoreFromEnv(env: Record<string, string | undefined> = process.env): R2Config | null {
  return r2ConfigFromEnv(env) || env.FILES_HERE === '1' ? configFrom(env, 'old') : null;
}

const sha256Hex = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data).digest();

function rfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/** RFC 3986 encoding of each path segment, as S3 expects (slashes kept). */
function encodePath(path: string): string {
  return path.split('/').map(rfc3986).join('/');
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string, region: string, service: string): Buffer {
  const kDate = hmac('AWS4' + secretAccessKey, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, 'aws4_request');
}

export interface SignInput {
  method: string;
  host: string;
  /** Absolute path, not yet encoded. */
  path: string;
  region: string;
  service: string;
  /** Extra headers to sign (lower-case names). host, x-amz-date and x-amz-content-sha256 are added. */
  headers?: Record<string, string>;
  /** What goes after the `?`, not yet encoded. */
  query?: Record<string, string>;
  payloadHash: string;
  /** YYYYMMDD'T'HHMMSS'Z' */
  amzDate: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** In the order and the encoding that the signature wants. */
function canonicalQueryOf(query: Record<string, string>): string {
  return Object.keys(query).sort().map((k) => `${rfc3986(k)}=${rfc3986(query[k])}`).join('&');
}

/** Returns every header to send, including Authorization. */
export function signV4(input: SignInput): Record<string, string> {
  const dateStamp = input.amzDate.slice(0, 8);
  const all: Record<string, string> = {
    ...Object.fromEntries(Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).trim()])),
    host: input.host,
    'x-amz-content-sha256': input.payloadHash,
    'x-amz-date': input.amzDate,
  };
  const names = Object.keys(all).sort();
  const canonicalHeaders = names.map(n => `${n}:${all[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    input.method.toUpperCase(),
    encodePath(input.path),
    canonicalQueryOf(input.query ?? {}),
    canonicalHeaders,
    signedHeaders,
    input.payloadHash,
  ].join('\n');
  const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', input.amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const kSigning = deriveSigningKey(input.secretAccessKey, dateStamp, input.region, input.service);
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  const { host: _host, ...rest } = all; // fetch sets Host itself
  return {
    ...rest,
    authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export interface PresignInput {
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
  host: string;
  /** 'https:' unless the store is on this same machine. */
  protocol?: string;
  path: string;
  region: string;
  service: string;
  expiresSec: number;
  headers?: Record<string, string>;
  amzDate?: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** Generates a standard AWS Signature V4 pre-signed HTTPS URL (query-string auth). */
export function presignV4(input: PresignInput): string {
  const amzDate = input.amzDate || amzNow();
  const dateStamp = amzDate.slice(0, 8);
  const expires = Math.max(1, Math.min(604800, Math.floor(input.expiresSec)));
  const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`;

  const hdrs: Record<string, string> = {
    ...Object.fromEntries(Object.entries(input.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).trim()])),
    host: input.host,
  };
  const headerNames = Object.keys(hdrs).sort();
  const canonicalHeaders = headerNames.map(n => `${n}:${hdrs[n]}\n`).join('');
  const signedHeaders = headerNames.join(';');

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${input.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': signedHeaders,
  };
  const canonicalQuery = canonicalQueryOf(queryParams);

  const canonicalRequest = [
    input.method.toUpperCase(),
    encodePath(input.path),
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const kSigning = deriveSigningKey(input.secretAccessKey, dateStamp, input.region, input.service);
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return `${input.protocol ?? 'https:'}//${input.host}${encodePath(input.path)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function amzNow(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function target(cfg: R2Config, key: string) {
  const at = cfg.endpoint ? originOf(cfg.endpoint, cfg.bucket) : `https://${cfg.accountId}.r2.cloudflarestorage.com`;
  if (!at) throw new Error('R2: this is not the address of a store');
  const origin = new URL(at);
  const path = key ? `/${cfg.bucket}/${key}` : `/${cfg.bucket}`;
  return { host: origin.host, protocol: origin.protocol, path, url: `${origin.origin}${encodePath(path)}`, region: cfg.region ?? 'auto', service: 's3' };
}
const keysOf = (cfg: R2Config) => ({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey });

export function r2PresignPut(cfg: R2Config, key: string, opts: { expiresSec?: number; contentType?: string } = {}): string {
  const headers = opts.contentType ? { 'content-type': opts.contentType } : undefined;
  return presignV4({ method: 'PUT', ...target(cfg, key), expiresSec: opts.expiresSec ?? 900, headers, ...keysOf(cfg) });
}

export function r2PresignGet(cfg: R2Config, key: string, opts: { expiresSec?: number } = {}): string {
  return presignV4({ method: 'GET', ...target(cfg, key), expiresSec: opts.expiresSec ?? 300, ...keysOf(cfg) });
}

/** One signed request. */
async function ask(cfg: R2Config, method: string, key: string, o: { body?: Uint8Array; headers?: Record<string, string>; query?: Record<string, string>; ms?: number } = {}): Promise<Response> {
  const { url, protocol: _protocol, ...to } = target(cfg, key);
  const headers = signV4({ method, ...to, headers: o.headers, query: o.query, payloadHash: sha256Hex(o.body ?? ''), amzDate: amzNow(), ...keysOf(cfg) });
  const query = o.query ? `?${canonicalQueryOf(o.query)}` : '';
  return fetch(url + query, { method, headers, ...(o.body ? { body: o.body as BodyInit } : {}), ...(o.ms ? { signal: AbortSignal.timeout(o.ms) } : {}) });
}

export async function r2Head(cfg: R2Config, key: string): Promise<boolean> {
  return (await ask(cfg, 'HEAD', key)).ok;
}

/** Whether it is there, for whoever acts on the answer: a store that does not answer is not one without the file. */
export async function r2Has(cfg: R2Config, key: string, ms = 10_000): Promise<boolean> {
  const res = await ask(cfg, 'HEAD', key, { ms });
  if (res.ok) return true;
  if (res.status === 404) return false;
  throw new Error(`R2 HEAD failed with ${res.status}`);
}

export async function r2Put(cfg: R2Config, key: string, body: Uint8Array, contentType = 'application/octet-stream'): Promise<void> {
  const res = await ask(cfg, 'PUT', key, { body, headers: { 'content-type': contentType } });
  if (!res.ok) throw new Error(`R2 PUT failed with ${res.status}`);
}

/** With what the browser is told that it is. Null when the object does not exist. */
export async function r2GetTyped(cfg: R2Config, key: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const res = await ask(cfg, 'GET', key);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 GET failed with ${res.status}`);
  return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get('content-type') || 'application/octet-stream' };
}

/** Returns null when the object does not exist. */
export async function r2Get(cfg: R2Config, key: string): Promise<Uint8Array | null> {
  return (await r2GetTyped(cfg, key))?.bytes ?? null;
}

/** Deleting what is not there is not an error: S3 answers 204 to both. */
export async function r2Delete(cfg: R2Config, key: string): Promise<void> {
  const res = await ask(cfg, 'DELETE', key, { ms: 10_000 });
  if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE failed with ${res.status}`);
}

const plain = (s: string) => s.replace(/&(lt|gt|quot|apos|amp|#(\d+));/g, (_, n: string, d?: string) => (d ? String.fromCodePoint(Number(d)) : ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[n]));

/** One page of names, a thousand at most (ListObjectsV2). */
export async function r2List(cfg: R2Config, prefix: string, after?: string): Promise<{ items: { key: string; size: number }[]; next?: string }> {
  const res = await ask(cfg, 'GET', '', { query: { 'list-type': '2', prefix, ...(after ? { 'continuation-token': after } : {}) }, ms: 60_000 });
  if (!res.ok) throw new Error(`R2 LIST failed with ${res.status}`);
  const xml = await res.text(), one = (from: string, tag: string) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(from)?.[1];
  // A page of a proxy, an error with a 200 or an empty answer have no files in them, and are not an empty store.
  if (!/<ListBucketResult[\s>]/.test(xml) || !/^(?:true|false)$/.test(one(xml, 'IsTruncated') ?? '')) throw new Error('R2 LIST answered something that is not a list');
  const items = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => ({ key: plain(one(m[1], 'Key') ?? ''), size: Number(one(m[1], 'Size') ?? NaN) }));
  const said = one(xml, 'KeyCount');
  if (items.some((x) => !x.key || !Number.isSafeInteger(x.size)) || (said !== undefined && Number(said) !== items.length)) throw new Error('R2 LIST answered something that is not a list');
  const next = one(xml, 'NextContinuationToken');
  if (one(xml, 'IsTruncated') === 'true' && !next) throw new Error('R2 LIST said that there is more, and not how to ask for it');
  return { items, ...(next ? { next: plain(next) } : {}) };
}
