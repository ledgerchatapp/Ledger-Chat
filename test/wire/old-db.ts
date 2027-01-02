/** The database of test/fixtures/wire/old-xmtp.db.gz, after the SDK of before has been at it again. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function changed(bytes: Uint8Array, change: (db: DatabaseSync) => void): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), 'old-db-')), path = join(dir, 'a.db');
  writeFileSync(path, bytes);
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = OFF');
  change(db);
  db.close();
  const b = new Uint8Array(readFileSync(path));
  rmSync(dir, { recursive: true, force: true });
  return b;
}
/** Another message in a private chat, like its first one but for the text, a second later each time. */
export function arrives(db: DatabaseSync, chat: string, text: string, n = 1): void {
  const q = db.prepare("SELECT * FROM group_messages WHERE lower(hex(group_id)) = ? AND kind = 1 AND instr(decrypted_message_bytes, CAST('hola Bea' AS BLOB)) > 0");
  q.setReadBigInts(true); // nanoseconds
  const like = q.get(chat) as Record<string, any>;
  const body = Buffer.from(like.decrypted_message_bytes), at = body.indexOf('hola Bea');
  if (text.length > 127) throw new Error('its length is one byte');
  const said = Buffer.concat([body.subarray(0, at - 1), Buffer.from([text.length]), Buffer.from(text), body.subarray(at + 8)]);
  const row = { ...like, id: Buffer.from(text.slice(0, 32).padEnd(32, '.')), sent_at_ns: like.sent_at_ns + BigInt(n) * 1_000_000_000n, decrypted_message_bytes: said };
  db.prepare(`INSERT INTO group_messages (${Object.keys(row).join()}) VALUES (${Object.keys(row).map(() => '?').join()})`).run(...(Object.values(row) as any[]));
}
export const withMore = (bytes: Uint8Array, chat: string, texts: string[]): Uint8Array => changed(bytes, (db) => texts.forEach((t, i) => arrives(db, chat, t, i + 1)));
