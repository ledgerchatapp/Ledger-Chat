/** TEMPORARY measurement: which Ethereum servers give the portal's old logs, and how often they refuse. Read-only. */
import fs from 'node:fs';
const pins = JSON.parse(fs.readFileSync('deployments/aztec-mainnet.json', 'utf8')).shield.pins;
const portal = pins.l1Portal;
const EVENT = '0x71591b8502d8aa9640fa219fbfb8e23ffcd2a75edbd923826ef3ef77f6da4a8b';
const TO = '0x043fcce8e29f5fa77ab087082de143870eac2f073a06cc2d5222b6d74f34dd18';
const START = 26_578_000, W = 9_000;
const hex = (n) => '0x' + n.toString(16);
const app = `https://rpc.walletconnect.org/v1/?chainId=eip155:1&projectId=${process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || '47cce4049225582027fdeeecb2868ead'}`;
let id = 0;
async function ask(url, method, params, type = 'application/json') {
  const t = Date.now();
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': type, origin: 'https://ledgerchat.org' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(20_000) });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { return { ms: Date.now() - t, http: r.status, error: 'not JSON: ' + text.slice(0, 80) }; }
    return { ms: Date.now() - t, http: r.status, cors: r.headers.get('access-control-allow-origin'), size: text.length, by: r.headers.get('x-provider') ?? r.headers.get('x-upstream') ?? undefined, ...(j.error ? { error: `${j.error.code}: ${String(j.error.message).slice(0, 140)}` } : { result: j.result }) };
  } catch (e) { return { ms: Date.now() - t, error: `${e.name}: ${e.cause?.code ?? e.message}` }; }
}
const logs = (url, from, to, mine, type) => ask(url, 'eth_getLogs', [{ address: portal, topics: mine ? [EVENT, TO] : [EVENT], fromBlock: hex(from), ...(to === undefined ? {} : { toBlock: hex(to) }) }], type);
const said = (r) => (r.error ? `${r.http ?? '-'} ${r.error}` : `ok ${Array.isArray(r.result) ? r.result.length + ' logs' : r.result}`);
const count = (list) => { const m = new Map(); for (const r of list) { const k = r.error ? said(r) : 'ok'; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([k, n]) => `${n}× ${k}`).join(' | '); };
const ms = (list) => { const s = list.map((r) => r.ms).sort((a, b) => a - b); return `median ${s[s.length >> 1]} ms, worst ${s[s.length - 1]} ms`; };

const latest = Number((await ask(app, 'eth_blockNumber', [], 'text/plain')).result);
console.log(`latest ${latest}, ${Math.ceil((latest - START) / W)} windows, portal ${portal}\n`);

console.log('## The server of the app');
const windows = []; for (let a = START; a <= latest; a += W) windows.push(a);
const all = [];
for (let round = 0; round < 3; round++) for (let i = 0; i < windows.length; i += 4) all.push(...await Promise.all(windows.slice(i, i + 4).map(async (a) => ({ a, ...(await logs(app, a, Math.min(a + W - 1, latest), true, 'text/plain')) }))));
console.log(`windows of ${W}, four at once, 3 rounds (${all.length}): ${count(all)}; ${ms(all)}`);
console.log('  providers named: ' + ([...new Set(all.map((r) => r.by).filter(Boolean))].join(', ') || 'none'));
for (const bad of all.filter((r) => r.error).slice(0, 12)) {
  const again = []; do again.push(await logs(app, bad.a, Math.min(bad.a + W - 1, latest), true, 'text/plain')); while (again[again.length - 1].error && again.length < 10);
  console.log(`  refused at ${bad.a}: asked again ${again.length} times, ${said(again[again.length - 1])}`);
}
for (const span of [latest - START, 2_000, 1_000, 500, 301, 101, 100, 50]) {
  const r = []; for (let i = 0; i < 12; i++) r.push(await logs(app, START + i * 2_000 * (span > 9_000 ? 0 : 1), span > 9_000 ? undefined : START + i * 2_000 + span - 1, true, 'text/plain'));
  console.log(`range of ${span} (12): ${count(r)}; ${ms(r)}`);
}
{ const r = []; for (let i = 0; i < 12; i++) r.push(await logs(app, latest - 300, undefined, true, 'text/plain')); console.log(`the last 300 with no end (12): ${count(r)}; ${ms(r)}`); }
{ const r = []; for (let i = 0; i < 8; i++) r.push(await logs(app, 26_550_509, 26_550_509, false, 'text/plain')); console.log(`one old block (8): ${count(r)}; logs ${r.map((x) => x.result?.length)}`); }
{ const r = []; for (let i = 0; i < 8; i++) r.push(await logs(app, START + i * W, START + (i + 1) * W - 1, false, 'text/plain')); console.log(`9,000 of everybody (8): ${count(r)}; logs ${r.map((x) => x.result?.length)}; bytes ${r.map((x) => x.size)}`); }

console.log('\n## Others');
const others = ['https://cloudflare-eth.com', 'https://ethereum-rpc.publicnode.com', 'https://rpc.mevblocker.io', 'https://eth.drpc.org', 'https://eth.merkle.io', 'https://1rpc.io/eth', 'https://eth.llamarpc.com', 'https://gateway.tenderly.co/public/mainnet', 'https://mainnet.gateway.tenderly.co', 'https://eth.blockscout.com/api/eth-rpc', 'https://eth-mainnet.public.blastapi.io', 'https://rpc.flashbots.net', 'https://eth.api.onfinality.io/public', 'https://eth.rpc.blxrbdn.com', 'https://rpc.payload.de', 'https://eth.meowrpc.com', 'https://api.zan.top/eth-mainnet', 'https://ethereum.public.blockpi.network/v1/rpc/public'];
for (const url of others) {
  const n = await ask(url, 'eth_blockNumber', []);
  if (n.error) { console.log(`${url}\n  block: ${said(n)}`); continue; }
  const pre = await fetch(url, { method: 'OPTIONS', headers: { origin: 'https://ledgerchat.org', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' }, signal: AbortSignal.timeout(10_000) }).then((r) => `${r.status} ${r.headers.get('access-control-allow-origin')} [${r.headers.get('access-control-allow-headers')}]`, (e) => e.message);
  const old = await logs(url, 26_550_509, 26_550_509, false);
  const whole = await logs(url, START, latest, false);
  const wins = []; for (let i = 0; i < 6; i++) wins.push(await logs(url, START + i * W, START + (i + 1) * W - 1, false));
  const burst = await Promise.all(windows.slice(0, 8).map((a) => logs(url, a, a + W - 1, false)));
  const tail = await logs(url, latest - 300, latest, false);
  console.log(`${url}\n  block ${Number(n.result) - latest}; reads from a page: ${n.cors} / preflight ${pre}\n  old block: ${said(old)}\n  all since START: ${said(whole)} (${whole.ms} ms, ${whole.size} bytes)\n  windows, one by one: ${count(wins)}; logs ${wins.map((x) => x.result?.length)}; ${ms(wins)}\n  eight at once: ${count(burst)}; ${ms(burst)}\n  last 300: ${said(tail)}`);
}
