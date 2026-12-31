/**
 * From which country somebody comes in, without asking anybody: a table of our own, made from what the five registries of the internet publish
 * each day (whose is each block of addresses, and of which country). ledgerchat.org closes a part of itself in some countries
 * (lib/security/geoPolicy.ts), and until now it was Cloudflare who said where from. On a machine of ours nobody says it, and without a word the
 * door would be open to all. So here the app does not start without this table.
 *
 *   node selfhost/site/countries.cjs make <countries.bin>             brings the five lists and makes the table. The one that is there stays if
 *                                                                   anything of the new one is strange
 *   node selfhost/site/countries.cjs make <countries.bin> <list> …    from lists that are already here
 *   node selfhost/site/countries.cjs say <countries.bin> <address> …  what it says of an address
 *
 * And `NODE_OPTIONS=--require=…/countries.cjs COUNTRIES_FILE=…/countries.bin` writes it in each request that the app gets, over whatever came
 * written, in the header that Cloudflare would write. The address is the last one of X-Forwarded-For, the one that the door writes
 * (selfhost/door/site.Caddyfile, lib/security/clientAddress.ts).
 *
 * What it knows is where the company that has the address is registered. For who connects from home or from a phone it is almost always the country
 * where they are. It is not for a VPN, nor for a company that gives in one country the addresses of another and is not in FEEDS. An address that is
 * nobody's is XX, and passes, as with Cloudflare.
 */
'use strict';
const fs = require('node:fs'), http = require('node:http'), net = require('node:net');

const LISTS = {
  arin: 'https://ftp.arin.net/pub/stats/arin/', ripencc: 'https://ftp.ripe.net/pub/stats/ripencc/', apnic: 'https://ftp.apnic.net/stats/apnic/',
  lacnic: 'https://ftp.lacnic.net/pub/stats/lacnic/', afrinic: 'https://ftp.afrinic.net/stats/afrinic/',
};
/** Each registry keeps a copy of the lists of the others. On 1 January 2027 one of the five and the only copy that was asked for did not answer at once, and a move stopped there. */
const COPIES = [(who) => `https://ftp.ripe.net/pub/stats/${who}/`, (who) => `https://ftp.apnic.net/stats/${who === 'ripencc' ? 'ripe-ncc' : who}/`, (who) => `https://ftp.arin.net/pub/stats/${who}/`, (who) => `https://ftp.lacnic.net/pub/stats/${who}/`];
/**
 * And what three companies say of their own addresses, because they give in every country the ones that they have registered in one: without them,
 * somebody in Spain with an iPhone that hides its address, or with Starlink, would be in the United States. Each line: block,country,region,city. If one does
 * not come the table is made without it, and it is said.
 */
const FEEDS = { 'Apple (Private Relay)': 'https://mask-api.icloud.com/egress-ip-ranges.csv', 'Cloudflare (WARP)': 'https://api.cloudflare.com/local-ip-ranges.csv', Starlink: 'https://geoip.starlinkisp.net/feed.csv' };
const MAGIC = Buffer.from('LCC1'), HEAD = 4 + 8 + 2 + 4 + 4;

/** An address as a number: of four bytes, or the first eight of sixteen. Null when it is not one. */
function numberOf(ip) {
  let s = String(ip ?? '').trim().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(s); if (mapped) s = mapped[1];
  const kind = net.isIP(s);
  if (kind === 4) { const p = s.split('.'); return { v: 4, n: ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0 }; }
  if (kind !== 6) return null;
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (tail) s = `${tail[1]}0:0`;
  const [a, b] = s.split('::'), left = a ? a.split(':') : [], right = b ? b.split(':') : [];
  const all = b === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return { v: 6, n: all.slice(0, 4).reduce((t, g) => (t << 16n) | BigInt(parseInt(g, 16)), 0n) };
}

