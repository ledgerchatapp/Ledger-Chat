/**
 * lib/selfhost/invite-code.js: an invitation to a server of one's own, as a text (CommonJS, so that `./ledgerchat invite` and the app
 * share it: scripts/selfhost/invite.mjs, lib/selfhost/access.ts).
 *
 * It says until when it is good and for how many people, and it is signed with a key that only the server has (HMAC-SHA256). Nothing is
 * written down when one is made. Who used it is, when somebody comes in with it.
 */
'use strict';
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');

const VERSION = 'hl-server-invite-v1';
const MOST_DAYS = 30, MOST_PEOPLE = 100;
const mac = (body, key) => createHmac('sha256', key).update(`${VERSION}\n${body}`).digest();

/** A key that somebody could guess signs nothing. */
const usable = (key) => typeof key === 'string' && key.length >= 32;

/** @param {{ key: string | undefined, days?: number, people?: number, now?: number }} o @returns {string} */
function makeInvite({ key, days = 7, people = 1, now = Date.now() }) {
  if (!usable(key)) throw new Error('SELF_HOST_INVITE_KEY is missing or shorter than 32 characters');
  if (!Number.isInteger(days) || days < 1 || days > MOST_DAYS) throw new Error(`days: from 1 to ${MOST_DAYS}`);
  if (!Number.isInteger(people) || people < 1 || people > MOST_PEOPLE) throw new Error(`people: from 1 to ${MOST_PEOPLE}`);
  const body = Buffer.from(JSON.stringify({ i: randomBytes(12).toString('hex'), e: Math.floor(now / 1000) + days * 86_400, n: people })).toString('base64url');
  return `${body}.${mac(body, key).toString('base64url')}`;
}

/**
 * What it says, or why it is not good.
 * @param {unknown} code @param {string | undefined} key @param {number} [now]
 * @returns {{ ok: true, id: string, ends: number, people: number } | { ok: false, why: 'bad' | 'expired' }}
 */
function openInvite(code, key, now = Date.now()) {
  const bad = /** @type {const} */ ({ ok: false, why: 'bad' });
  if (!usable(key) || typeof code !== 'string' || code.length > 400) return bad;
  const [body, signature, more] = code.split('.');
  if (!body || !signature || more !== undefined) return bad;
  const expected = mac(body, key), given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return bad;
  // Signed by us, so it is as we wrote it.
  const { i, e, n } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  return e * 1000 <= now ? { ok: false, why: 'expired' } : { ok: true, id: i, ends: e, people: n };
}

module.exports = { makeInvite, openInvite, MOST_DAYS, MOST_PEOPLE };
