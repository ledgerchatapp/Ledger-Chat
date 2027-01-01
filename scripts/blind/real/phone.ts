/**
 * One phone of `npm run blind:real`: its own process, its own address, real HTTP to the two real servers of the laboratory,
 * and messages that are really sealed, carried and opened. The person is scripted, and time runs 600 times faster: a minute
 * of theirs is 100 ms, so a wake-up every 20 minutes is the 2 s round that the servers already have.
 *
 * `one`: opening the application changes nothing. `asks`: the same, and opening it makes one small request, as most do.
 */
import { Agent, request } from 'node:http'; import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BlindClient } from '@/lib/blind/client'; import { doorAt } from '@/lib/blind/wire';
const [me, group, mode, dir, start, days, them] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4], process.argv[5], Number(process.argv[6]), Number(process.argv[7]), Number(process.argv[8])];
const ip = `127.0.${group}.${me + 1}`, base = 8690 + 100 * group, ROUND = 2000, MIN = 100;
const agent = new Agent({ keepAlive: true, localAddress: ip, maxSockets: 16 });
const fetcher = ((url: string, init: RequestInit = {}) => new Promise((ok, no) => {
  const b = init.body as Uint8Array | undefined;
  const r = request(url, { method: init.method ?? 'GET', agent, headers: { ...(init.headers as object), 'content-length': b?.length ?? 0 } }, (res) => {
    const p: Buffer[] = []; res.on('data', (x) => p.push(x)); res.on('end', () => { const all = Buffer.concat(p); ok({ ok: res.statusCode === 200, status: res.statusCode, arrayBuffer: async () => all.buffer.slice(all.byteOffset, all.byteOffset + all.length), json: async () => JSON.parse(all.toString()) }); });
  }); r.on('error', no); if (b) r.write(b); r.end();
})) as unknown as typeof fetch;
const lead = doorAt(`http://127.0.0.1:${base}`, fetcher), second = doorAt(`http://127.0.0.1:${base + 1}`, fetcher);
const log: unknown[] = []; const at = () => Date.now() - start; const until = (t: number) => new Promise<void>((ok) => setTimeout(ok, Math.max(0, t - Date.now())));
const expo = (m: number) => -m * Math.log(1 - Math.random());
let open = 0;
const openApp = () => { open = Math.max(open, Date.now() + (1 + expo(2.5)) * MIN); log.push(['opens', at()]); if (mode === 'asks') void fetcher(`http://127.0.0.1:${base}/v1/clock`).catch(() => {}); };
const phone = new BlindClient(8, lead, second, (e) => {
  if (e.type === 'differs') log.push(['differs', at()]);
  if (e.type !== 'text') return;
  const [id, left, sent] = e.text.split('|'); log.push(['receives', at(), id, Number(sent)]);
  if (Math.random() >= 0.75 || Number(left) <= 0) return;
  setTimeout(() => { openApp(); say(id.split('.')[0], Number(left) - 1); }, (Date.now() < open ? 1 + expo(2) : 1 + expo(5)) * MIN);
});
let n = 0; const say = (c: string, left: number) => { const id = `${c}.${me}.${n++}`; log.push(['sends', at(), id]); phone.say(0, `${id}|${left}|${at()}`); };
await phone.join(); writeFileSync(`${dir}/box_${me}`, String(phone.boxes[0]));
const other = `${dir}/box_${them}`; while (!existsSync(other) || !readFileSync(other, 'utf8')) await until(Date.now() + 100);
const secret = new Uint8Array(32).fill(1 + Math.min(me, them)); const first = Math.floor(start / ROUND);
phone.talk(0, secret, me > them ? 'b' : 'a', Number(readFileSync(other, 'utf8')), first);
const DAY = 1440 * MIN, end = start + days * DAY;
const awake = (t: number) => ((t % DAY) / DAY) * 24 >= 7;
for (let i = Math.round(25 * days); i > 0; i--) { const t = Math.random() * days * DAY; if (awake(t)) setTimeout(openApp, start + t - Date.now()); }
for (let i = Math.round(2 * days); i > 0; i--) { const t = Math.random() * days * DAY; if (awake(t)) setTimeout(() => { openApp(); say(`c${me}x${i}`, Math.round(expo(5))); }, start + t - Date.now()); }
for (let r = first; (r + 2) * ROUND < end; r++) {
  const edge = (r + 1) * ROUND; await until(edge - 800);
  await phone.wake(r, () => until(edge - 500), () => until(edge + 400));
}
writeFileSync(`${dir}/log_${me}.json`, JSON.stringify(log)); process.exit(0);
