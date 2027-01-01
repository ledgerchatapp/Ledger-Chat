#!/usr/bin/env node
/**
 * The room of the swarm (docs/plan/PROMPT_ENJAMBRE.md, Part 5.1): several people in the real app, each in a browser of their own,
 * and a few commands for whoever plays each one. A player sees one screen, their own, and learns nothing of the code nor of the rest.
 *
 *   WIRE_BIN=… WIRE_DATABASE_URL=… KEYS=… node scripts/enjambre/sala.mjs servir <http://localhost:3100> <folder>
 *
 * The app is built and started as in the job "app" of .github/workflows/wire.yml. Then, from another terminal:
 *
 *   node scripts/enjambre/sala.mjs entrar '{"id":"S1-0001","persona":"ana","idioma":"es","red":"P5", …}'   prints the key of that person
 *   node scripts/enjambre/sala.mjs ver <key> | captura <key> | pulsar <key> <ref|x,y> | mantener <key> <ref> | escribir <key> <ref> "text" | tecla <key> Enter
 *        | esperar <key> <seconds> | volver <key> | cerrar-y-abrir <key> | hablar-con <key> <address> | rendirse <key> "what I was looking at" | ficha <key> '<json>'
 *   node scripts/enjambre/sala.mjs fin                                                                      what each one did, in sala.json
 *
 * Nobody goes out: each browser has its own way to the network, and that way leads only to the app and to the message server of this
 * computer. It is also where the network is made slow or cut, for one person and not for the others.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rechazo } from './ficha.mjs';
import { dimensiones } from './situaciones.mjs';

export const DOOR = 3199;
const TLS_PORT = 3443, WIRE_PORT = 3444;

// ---- The network of one person ------------------------------------------------------------------------------------------------
/** What a stream has to wait: the speed of the road, its delay, and one more trip for each packet that is lost. */
export function espera({ bytes, kbps, delay, jitter, loss }, free, now, random = Math.random) {
  const packets = Math.ceil(bytes / 1400);
  let lost = 0; for (let i = 0; i < packets; i++) if (random() < loss) lost++;
  const done = Math.max(free, now) + (bytes * 8) / kbps + lost * (2 * delay + 200);
  return { free: done, at: done + delay + random() * jitter };
}

/** One way of the road. One queue and one timer: two timers for the same instant can go off in the other order, and a page would break. */
export function road(from, to, side, person) {
  const queue = []; let free = 0, last = 0, held = 0, timer = null, over = false;
  const drain = () => {
    timer = null;
    while (queue.length && queue[0].at <= performance.now()) { const { d } = queue.shift(); held -= d.length; if (!to.destroyed) to.write(d); }
    if (held < 131_072 && from.isPaused?.()) from.resume();
    if (queue.length) timer = setTimeout(drain, Math.max(1, queue[0].at - performance.now()));
    else if (over && !to.destroyed) to.end();
  };
  from.on('data', (d) => {
    if (person.cortada) { from.destroy(); to.destroy(); return; }
    const p = person.perfil; let at = last;
    if (p) { const w = espera({ bytes: d.length, kbps: p[side], delay: p.delay, jitter: p.jitter, loss: p.loss }, free, performance.now()); free = w.free; at = w.at; }
    last = Math.max(last, at); held += d.length; queue.push({ d, at: last });
    if (held > 262_144) from.pause();
    if (!timer) drain();
  });
  from.on('end', () => { over = true; if (!timer) drain(); });
  for (const s of [from, to]) { s.on('error', () => { from.destroy(); to.destroy(); }); s.on('close', () => person.hilos.delete(s)); person.hilos.add(s); }
}

