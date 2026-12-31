#!/usr/bin/env node
/**
 * The door of the server of the group calls: HTTP, for the app alone, with a secret that both have. A browser never comes here: it asks the app
 * (POST /api/calls/sfu), and what it says goes on from there. The sound and the pictures do not pass through this door (config.mjs, mediaPort).
 *
 *   SFU_TOKEN=… node src/server.mjs        the rest of what it can be told: README.md
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { realpathSync } from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';
import { createSfu } from './sfu.mjs';

/** What a hundred people agree with the server is some 200 KB. */
const MOST = 1024 * 1024;
const sha = (s) => createHash('sha256').update(s).digest();

/** With docker compose its address on the network of the calls is known by a name. */
const numbers = async (at) => (/^[\d.]+$|:/.test(at) ? at : (await lookup(at, { family: 4 })).address);

export async function serve(told, { say = (x) => console.log(`[sfu] ${x}`), onDied } = {}) {
  const o = { ...told, mediaIp: await numbers(told.mediaIp) };
  const sfu = await createSfu(o, { say, onDied: onDied ?? (() => { say('the process that moves the sound has ended'); process.exit(1); }) }), key = sha(`Bearer ${o.token}`);
  const server = http.createServer({ requestTimeout: 15_000, headersTimeout: 10_000, keepAliveTimeout: 65_000 }, (q, r) => {
    const answer = (code, body) => { if (r.headersSent || r.destroyed) return; const s = JSON.stringify(body); r.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), 'cache-control': 'no-store' }); r.end(s); };
    const path = (q.url ?? '').split('?')[0];
    if (path === '/health') { sfu.well().then((ok) => answer(ok ? 200 : 503, { ok })); return; }
    if (!timingSafeEqual(sha(q.headers.authorization ?? ''), key)) { q.resume(); answer(401, { errorCode: 'unauthorized' }); return; }
    if (path === '/counts') { sfu.use().then((use) => answer(200, { ...sfu.counts(), use }), () => answer(503, { errorCode: 'internal_error' })); return; }
    const got = []; let n = 0;
    q.on('data', (d) => { n += d.length; if (n > MOST) { answer(413, { errorCode: 'too_large' }); q.destroy(); } else got.push(d); });
    q.on('end', async () => {
      try {
        let body = {}; if (n) { try { body = JSON.parse(Buffer.concat(got).toString()); } catch { answer(400, { errorCode: 'invalid_json' }); return; } }
        const said = await sfu.handle(q.method, path, body); answer(/\/sessions\/new$/.test(path) ? 201 : 200, said);
      } catch (e) { if (!e?.status) say(`mistake: ${e?.name ?? 'Error'}`); answer(e?.status ?? 500, { errorCode: e?.status ? e.code : 'internal_error' }); }
    });
    q.on('error', () => {});
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(o.port, o.host, ok); });
  return { sfu, server, port: server.address().port, mediaIp: o.mediaIp, close: async () => { sfu.close(); server.closeAllConnections(); await new Promise((ok) => server.close(ok)); } };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const o = config(), it = await serve(o);
    console.log(`[sfu] ready on ${o.host}:${it.port}. Sound and pictures: ${it.mediaIp}:${it.sfu.ports.join(', ')}, UDP and TCP${o.announce ? `, and for the others ${o.announce}` : '. That port is not open to the others: they come in through the relay of the calls'}`);
    for (const x of ['SIGTERM', 'SIGINT']) process.on(x, () => { void it.close().then(() => process.exit(0)); });
  } catch (e) { console.error(`[sfu] ${e.message}`); process.exit(1); }
}
