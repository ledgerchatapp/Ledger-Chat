// scripts/ui/direct-link.mjs: two people on /direct, with the buttons they would press. Each page's camera sees the other page's
// screen (its code, at an angle, small and with noise), so the camera, the code, the link, the messages and the calls are the real ones.
//   node scripts/ui/direct-link.mjs <baseUrl> <outDir> [webkit-webkit,webkit-chromium,chromium-chromium]
//   SERVER=<pid>: the page is opened once, that server is stopped, and everything else happens without it (it needs a production build).
//   Not Playwright's setOffline: it cuts the link between the two windows too.
// WebKit has WebRTC in Playwright only on macOS. What this does not prove: a real iPhone, a real Wi-Fi and a real camera.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const base = process.argv[2] || 'http://localhost:3100', out = process.argv[3] || 'direct-shots';
const pairs = (process.argv[4] || 'chromium-chromium').split(',').map((p) => p.split('-'));
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
fs.mkdirSync(out, { recursive: true });
const IPHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1366, height: 768 } };

/** In the page: a camera that sees `window.__sees`, and a microphone that hums. */
function eyes() {
  window.__asked = 0;
  // On the prototype: WebKit makes the object of the page again, and what was put on it is lost.
  MediaDevices.prototype.getUserMedia = async (c) => {
    window.__asked++;
    const s = new MediaStream();
    if (c.video) {
      const k = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = k.getContext('2d');
      let n = 0;
      const draw = () => {
        g.fillStyle = '#6d6a62'; g.fillRect(0, 0, 1280, 720);
        g.fillStyle = `hsl(${(n += 9) % 360} 60% 50%)`; g.fillRect((n * 7) % 1200, 40, 80, 80);
        const i = window.__sees;
        if (i) { g.save(); g.translate(610, 380); g.rotate(0.14); g.filter = 'blur(0.6px)'; g.drawImage(i, -165, -165, 330, 330); g.restore(); }
        const d = g.getImageData(400, 160, 440, 440);
        for (let p = 0; p < d.data.length; p += 4) { const r = (Math.random() - 0.5) * 46; d.data[p] += r; d.data[p + 1] += r; d.data[p + 2] += r; }
        g.putImageData(d, 400, 160);
      };
      draw();
      const t = setInterval(draw, 66), v = k.captureStream(15).getVideoTracks()[0], stop = v.stop.bind(v);
      v.stop = () => { clearInterval(t); stop(); };
      s.addTrack(v);
    }
    if (c.audio) { const a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.connect(d); o.start(); void a.resume(); s.addTrack(d.stream.getAudioTracks()[0]); }
    return s;
  };
}

