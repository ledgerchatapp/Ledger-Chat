/**
 * Who has an account on this server, and closing one. `./ledgerchat members` runs it inside the app.
 *
 *   node scripts/selfhost/members.mjs list
 *   node scripts/selfhost/members.mjs remove <0x… or @name>     its sessions end, and it cannot sign in again
 *   node scripts/selfhost/members.mjs readmit <0x… or @name>
 *
 * It writes the suspension that the app already knows (PersonSuspension, lib/moderation/store.ts) and ends the sessions as
 * revokeWalletSessions does (lib/security/sessionRevocation.ts). It deletes nothing of what the person wrote.
 */
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import pg from 'pg';

const [what, who] = process.argv.slice(2);
const BY = 'server-owner';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function walletOf(said) {
  if (/^0x[0-9a-f]{40}$/i.test(said ?? '')) return said.toLowerCase();
  const name = String(said ?? '').replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_.-]{2,40}$/.test(name)) throw new Error('Say who: an address (0x…) or a @name');
  const { rows } = await db.query('SELECT "walletAddress" w FROM "ChatUsername" WHERE lower(username) = $1', [name]);
  if (rows.length !== 1) throw new Error(`There is nobody called @${name}. «members list» shows the addresses`);
  return rows[0].w.toLowerCase();
}
const live = `"liftedAt" IS NULL AND ("until" IS NULL OR "until" > now())`;

async function main() {
  await db.connect();
  if (what === 'list') {
    const { rows } = await db.query(`SELECT u."walletAddress" w, n.username n, u."createdAt" c, u."lastActive" a,
      EXISTS (SELECT 1 FROM "PersonSuspension" s WHERE s.wallet = lower(u."walletAddress") AND ${live}) out
      FROM "User" u LEFT JOIN "ChatUsername" n ON lower(n."walletAddress") = lower(u."walletAddress") ORDER BY u."createdAt"`);
    const day = (d) => new Date(d).toISOString().slice(0, 10);
    for (const r of rows) console.log([r.w, day(r.c), day(r.a), r.out ? 'closed' : 'open', r.n ? `@${r.n}` : ''].join('  ').trimEnd());
    console.log(`${rows.length} ${rows.length === 1 ? 'account' : 'accounts'}: address, opened, last seen, state, name`);
  } else if (what === 'remove') {
    const wallet = await walletOf(who);
    const { rows } = await db.query(`SELECT 1 FROM "PersonSuspension" WHERE wallet = $1 AND ${live}`, [wallet]);
    if (!rows.length) await db.query('INSERT INTO "PersonSuspension" (id, wallet, "docKeys", reason, "createdBy") VALUES ($1, $2, $3, $4, $5)', [randomUUID(), wallet, [], 'Closed by whoever runs this server', BY]);
    const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 3 });
    try { await redis.set(`jwt:ended:${wallet}`, String(Math.floor(Date.now() / 1000)), 'EX', 30 * 86_400); } finally { redis.disconnect(); }
    console.log(wallet);
  } else if (what === 'readmit') {
    const wallet = await walletOf(who);
    const r = await db.query(`UPDATE "PersonSuspension" SET "liftedAt" = now(), "liftedBy" = $2 WHERE wallet = $1 AND ${live}`, [wallet, BY]);
    if (!r.rowCount) throw new Error('That account is not closed');
    console.log(wallet);
  } else throw new Error('list, remove or readmit');
}
try { await main(); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; } finally { await db.end().catch(() => {}); }
