/**
 * Two people of ledgerchat.org who have the app open while it is moved from one machine to another (test/selfhost/move.sh). They come in, write, send
 * a file and open a community. Then this waits: the machine is lost, and another one is made from the copies. And they go on, with the same browsers.
 *
 *   node scripts/selfhost/move-people.mjs <folder with the open emergency folder> <outDir>
 *
 * It writes outDir/ready when the copies may be made, waits for outDir/copied, writes one more message that no copy has, says it with
 * outDir/after, and waits for outDir/moved. ledgerchat.org has to lead to this machine: it never touches the real one, and stops if it would.
 */
import { createHmac, randomBytes } from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [open, outDir] = process.argv.slice(2), out = path.resolve(outDir), base = 'https://ledgerchat.org'; fs.mkdirSync(out, { recursive: true });
const here = Object.values(os.networkInterfaces()).flat().map((i) => i.address);
for (const h of ['ledgerchat.org', 'relay.ledgerchat.org']) { const { address } = await dns.lookup(h); if (!here.includes(address)) { console.error(`${h} is ${address}, which is not this machine. Nothing is done.`); process.exit(2); } }
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright').then((m) => m.default ?? m);
const secret = JSON.parse(fs.readFileSync(path.join(open, 'humanity-ledger.json'), 'utf8')).JWT_SECRET;
const mac = (key, text) => createHmac('sha256', key).update(text), wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** What the server gives to whoever passes the check of a human presence. */
const receipt = () => { const b = Buffer.from(JSON.stringify({ id: randomBytes(16).toString('hex'), iat: Date.now(), mode: 'orbit' })).toString('base64url'); return `${b}.${mac(mac(secret, 'hl/g8/humangate/rcpt/v1').digest(), b).digest('base64url')}`; };
let failed = 0; const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`); };
const until = async (name) => { for (let i = 0; i < 7_200 && !fs.existsSync(path.join(out, name)); i++) await wait(1_000); if (!fs.existsSync(path.join(out, name))) throw new Error(`nobody said «${name}»`); };
const say = (name) => fs.writeFileSync(path.join(out, name), '');

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
async function person(name, phone) {
  const ctx = await browser.newContext({ locale: 'en-US', ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } }) });
  await ctx.addInitScript(() => { const Real = window.RTCPeerConnection; window.__calls = []; window.RTCPeerConnection = class extends Real { constructor(...a) { super(...a); window.__calls.push(this); } }; });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), p = { name, ctx, page, phone, files: [] };
  page.on('console', (m) => fs.appendFileSync(path.join(out, 'console.txt'), `${name} ${m.type()} ${m.text().slice(0, 300)}\n`));
  page.on('response', async (r) => { if (r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/chat/attachments' && r.ok()) p.files.push(await r.json().catch(() => null)); });
  await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true } });
  p.shot = (what) => page.screenshot({ path: path.join(out, `${what}-${name}.png`) }).catch(() => {});
  p.api = (at, init) => page.evaluate(async ([u, i]) => { const r = await fetch(u, { credentials: 'include', ...(i ?? {}) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [at, init]);
  p.enter = async (label) => {
    await ctx.addCookies([{ name: 'hl_human_gate', value: receipt(), url: base, httpOnly: true, secure: true }]);
    await page.goto(`${base}/connect`, { waitUntil: 'load', timeout: 60_000 }); const b = page.getByRole('button', { name: label, exact: true }).first(); await b.waitFor({ timeout: 60_000 }); await wait(1_500); await b.click();
    await page.waitForURL((u) => u.pathname === '/chat', { timeout: 90_000 }); p.address = await page.evaluate(() => JSON.parse(localStorage.getItem('system_session_v2') ?? '{}').wallet?.toLowerCase());
  };
  return p;
}
const box = (p) => p.page.getByRole('textbox', { name: 'Message', exact: true }).first();
const sees = (p, text, ms = 60_000) => p.page.locator('[id^="msg-"]').filter({ hasText: text }).filter({ visible: true }).first().waitFor({ timeout: ms }).then(() => true, () => false);
const send = (p) => (p.phone ? p.page.getByRole('button', { name: 'Send message', exact: true }).first().click({ timeout: 10_000 }) : box(p).press('Enter'));
async function write(p, text) { await box(p).fill(text); for (let i = 0; i < 10; i++) { await send(p); await wait(2_500); if ((await box(p).inputValue()) !== text) return; } }
const chatWith = (p, o) => p.page.goto(`${base}/chat?to=${o.address}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
const past = async (p) => { for (const n of ['Start using Ledger Chat', 'Not now', 'Skip', 'Later']) await p.page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 2_500 }).catch(() => {}); };
const heard = (p) => p.page.evaluate(async () => { let n = 0; for (const pc of window.__calls) for (const x of (await pc.getStats()).values()) if (x.type === 'inbound-rtp' && x.kind === 'audio') n += x.packetsReceived; return n; });