/** The blocks of one list: registry|country|ipv4|first address|how many|date|state, and with ipv6 the length of the prefix instead of how many. */
function* blocksOf(text) {
  for (const line of text.split('\n')) {
    // Of a company, about itself. Never of a large block: nobody says from there where half of the world is.
    const own = /^\s*([0-9a-fA-F.:]+)\/(\d{1,3})\s*,\s*([A-Z]{2})\b/.exec(line);
    if (own) {
      const at = numberOf(own[1]), bits = Number(own[2]);
      if (at?.v === 4 && bits >= 16 && bits <= 32) yield { v: 4, cc: own[3], from: at.n, to: at.n + 2 ** (32 - bits) };
      if (at?.v === 6 && bits >= 28 && bits <= 64) yield { v: 6, cc: own[3], from: at.n, to: at.n + (1n << BigInt(64 - bits)) };
      continue;
    }
    const [, cc, type, first, much, , state] = line.trim().split('|');
    if ((type !== 'ipv4' && type !== 'ipv6') || !/^[A-Z]{2}$/.test(cc ?? '') || cc === 'ZZ' || !/^(?:allocated|assigned)$/.test(state ?? '')) continue;
    const at = numberOf(first), n = Number(much);
    if (type === 'ipv4' && at?.v === 4 && Number.isInteger(n) && n > 0 && at.n + n <= 2 ** 32) yield { v: 4, cc, from: at.n, to: at.n + n };
    if (type === 'ipv6' && at?.v === 6 && Number.isInteger(n) && n >= 1 && n <= 64) yield { v: 6, cc, from: at.n, to: at.n + (1n << BigInt(64 - n)) };
  }
}
/** From blocks, where each country begins. Between two of them, nobody's. If two lists give the same address, the one that says it in the smaller block. */
function starts(blocks, zero) {
  const edges = blocks.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to > b.to ? -1 : a.to < b.to ? 1 : 0)), out = [], open = [];
  const put = (at, cc) => { const last = out[out.length - 1]; if (last && last[0] === at) { last[1] = cc; const before = out[out.length - 2]; if ((before ? before[1] : '') === cc) out.pop(); } else if ((last ? last[1] : '') !== cc) out.push([at, cc]); };
  const until = (at) => { while (open.length && open[open.length - 1].to <= at) { const gone = open.pop(); while (open.length && open[open.length - 1].to <= gone.to) open.pop(); put(gone.to, open.length ? open[open.length - 1].cc : ''); } };
  put(zero, '');
  for (const b of edges) { until(b.from); put(b.from, b.cc); open.push(b); }
  until(typeof zero === 'bigint' ? 1n << 65n : 2 ** 33);
  return out;
}
function make(texts, made = Date.now()) {
  const four = [], six = []; for (const t of texts) for (const b of blocksOf(t)) (b.v === 4 ? four : six).push(b);
  const a = starts(four, 0).filter(([at]) => at < 2 ** 32), b = starts(six, 0n).filter(([at]) => at < 1n << 64n), codes = ['', ...new Set([...a, ...b].map(([, cc]) => cc).filter(Boolean))].sort();
  if (codes.length > 255) throw new Error('more countries than there are');
  const at = new Map(codes.map((c, i) => [c, i])), head = Buffer.alloc(HEAD); MAGIC.copy(head); head.writeDoubleLE(made, 4); head.writeUInt16LE(codes.length, 12); head.writeUInt32LE(a.length, 14); head.writeUInt32LE(b.length, 18);
  const n4 = Buffer.alloc(a.length * 5), n6 = Buffer.alloc(b.length * 9);
  a.forEach(([n, cc], i) => { n4.writeUInt32LE(n, i * 4); n4[a.length * 4 + i] = at.get(cc); }); b.forEach(([n, cc], i) => { n6.writeBigUInt64LE(n, i * 8); n6[b.length * 8 + i] = at.get(cc); });
  return Buffer.concat([head, Buffer.from(codes.map((c) => c.padEnd(2, ' ')).join('')), n4, n6]);
}
function open(b) {
  if (b.length < HEAD || !b.subarray(0, 4).equals(MAGIC)) throw new Error('that is not a table of countries');
  const made = b.readDoubleLE(4), nc = b.readUInt16LE(12), n4 = b.readUInt32LE(14), n6 = b.readUInt32LE(18); let at = HEAD;
  if (b.length !== HEAD + nc * 2 + n4 * 5 + n6 * 9) throw new Error('the table of countries is not whole');
  const codes = Array.from({ length: nc }, (_, i) => b.toString('latin1', at + i * 2, at + i * 2 + 2).trim()); at += nc * 2;
  const four = new Uint32Array(n4), six = new BigUint64Array(n6);
  for (let i = 0; i < n4; i++) four[i] = b.readUInt32LE(at + i * 4); const c4 = b.subarray(at + n4 * 4, at + n4 * 5); at += n4 * 5;
  for (let i = 0; i < n6; i++) six[i] = b.readBigUInt64LE(at + i * 8); const c6 = b.subarray(at + n6 * 8, at + n6 * 9);
  const find = (list, of, n) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] <= n) lo = m + 1; else hi = m; } return lo ? codes[of[lo - 1]] : ''; };
  return { made, codes, n4, n6, of(ip) { const x = numberOf(ip); return !x ? '' : x.v === 4 ? find(four, c4, x.n) : find(six, c6, x.n); } };
}
/** Whether a table can be trusted: that it has the world in it, and has not lost a fifth of what the one before had. */
function strange(t, before) {
  if (t.codes.length < 200) return `only ${t.codes.length} countries`;
  if (t.n4 < 100_000 || t.n6 < 40_000) return `only ${t.n4} and ${t.n6} blocks`;
  for (const cc of ['US', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY', 'ES', 'RO', 'CN', 'BR', 'NG']) if (!t.codes.includes(cc)) return `nothing of ${cc}`;
  if (before && (t.n4 < before.n4 * 0.8 || t.n6 < before.n6 * 0.8)) return `it has ${t.n4} and ${t.n6} blocks, and the one of before ${before.n4} and ${before.n6}`;
  return '';
}

async function bring(who, get = (url) => fetch(url, { signal: AbortSignal.timeout(120_000) }), wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const why = [], from = [...new Set([LISTS[who], ...COPIES.map((c) => c(who))])];
  for (const pause of [0, 10_000, 30_000]) {
    if (pause) await wait(pause);
    for (const base of from) try {
      const r = await get(`${base}delegated-${who}-extended-latest`), text = r.ok ? await r.text() : '';
      if (new RegExp(`^2(?:\\.\\d)?\\|${who}\\|`, 'm').test(text)) return text;
      why.push(`${base}: ${r.ok ? 'it is not its list' : r.status}`);
    } catch (e) { why.push(`${base}: ${e.cause?.code ?? e.message}`); }
  }
  throw new Error(`nobody gives the list of ${who}. ${[...new Set(why)].join('; ')}`);
}
async function feed(who) {
  try {
    const r = await fetch(FEEDS[who], { signal: AbortSignal.timeout(60_000) }), text = r.ok ? await r.text() : ''; let n = 0;
    for (const _ of blocksOf(text)) n++;
    if (n < 100) throw new Error(r.ok ? `${n} blocks` : String(r.status));
    return text;
  } catch (e) { console.error(`countries: without ${who} (${e.cause?.code ?? e.message}). Some of its people will seem to be in another country`); return ''; }
}
async function main([what, file, ...rest]) {
  if (what === 'say' && file) { const t = open(fs.readFileSync(file)); for (const ip of rest) console.log(`${ip} ${t.of(ip) || '--'}`); return; }
  if (what !== 'make' || !file) throw new Error('see the top of selfhost/site/countries.cjs');
  const texts = rest.length ? rest.map((f) => fs.readFileSync(f, 'utf8')) : (await Promise.all([...Object.keys(LISTS).map((who) => bring(who)), ...Object.keys(FEEDS).map(feed)])).filter(Boolean);
  const b = make(texts), t = open(b), before = fs.existsSync(file) ? (() => { try { return open(fs.readFileSync(file)); } catch { return null; } })() : null, why = strange(t, before);
  if (why) throw new Error(`the new table is strange (${why})${before ? ', and the one of before stays' : ''}`);
  // Whole or not at all: the app reads it again when it changes.
  fs.writeFileSync(`${file}.new`, b, { mode: 0o644 }); fs.renameSync(`${file}.new`, file);
  console.log(`${t.codes.length - 1} countries, ${t.n4} blocks of IPv4 and ${t.n6} of IPv6`);
}

/** In the app: before anything reads a request. */
function inTheApp(file) {
  let table = open(fs.readFileSync(file)), at = fs.statSync(file).mtimeMs;
  setInterval(() => { try { const now = fs.statSync(file).mtimeMs; if (now !== at) { table = open(fs.readFileSync(file)); at = now; } } catch { /* the one that there is goes on */ } }, 60_000).unref();
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function emitWithCountry(type, req, ...rest) {
    if ((type === 'request' || type === 'upgrade') && req?.headers) {
      const said = String(req.headers['x-forwarded-for'] ?? '').split(','), ip = said[said.length - 1].trim() || req.socket?.remoteAddress;
      delete req.headers['x-vercel-ip-country']; req.headers['cf-ipcountry'] = table.of(ip) || 'XX';
    }
    return emit.call(this, type, req, ...rest);
  };
}

module.exports = { numberOf, blocksOf, make, open, strange, bring, inTheApp };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(`countries: ${e.message}`); process.exitCode = 1; });
// Asked for before anything else (NODE_OPTIONS), and not by a program that wants its pieces.
else if (module.parent?.id === 'internal/preload') {
  if (!process.env.COUNTRIES_FILE) throw new Error('COUNTRIES_FILE does not say where the table of countries is');
  inTheApp(process.env.COUNTRIES_FILE);
}
