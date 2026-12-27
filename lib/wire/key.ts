/**
 * lib/wire/key.ts: the key of the message database of this browser. Runs in the engine's worker.
 *
 * The database is encrypted whole with 32 random bytes. Those bytes are kept wrapped with a key that the browser made and does
 * not let out, not even to this code (WebCrypto, not extractable). What it is for: a copy of the files of the browser, or of
 * the disk, does not open the messages by itself. What it is not for: whoever can run code in this page, or has the unlocked
 * device in their hands, can ask the browser to open them, as the app does. docs/security/THREAT_MODEL.md says it.
 */
const DB = 'wire-keys';
const STORE = 'keys';

interface Kept { wrap: CryptoKey; iv: Uint8Array; sealed: ArrayBuffer }

function open(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = factory.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function run<T>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode, { durability: 'strict' });
    const r = f(tx.objectStore(STORE));
    // Kept means kept: the database is made right after with this key.
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? r.error);
  });
}

/** The key of an account's database, and whether it was made now: then a database from before cannot be opened by anybody. */
export async function databaseKey(account: string, factory: IDBFactory = indexedDB): Promise<{ key: Uint8Array; made: boolean }> {
  const db = await open(factory);
  try {
    // Bound to the account: the wrapped key of one is not good for another.
    const about = new TextEncoder().encode(`wire/database-key/v1/${account}`);
    const kept = await run<Kept | undefined>(db, 'readonly', (s) => s.get(account));
    if (kept) {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: kept.iv, additionalData: about }, kept.wrap, kept.sealed);
      if (plain.byteLength === 32) return { key: new Uint8Array(plain), made: false };
    }
    const key = crypto.getRandomValues(new Uint8Array(32));
    const wrap = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: about }, wrap, key);
    await run(db, 'readwrite', (s) => s.put({ wrap, iv, sealed } satisfies Kept, account));
    return { key, made: true };
  } finally {
    db.close();
  }
}
/** Without its key the database is noise: this is how it is destroyed. */
export async function forgetKey(account: string, factory: IDBFactory = indexedDB): Promise<void> {
  const db = await open(factory);
  try { await run(db, 'readwrite', (s) => s.delete(account)); } finally { db.close(); }
}