const people = [];
try {
  const ana = await person('ana', false), ben = await person('ben', true); people.push(ana, ben);
  await ana.enter('Create my account'); await ben.enter('Create my account');
  check('two people open an account on ledgerchat.org with a passkey', [ana, ben].every((p) => /^0x[0-9a-f]{40}$/.test(p.address)));
  await past(ana); await past(ben); await Promise.all([chatWith(ana, ben), chatWith(ben, ana)]);
  for (const p of people) { await box(p).waitFor({ timeout: 120_000 }); await past(p); }
  await write(ana, 'before the move, from Ana'); check('Ben reads Ana', await sees(ben, 'before the move, from Ana'));
  await write(ben, 'before the move, from Ben'); check('Ana reads Ben', await sees(ana, 'before the move, from Ben'));
  const file = path.join(out, 'kept.bin'); fs.writeFileSync(file, randomBytes(200_000));
  await ana.page.locator('input[type="file"].hidden:not([accept]):not([multiple])').first().setInputFiles(file); check('Ana sends a file', await sees(ben, 'kept.bin'));
  const id = ana.files.map((f) => f?.id ?? /([0-9a-f]{32})/.exec(f?.url ?? '')?.[1]).filter(Boolean).at(-1), bytes = (p) => p.page.evaluate(async (x) => { const r = await fetch(`/api/chat/attachments/${x}`, { credentials: 'include' }); return { status: r.status, all: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))).join() }; }, id);
  const sealed = await bytes(ben); check('and our server has it, sealed', !!id && sealed.status === 200, `${id} ${sealed.status}`);
  const made = await ana.api('/api/chat/communities', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Herons of the marsh', description: 'It was here before the move', isPrivate: false }) });
  check('Ana opens a community', made.status < 300, `${made.status} ${JSON.stringify(made.body).slice(0, 160)}`);
  const community = made.body?.community?.id ?? made.body?.id;
  await ana.shot('1-before'); await ben.shot('1-before'); say('ready');

  await until('copied');
  await write(ana, 'after the copy, before the cut'); check('one more message, that no copy has', await sees(ben, 'after the copy, before the cut')); say('after');

  await until('moved');
  for (const p of people) await p.page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 });
  for (const p of people) await box(p).waitFor({ timeout: 120_000 });
  check('after the move nobody has to come in again', people.every((p) => new URL(p.page.url()).pathname === '/chat'));
  for (const p of people) for (const t of ['before the move, from Ana', 'before the move, from Ben', 'after the copy, before the cut']) check(`${p.name} has «${t}»`, await sees(p, t));
  await write(ana, 'after the move, from Ana'); check('Ben reads Ana', await sees(ben, 'after the move, from Ana', 120_000));
  await write(ben, 'after the move, from Ben'); check('Ana reads Ben', await sees(ana, 'after the move, from Ben', 120_000));
  const again = await bytes(ben); check('the file of before is the same, byte by byte', again.status === 200 && again.all === sealed.all, again.status);
  const there = await ana.api(`/api/chat/communities/${community}`); check('the community is there', there.status === 200 && JSON.stringify(there.body).includes('Herons of the marsh'), there.status);
  // The passkey opens the same account on the new machine, from a browser that remembers nothing of it.
  await ben.ctx.clearCookies(); await ben.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); const was = ben.address;
  await ben.enter('I already have an account'); check('his passkey opens the same account', ben.address === was, ben.address);
  await past(ben); await chatWith(ben, ana); await box(ben).waitFor({ timeout: 120_000 });
  await ana.page.getByRole('button', { name: 'Voice call', exact: true }).first().click(); await ben.page.getByRole('button', { name: 'Answer', exact: true }).first().click({ timeout: 60_000 });
  let sound = [0, 0]; for (let i = 0; i < 40 && !sound.every((n) => n > 50); i++) { await wait(1_000); sound = await Promise.all(people.map(heard)); }
  check('they call each other, by the relays of this machine', sound.every((n) => n > 50), sound.join(', ')); await ana.shot('2-after'); await ben.shot('2-after');
} catch (e) {
  check('it got to the end', false, String(e?.stack ?? e).slice(0, 900)); for (const n of ['ready', 'after']) say(n);
  for (const p of people) { await p.shot('error'); console.log(`--- ${p.name} ${p.page.url()}\n${(await p.page.evaluate(() => document.body.innerText).catch(() => '')).replace(/\n+/g, ' / ').slice(0, 900)}`); }
}
await browser.close().catch(() => {});
process.exit(failed ? 1 : 0);