/** The only way out of a person's browser. Anything that is not this computer's app or message server gets no answer. */
async function salida(person, app) {
  const allowed = new Set([app.host, `localhost:${TLS_PORT}`]);
  const srv = http.createServer((req, res) => {
    let u; try { u = new URL(req.url); } catch { res.writeHead(400).end(); return; }
    if (!allowed.has(u.host)) { person.fuera.push(u.host); res.writeHead(403).end(); return; }
    if (person.cortada) { req.destroy(); return; }
    const up = http.request({ host: '127.0.0.1', port: u.port, method: req.method, path: u.pathname + u.search, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers); road(r, res, 'down', person);
    });
    up.on('error', () => res.destroy()); res.on('close', () => up.destroy()); road(req, up, 'up', person);
  });
  srv.on('connect', (req, sock) => {
    if (!allowed.has(req.url) || person.cortada) { if (!allowed.has(req.url)) person.fuera.push(req.url); sock.on('error', () => {}); sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const to = net.connect(Number(req.url.split(':')[1]), '127.0.0.1', () => { sock.write('HTTP/1.1 200 OK\r\n\r\n'); road(sock, to, 'up', person); road(to, sock, 'down', person); });
    to.on('error', () => sock.destroy());
  });
  await new Promise((ok) => { srv.listen(0, '127.0.0.1', ok); });
  return { port: srv.address().port, close: () => { srv.close(); for (const s of person.hilos) s.destroy(); } };
}

/** The message server, behind TLS as in production. */
async function servidor(base, out, ends) {
  const jwks = fs.readFileSync(path.join(process.env.KEYS, 'public.jwks.json'), 'utf8');
  const wire = spawn(path.join(process.env.WIRE_BIN || 'wire/engine/target/release', 'wire-server'), {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, WIRE_TOKEN_KEYS: jwks, WIRE_ORIGINS: base.origin, WIRE_LISTEN: `127.0.0.1:${WIRE_PORT}`, WIRE_INSIDE: '127.0.0.1:19464' },
  });
  ends.push(() => wire.kill());
  await new Promise((ok, no) => { wire.stdout.on('data', (d) => { if (String(d).includes('ready')) ok(); }); wire.on('exit', (c) => no(new Error(`the message server stopped: ${c}`))); });
  const pem = fs.mkdtempSync(path.join(out, 'tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', `${pem}/k`, '-out', `${pem}/c`], { stdio: 'ignore' });
  const tls = https.createServer({ key: fs.readFileSync(`${pem}/k`), cert: fs.readFileSync(`${pem}/c`) });
  fs.rmSync(pem, { recursive: true });
  tls.on('upgrade', (req, socket, head) => {
    const to = net.connect(WIRE_PORT, '127.0.0.1', () => { to.write(`GET / HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`); to.write(head); to.pipe(socket).pipe(to); });
    for (const s of [socket, to]) { s.on('error', () => { socket.destroy(); to.destroy(); }); s.on('close', () => { socket.destroy(); to.destroy(); }); }
  });
  await new Promise((ok) => { tls.listen(TLS_PORT, '127.0.0.1', ok); });
  ends.push(() => tls.close());
}

/** What the browser tells a screen reader, without the boxes that say nothing: fewer words to read, and nothing of the page is lost. */
export function resumir(text) {
  return String(text).split('\n').flatMap((l) => {
    const m = /^(\s*)- (.*)$/.exec(l); if (!m) return [];
    let what = m[2].replace(/ \[cursor=pointer\]/g, '');
    if (/^(generic|img|list|listitem|main|alert|paragraph)( \[(ref|active)[^\]]*\])*:?$/.test(what) || what.startsWith('/url')) return [];
    if (/^(generic|paragraph|text|listitem)\b/.test(what)) what = what.replace(/^(generic|paragraph|text|listitem)( \[[^\]]*\])*: ?/, '').replace(/^/, '· ');
    return [`${' '.repeat(Math.min(6, Math.floor(m[1].length / 6)))}${what.replace(/:$/, '')}`];
  }).filter((l, i, all) => i === 0 || l.trim() !== all[i - 1].trim()).join('\n').slice(0, 7_000);
}