/** The programs of the browsers. WebKit's are not children of the one that is opened, so the new ones are looked for by name. */
const programs = () => execFileSync('ps', ['-axo', 'pid=,command=']).toString().split('\n').filter((l) => /webkit|playwright|chrom/i.test(l)).map((l) => Number(l.trim().split(/\s+/)[0])).filter((n) => n && n !== process.pid);
const signal = (pids, s) => { for (const n of pids) try { process.kill(n, s); } catch { /* it is gone */ } };
const results = [];
let failed = 0;
for (const [x, y] of pairs) {
  const name = `${x}-${y}`, t0 = Date.now(), step = (s) => { console.log(`  ${name} ${String(Date.now() - t0).padStart(6)} ms  ${s}`); };
  const browsers = [], errors = [], people = [];
  let theirs = [];
  const person = async (engine, screen, who) => {
    const b = await pw[engine].launch({ ...(engine === 'chromium' && process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: engine === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });
    browsers.push(b);
    const ctx = await b.newContext({ ...screen, locale: 'es-ES' });
    if (engine === 'chromium') await ctx.grantPermissions(['camera', 'microphone']);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${who}: ${e.message.slice(0, 200)}`));
    p.on('console', (m) => { if (m.text().includes('[Direct]')) errors.push(`${who}: ${m.text().slice(0, 300)}`); });
    await p.addInitScript(eyes);
    people.push(p);
    await p.goto(`${base}/direct`, { waitUntil: 'load', timeout: 240000 });
    await p.waitForSelector('[data-testid="direct-begin"]', { timeout: 60000 });
    if (process.env.SERVER) {
      const kept = () => p.evaluate(async () => !!(await caches.match('/direct')) && !!navigator.serviceWorker.controller);
      for (let n = 0; !(await kept()); n++) { if (n > 120) throw new Error('the page was not kept'); await p.waitForTimeout(500); }
    }
    return p;
  };
  try {
    const A = await person(x, IPHONE, 'A'), before = new Set(programs()), B = await person(y, y === 'webkit' ? IPHONE : PC, 'B');
    theirs = programs().filter((n) => !before.has(n));
    if (process.env.SERVER) {
      process.kill(Number(process.env.SERVER));
      for (let n = 0; await fetch(`${base.replace('direct.', '')}/direct`).then(() => true, () => false); n++) { if (n > 60) throw new Error('the server is still there'); await A.waitForTimeout(500); }
      for (const p of [A, B]) { await p.goto(`${base}/direct`, { waitUntil: 'load', timeout: 60000 }); await p.waitForSelector('[data-testid="direct-begin"]', { timeout: 60000 }); }
      step('the server is off, and the page opened');
    }
    const shot = async (s) => { await A.screenshot({ path: path.join(out, `${name}-${s}-A.png`) }); await B.screenshot({ path: path.join(out, `${name}-${s}-B.png`) }); };
    await shot('1-start');
    await Promise.all([A, B].map((p) => p.click('[data-testid="direct-begin"]')));
    await Promise.all([A, B].map((p) => p.waitForSelector('[data-testid="direct-code"]', { timeout: 20000 })));
    step(`codes shown, ${await A.getAttribute('[data-testid="direct-code"]', 'data-code').then((c) => c.length)} characters`);
    await shot('2-codes');
    /** Face to face: each camera sees what the other screen shows now. */
    const mirror = async (from, to) => {
      const svg = await from.evaluate(() => { const e = document.querySelector('[data-testid="direct-code"]'); if (!e) return null; const c = e.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '660'); c.setAttribute('height', '660'); return c.outerHTML; });
      await to.evaluate(async (s) => { if (!s) { window.__sees = null; return; } const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await i.decode(); window.__sees = i; }, svg);
    };
    const talk = (p) => p.locator('[data-testid="direct-talk"]').isVisible();
    const face = async (ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await talk(A) && await talk(B)) return; await mirror(A, B); await mirror(B, A); await A.waitForTimeout(150); } throw new Error('they never connected'); };
    await face(30000);
    step('connected');
    const write = async (p, t) => { await p.fill('[data-testid="direct-text"]', t); await p.press('[data-testid="direct-text"]', 'Enter'); };
    const sees = (p, t) => p.locator('[role="log"]').getByText(t, { exact: true }).waitFor({ timeout: 8000 });
    await write(A, 'Hola desde el iPhone'); await sees(B, 'Hola desde el iPhone');
    await write(B, 'Y desde el otro lado, sin internet'); await sees(A, 'Y desde el otro lado, sin internet');
    await A.locator('[role="log"]').getByText(/Entregado|Delivered/).first().waitFor({ timeout: 8000 });
    step('messages both ways, and delivered');
    await shot('3-talk');
    const button = (p, es, en) => p.getByRole('button', { name: new RegExp(`^(${es}|${en})$`) });
    const phase = (p, f) => p.waitForSelector(`[data-testid="direct-call"][data-phase="${f}"]`, { timeout: 15000 });
    const moving = (p) => p.evaluate(async () => { const v = document.querySelector('[data-testid="direct-theirs"]'), a = document.querySelector('audio'); const end = Date.now() + 12000; let first = -1; while (Date.now() < end) { if (v.videoWidth) { if (first < 0) first = v.currentTime; else if (v.currentTime > first + 0.8) return { w: v.videoWidth, h: v.videoHeight, voice: !a.paused && a.readyState > 1 }; } await new Promise((r) => setTimeout(r, 100)); } return null; });
    for (const [from, to, who] of [[A, B, 'A'], [B, A, 'B']]) {
      await button(from, 'Videollamada', 'Video call').click(); await phase(to, 'called');
      if (who === 'A') await shot('4-ringing');
      await button(to, 'Responder', 'Answer').click(); await phase(from, 'on'); await phase(to, 'on');
      const [m, n] = await Promise.all([moving(A), moving(B)]);
      if (!m?.voice || !n?.voice) throw new Error(`video call from ${who}: ${JSON.stringify([m, n])}`);
      step(`video call from ${who}: ${JSON.stringify([m, n])}`);
      if (who === 'A') await shot('5-video');
      await button(to, 'Colgar', 'Hang up').click(); await from.waitForSelector('[data-testid="direct-talk"]', { timeout: 8000 });
    }
    await button(A, 'Llamada de voz', 'Voice call').click(); await phase(B, 'called'); await button(B, 'Responder', 'Answer').click(); await phase(A, 'on');
    const voice = async (p) => p.evaluate(async () => { const a = document.querySelector('audio'), end = Date.now() + 8000; while (Date.now() < end) { if (!a.paused && a.currentTime > 0.5) return true; await new Promise((r) => setTimeout(r, 100)); } return false; });
    if (!(await voice(A)) || !(await voice(B))) throw new Error('voice call: no voice');
    step('voice call'); await shot('6-voice');
    await button(A, 'Colgar', 'Hang up').click(); await B.waitForSelector('[data-testid="direct-talk"]', { timeout: 8000 });
    // B is locked in the middle of a call: all its programs stop, and nothing of it answers. Then it is opened again.
    await button(A, 'Llamada de voz', 'Voice call').click(); await phase(B, 'called'); await button(B, 'Responder', 'Answer').click(); await phase(A, 'on');
    signal(theirs, 'SIGSTOP');
    await A.waitForSelector('[data-testid="direct-again"]', { timeout: 90000 });
    step(`B is locked (${theirs.length} programs stopped): A waits, and the call is over`); await A.screenshot({ path: path.join(out, `${name}-7-away-A.png`) });
    await A.waitForTimeout(20000);
    signal(theirs, 'SIGCONT');
    const woke = Date.now();
    await A.waitForSelector('[data-testid="direct-text"]', { timeout: 30000 }); await B.waitForSelector('[data-testid="direct-text"]', { timeout: 30000 });
    step(`B is opened: connected by itself in ${Date.now() - woke} ms, with no code read`);
    await write(A, 'Has vuelto'); await sees(B, 'Has vuelto'); await write(B, 'Aqui estoy'); await sees(A, 'Aqui estoy');
    await A.close({ runBeforeUnload: false });
    await B.waitForSelector('[data-testid="direct-again"]', { timeout: 40000 });
    step('the other person left, and it says so');
    await B.screenshot({ path: path.join(out, `${name}-8-left-B.png`) });
    if (errors.length) throw new Error(errors.join(' | '));
    results.push({ name, ok: true });
  } catch (e) {
    signal(theirs, 'SIGCONT');
    // What each screen said, and how this browser describes itself.
    for (const [i, p] of people.entries()) {
      if (p.isClosed()) continue;
      await p.screenshot({ path: path.join(out, `${name}-failed-${i}.png`) }).catch(() => undefined);
      console.log(`  screen ${i}: ${await p.evaluate(async () => {
        const said = [location.pathname, document.querySelector('main')?.innerText.slice(0, 160).replaceAll('\n', ' / '), `asked for media ${window.__asked} times`];
        const step = async (n, f) => { try { const r = await Promise.race([f(), new Promise((_r, no) => setTimeout(() => no(new Error('no answer in 4 s')), 4000))]); said.push(`${n}: ok ${r ?? ''}`); return r; } catch (e) { said.push(`${n}: ${e?.name} ${e?.message}`); } };
        await step('camera', async () => (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().length);
        let key, c;
        await step('key', async () => { key = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' }); });
        await step('connection', async () => { c = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle', ...(key ? { certificates: [key] } : {}) }); c.createDataChannel('x', { negotiated: true, id: 0 }); });
        await step('offer', async () => { await c.setLocalDescription(await c.createOffer()); });
        await new Promise((r) => setTimeout(r, 2500));
        said.push(c?.iceGatheringState, ...(c?.localDescription?.sdp.match(/^a=(candidate|fingerprint|ice-ufrag|mid|setup).*$/gm) ?? ['no description']));
        return said.join('\n    ');
      }).catch((x) => String(x))}`);
    }
    failed++; results.push({ name, ok: false, why: String(e.message).slice(0, 500), errors }); }
  for (const b of browsers) await b.close().catch(() => undefined);
}
console.log(JSON.stringify(results, null, 1));
process.exit(failed ? 1 : 0);