// ---- The browser of one person ------------------------------------------------------------------------------------------------
const MOVIL = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const APARATOS = {
  chromium: { viewport: { width: 1280, height: 800 } }, 'chromium-360': { viewport: { width: 360, height: 740 }, ...MOVIL }, 'chromium-390': { viewport: { width: 390, height: 844 }, ...MOVIL },
  'android-twa': { viewport: { width: 412, height: 915 }, ...MOVIL }, tableta: { viewport: { width: 820, height: 1180 }, hasTouch: true },
};
const LUGARES = { es: 'es-ES', en: 'en-US', ru: 'ru-RU', de: 'de-DE', zh: 'zh-CN', ro: 'ro-RO', ar: 'ar-EG' };

/** What this computer cannot set up is said, never quietly skipped. */
export function montaje(s) {
  const notas = [], opts = { ...(APARATOS[s.aparato] ?? (/390/.test(s.aparato ?? '') ? APARATOS['chromium-390'] : APARATOS.chromium)), locale: LUGARES[s.idioma] ?? 'en-US' };
  if (s.aparato && !APARATOS[s.aparato]) notas.push(`Sin ${s.aparato} en este ordenador: se usa Chromium con su medida`);
  if (s.maneja === 'letra-200') {
    const k = opts.isMobile ? 1.5 : 2;
    opts.viewport = { width: Math.round(opts.viewport.width / k), height: Math.round(opts.viewport.height / k) }; opts.deviceScaleFactor = (opts.deviceScaleFactor ?? 1) * k;
    notas.push(`La letra grande se hace con el zoom de la página, al ${k * 100} %`);
  }
  if (s.maneja === 'menos-movimiento') opts.reducedMotion = 'reduce';
  if (s.maneja === 'contraste-alto') opts.contrast = 'more';
  if (['reloj-mal', 'app-actualizada'].includes(s.pasa)) notas.push(`«${s.pasa}» no se monta en esta sala`);
  if (['vuelve-a-los-8-dias', 'historial-antiguo', 'disco-casi-lleno', 'segundo-dispositivo'].includes(s.viene)) notas.push(`«${s.viene}» no se monta en esta sala: entra con cuenta nueva`);
  return { opts, notas };
}

const injected = () => {
  const provider = { isMetaMask: true, request: async (a) => { const r = await window.__wallet(a); if (r && r.__error) throw Object.assign(new Error(r.__error.message), { code: r.__error.code }); return r; }, on: () => provider, removeListener: () => provider };
  window.ethereum = provider;
  const info = Object.freeze({ uuid: '8e7c0a52-3c0b-4f0c-9d53-0d9b0a5e7c11', name: 'MetaMask', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', rdns: 'io.metamask' });
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
  window.addEventListener('eip6963:requestProvider', announce); announce();
};
/** A wallet with no money that signs what the app asks, as scripts/wire/two-people.mjs. */
function cartera(account) {
  let granted = false;
  return async ({ method, params = [] }) => {
    switch (method) {
      case 'eth_chainId': return '0x1';
      case 'net_version': return '1';
      case 'eth_accounts': return granted ? [account.address] : [];
      case 'eth_requestAccounts': granted = true; return [account.address];
      case 'wallet_requestPermissions': granted = true; // falls through
      case 'wallet_getPermissions': return !granted ? [] : [{ parentCapability: 'eth_accounts', caveats: [{ type: 'restrictReturnedAccounts', value: [account.address] }] }];
      case 'wallet_revokePermissions': case 'wallet_switchEthereumChain': return null;
      case 'personal_sign': return account.signMessage({ message: Buffer.from(String(params[0]).slice(2), 'hex').toString('utf8') });
      default: return { __error: { code: 4200, message: `Not supported here: ${method}` } };
    }
  };
}

async function servir(baseUrl, folder) {
  const base = new URL(baseUrl), out = path.resolve(folder), ends = [], people = new Map();
  if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('The room is only for an app on this computer');
  fs.mkdirSync(path.join(out, 'capturas'), { recursive: true });
  const mitad = process.env.MITAD || 'A', commit = execFileSync('git', ['rev-parse', '--short=9', 'HEAD'], { encoding: 'utf8' }).trim();
  const { PROFILES } = await import(pathToFileURL(path.resolve('scripts/ui/slow-link.mjs')).href);
  const { generatePrivateKey, privateKeyToAccount } = await import('viem/accounts');
  const pw = await import(process.env.PLAYWRIGHT_CORE || 'playwright').then((m) => m.default ?? m);
  await servidor(base, out, ends);
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  ends.push(() => browser.close());

  const red = (p, name) => { p.cortada = name === 'sin-red'; p.perfil = PROFILES[name] ?? null; if (p.cortada) for (const s of p.hilos) s.destroy(); };
  const mira = async (p) => {
    await p.page.waitForLoadState('domcontentloaded', { timeout: 30_000 }).catch(() => {});
    // Playwright 1.57 keeps it under another name.
    const s = await (p.page._snapshotForAI ? p.page._snapshotForAI({ timeout: 20_000 }) : p.page.ariaSnapshot({ mode: 'ai', timeout: 20_000 }));
    const text = typeof s === 'string' ? s : s.full;
    return resumir(text);
  };
  const foto = async (p, what) => { const f = path.join('capturas', `${p.sesion}-${p.nombre}-${String(++p.fotos).padStart(2, '0')}${what ? `-${what}` : ''}.png`); await p.page.screenshot({ path: path.join(out, f), timeout: 20_000 }); return f; };
  const abre = async (p, where = '/chat') => { p.page = await p.ctx.newPage(); await p.page.goto(base.origin + where, { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {}); };

  async function entrar(s) {
    const p = { sesion: s.id, nombre: s.persona, s, paciencia: s.paciencia ?? 30, toques: 0, fichas: 0, desde: Date.now(), hilos: new Set(), fuera: [], pasos: [], fotos: 0, perfil: null, cortada: false, rendida: null };
    const account = privateKeyToAccount(generatePrivateKey()), { opts, notas } = montaje(s);
    p.address = account.address.toLowerCase(); p.notas = notas; p.tactil = !!opts.hasTouch;
    p.tecnico = path.join(out, `tecnico-${s.id}-${s.persona}.txt`); // for the witnesses, never for the players
    p.camino = await salida(p, base); ends.push(() => p.camino.close());
    p.ctx = await browser.newContext({ ...opts, ignoreHTTPSErrors: true, proxy: { server: `http://127.0.0.1:${p.camino.port}`, bypass: '<-loopback>' } });
    p.ctx.on('page', (pg) => {
      const note = (what) => fs.appendFileSync(p.tecnico, `${Math.round((Date.now() - p.desde) / 1000)}s ${what}\n`);
      pg.on('pageerror', (e) => note(`ERROR ${String(e?.stack ?? e).slice(0, 1500)}`)); pg.on('crash', () => note('LA PÁGINA SE HA CAÍDO'));
      pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note(`${m.type()} ${m.text().slice(0, 600)}`); });
      pg.on('requestfailed', (r) => { if (new URL(r.url()).host === base.host && r.failure()?.errorText !== 'net::ERR_ABORTED') note(`${r.failure()?.errorText} ${r.url()}`); });
    });
    await p.ctx.exposeFunction('__wallet', cartera(account)); await p.ctx.addInitScript(injected);
    // The notice of 31 December is not in the app that people use: there, a passkey is enough to chat.
    await p.ctx.addInitScript((w) => { try { localStorage.setItem(`hl.eth-access-notice.v1:${w}`, new Date().toISOString().slice(0, 10)); localStorage.setItem(`ledger_onboarded_${w}`, 'true'); } catch { /* about:blank */ } }, p.address);
    // Defects put on purpose (Part 6). They live in a file that never goes in the repository, and only the witnesses know.
    if (s.siembra?.length && process.env.SIEMBRA) { await p.ctx.addInitScript((d) => { window.__siembra = d; }, s.siembra); await p.ctx.addInitScript({ path: process.env.SIEMBRA }); }
    p.page = await p.ctx.newPage();
    await p.page.goto(`${base.origin}/connect?wallet=1&redirect=/chat`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await p.page.locator('button', { hasText: 'MetaMask' }).first().click({ timeout: 60_000 });
    await p.page.waitForURL((u) => u.pathname === '/chat', { timeout: 60_000 });
    // The Android edition has no wallet to sign in with, so it is put on once inside (lib/edition/play.ts).
    if (s.aparato === 'android-twa') await p.page.goto(`${base.origin}/chat?source=twa`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await p.page.locator('[role="textbox"], [role="searchbox"], input').first().waitFor({ timeout: 90_000 }).catch(() => {});
    if (s.pasa !== 'avisos-bloqueados') await p.ctx.grantPermissions(['notifications']).catch(() => {});
    red(p, s.red === 'cambia-a-mitad' ? 'P1' : s.red === 'sin-red' ? 'P2' : s.red); // whoever is «sin red» loses it half way, or there would be nothing to see
    const key = `${s.persona}-${randomBytes(3).toString('hex')}`;
    people.set(key, p); p.desde = Date.now();
    return { clave: key, direccion: p.address, notas };
  }

  /** What life brings in the middle, whether one is ready or not. */
  async function entretanto(p) {
    if (p.vivido || p.toques < Math.max(3, Math.floor(p.paciencia / 3))) return '';
    p.vivido = true; const said = [];
    if (p.s.red === 'cambia-a-mitad') { red(p, 'P5'); said.push('red P5'); }
    if (p.s.red === 'sin-red') { red(p, 'sin-red'); setTimeout(() => red(p, 'P2'), 45_000).unref(); said.push('45 s sin red'); }
    if (p.s.viene === 'sesion-caducada') { await p.ctx.clearCookies(); said.push('la sesión caduca'); }
    if (p.s.pasa === 'cierre-forzado') { const at = new URL(p.page.url()); await p.page.close(); await abre(p, at.pathname + at.search); said.push('la app se cierra y se abre'); }
    if (p.s.pasa === 'pestana-dormida') { const c = await p.ctx.newCDPSession(p.page); await c.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {}); await new Promise((r) => { setTimeout(r, 20_000); }); await c.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {}); await c.detach().catch(() => {}); said.push('20 s dormida'); }
    if (said.length) p.pasos.push({ s: Math.round((Date.now() - p.desde) / 1000), que: `[pasa: ${said.join(', ')}]` });
    return said.length ? 'Ha pasado algo mientras tanto: mira la pantalla.' : '';
  }

  /** Whoever plays has no sense of time, and in the pilot nobody saw six seconds of silence. So the room says how long the screen took. */
  const PACIENTE_MS = 8_000;
  const cuanto = async (p, act) => {
    // Not where the focus is: that moves at once, and it is not an answer.
    const see = () => p.page.evaluate(() => `${document.body.innerText}|${document.querySelectorAll('[role="dialog"],[role="menu"],[aria-expanded="true"],[aria-pressed="true"]').length}|${location.pathname}`).catch(() => null);
    const before = await see(), t0 = Date.now(); await act();
    while (Date.now() - t0 < PACIENTE_MS) { const now = await see(); if (now !== null && now !== before) { const s = (Date.now() - t0) / 1000; return s < 1.5 ? 'La pantalla ha cambiado enseguida.' : `La pantalla ha tardado ${s.toFixed(1).replace('.', ',')} segundos en cambiar, y mientras no ha dicho nada.`; } await p.page.waitForTimeout(200); }
    return `En ${PACIENTE_MS / 1000} segundos la pantalla no ha cambiado.`;
  };

  const orden = {
    ver: (p) => mira(p),
    captura: async (p) => `Captura: ${path.join(out, await foto(p))}`,
    pulsar: async (p, where) => {
      if (p.s.maneja === 'solo-teclado' || p.s.maneja === 'lector-de-pantalla') return 'No usas ratón ni dedo: usa «tecla» con Tab, Shift+Tab, Enter, Espacio, Escape o las flechas.';
      const [x, y] = /^\d+,\d+$/.test(where) ? where.split(',').map(Number) : [];
      return `Pulsado. ${await cuanto(p, () => (x === undefined ? p.page.locator(`aria-ref=${where}`).click({ timeout: 8_000 }) : p.tactil ? p.page.touchscreen.tap(x, y) : p.page.mouse.click(x, y)))}`;
    },
    /** Hold the finger, or the right button: how one gets to what can be done with a message. */
    mantener: async (p, where) => {
      const l = p.page.locator(`aria-ref=${where}`);
      if (!p.tactil) { await l.click({ button: 'right', timeout: 8_000 }); return 'Pulsado con el botón derecho.'; }
      const b = await l.boundingBox({ timeout: 8_000 }), c = await p.ctx.newCDPSession(p.page), at = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
      await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }); await p.page.waitForTimeout(900); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach();
      return 'Has mantenido el dedo.';
    },
    escribir: async (p, where, ...text) => { const l = p.page.locator(`aria-ref=${where}`); if (p.s.maneja === 'solo-teclado' || p.s.maneja === 'lector-de-pantalla') { if (!(await l.evaluate((e) => e === document.activeElement || e.contains(document.activeElement)).catch(() => false))) return 'El foco no está ahí: llega antes con «tecla» Tab.'; await p.page.keyboard.insertText(text.join(' ')); return 'Escrito.'; } await l.fill(text.join(' '), { timeout: 8_000 }); return 'Escrito.'; },
    tecla: async (p, key, times = '1') => { for (let i = 0; i < Math.min(20, Number(times) || 1); i++) await p.page.keyboard.press(key === 'Espacio' ? 'Space' : key); const f = await p.page.evaluate(() => { const e = document.activeElement; return e && e !== document.body ? `${e.getAttribute('role') || e.tagName.toLowerCase()} «${(e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || 'sin nombre').trim().slice(0, 80)}»` : 'nada'; }).catch(() => '?'); return `Hecho. El foco está en: ${f}`; },
    esperar: async (p, s) => { await p.page.waitForTimeout(Math.min(60, Number(s) || 1) * 1000); return 'Has esperado.'; },
    volver: async (p) => { await p.page.goBack({ timeout: 15_000 }).catch(() => {}); return 'Has vuelto atrás.'; },
    'cerrar-y-abrir': async (p) => { await p.page.close(); await abre(p); return 'Has cerrado la app y la has vuelto a abrir.'; },
    'hablar-con': async (p, who) => { if (!/^0x[0-9a-f]{40}$/.test(who)) return 'Eso no es una dirección.'; await p.page.goto(`${base.origin}/chat?to=${who}`, { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {}); return 'Has abierto el enlace que te mandó.'; },
    /** One record, kept by the room: whoever plays writes what was seen, and the room adds who, where and on what. */
    ficha: async (p, ...json) => {
      let o; try { o = JSON.parse(json.join(' ')); } catch { return 'Eso no es un JSON válido. Escríbelo entre comillas simples.'; }
      const id = `OP-${mitad}-${p.sesion}-${p.nombre}-${p.fichas + 1}`, dims = dimensiones();
      const situacion = Object.fromEntries(Object.keys(dims).map((k) => [k, p.s[k]]));
      const full = { id, origen: 'agente', modelo: p.s.modelo ?? 'sin decir', commit, situacion, tipo: o.tipo, vi: o.vi, cita: o.cita ?? '', esperaba: o.esperaba ?? '', coste: { toques: p.toques, segundos: Math.round((Date.now() - p.desde) / 1000), se_rindio: !!p.rendida }, dano: Number(o.dano), nivel: 'V1', evidencia: (o.evidencia ?? []).map((f) => path.relative(out, path.resolve(out, f))), me_haria_cambiar: o.me_haria_cambiar ?? '', propuesta: o.propuesta ?? '', notas: p.notas };
      const why = rechazo(full, { base: out, dims });
      if (why) return `No vale todavía: ${why}. Corrígela y mándala otra vez.`;
      p.fichas++; fs.appendFileSync(path.join(out, 'opiniones.jsonl'), `${JSON.stringify(full)}\n`);
      return `Ficha ${p.fichas} guardada.`;
    },
    rendirse: async (p, ...why) => { p.rendida = why.join(' ').slice(0, 500) || 'sin decir por qué'; return `Te has rendido. Captura: ${path.join(out, await foto(p, 'rendida'))}`; },
  };
  const FREE = new Set(['ver', 'captura', 'esperar', 'rendirse', 'ficha']);

  const door = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const say = (code, t) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }); res.end(typeof t === 'string' ? t : JSON.stringify(t)); };
    try {
      const { que, clave, args = [] } = JSON.parse(body);
      if (que === 'entrar') return say(200, await entrar(args[0]));
      if (que === 'fin') {
        const sum = [...people.values()].map((p) => ({ sesion: p.sesion, persona: p.nombre, situacion: { ...p.s, siembra: undefined }, sembrado: p.s.siembra, notas: p.notas, toques: p.toques, paciencia: p.paciencia, fichas: p.fichas, segundos: Math.round(((p.hasta ?? Date.now()) - p.desde) / 1000), rendida: p.rendida, fuera: [...new Set(p.fuera)], pasos: p.pasos }));
        fs.writeFileSync(path.join(out, 'sala.json'), JSON.stringify(sum, null, 1));
        if (args[0] !== 'seguir') { for (const p of people.values()) await p.ctx.close().catch(() => {}); people.clear(); }
        return say(200, sum.map((x) => `${x.sesion} ${x.persona}: ${x.toques} de ${x.paciencia} toques, ${x.segundos} s${x.rendida ? `, se rindió: ${x.rendida}` : ''}`).join('\n'));
      }
      const p = people.get(clave);
      if (!p) return say(404, 'Esa clave no es de nadie de esta sala.');
      if (!Object.hasOwn(orden, que)) return say(400, `No conozco «${que}». Hay: ${Object.keys(orden).join(', ')}.`);
      if (p.rendida && !['ficha', 'captura', 'ver'].includes(que)) return say(409, 'Ya te rendiste: rellena tu ficha.');
      if (!FREE.has(que)) p.toques++;
      const t0 = Date.now(), r = await orden[que](p, ...args).catch((e) => `No ha salido: ${String(e.message).split('\n')[0].slice(0, 160)}`);
      p.hasta = Date.now();
      p.pasos.push({ s: Math.round((t0 - p.desde) / 1000), que: que === 'ficha' ? 'ficha' : [que, ...args].join(' ').slice(0, 200), ...(que === 'ver' ? {} : { salio: String(r).slice(0, 160) }) });
      const life = FREE.has(que) ? '' : await entretanto(p);
      const left = p.paciencia - p.toques;
      say(200, `${r}\n${life ? `${life}\n` : ''}[${p.toques} de ${p.paciencia} toques${left <= 0 ? '. Se te ha acabado la paciencia: usa «rendirse»' : ''}]`);
    } catch (e) { say(500, `La sala ha fallado, no la app: ${String(e?.message ?? e).slice(0, 300)}`); }
  });
  door.listen(DOOR, '127.0.0.1', () => console.log(`sala abierta en ${base.origin}, con las capturas en ${out}`));
  const stop = async () => { for (const end of ends.reverse()) await Promise.resolve(end()).catch(() => {}); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const [que, ...rest] = process.argv.slice(2);
  if (que === 'servir') await servir(rest[0], rest[1]);
  else {
    if (!que) { console.error('usage: sala.mjs servir | entrar | ver | captura | pulsar | mantener | escribir | tecla | esperar | volver | cerrar-y-abrir | hablar-con | rendirse | ficha | fin'); process.exit(2); }
    const m = que === 'entrar' ? { que, args: [JSON.parse(rest[0])] } : que === 'fin' ? { que, args: rest } : { que, clave: rest[0], args: rest.slice(1) };
    const r = await fetch(`http://127.0.0.1:${DOOR}/`, { method: 'POST', body: JSON.stringify(m) }).catch(() => null);
    if (!r) { console.error('La sala está cerrada.'); process.exit(1); }
    console.log(await r.text()); process.exit(r.ok ? 0 : 1);
  }
}
