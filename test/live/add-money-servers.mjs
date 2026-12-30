/** TEMPORARY measurement: which Ethereum servers give the portal's old logs, and how often they refuse. Read-only. */
import fs from 'node:fs';
fs.writeFileSync('/tmp/fee.json', JSON.stringify({ portal: '0x534361be805CA30Bdb6404eC5E6cDAFFB3E9f3b3' }));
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
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': type, origin: 'https://ledgerchat.org' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(8_000) });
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


const FEE = JSON.parse(fs.readFileSync('/tmp/fee.json', 'utf8')).portal;
const raw = (url, address, from, to, topics) => ask(url, 'eth_getLogs', [{ address, ...(topics ? { topics } : {}), fromBlock: hex(from), toBlock: hex(to) }], url === app ? 'text/plain' : undefined);
console.log('## Oldest known logs, from the server of the app');
for (const [name, address] of [['shield', portal], ['fee juice', FEE]]) {
  const per = [];
  for (let a = 26_325_000; a < latest; a += W) { const r = await raw(app, address, a, Math.min(a + W - 1, latest)); per.push(r.error ? said(r) : r.result.length); if (r.result?.length && per.filter((x) => x > 0).length === 1) console.log(`${name} ${address} first: block ${Number(r.result[0].blockNumber)} topic ${r.result[0].topics[0]} tx ${r.result[0].transactionHash}`); }
  console.log(`${name}, logs in each ${W}: ${per.join(' ')}`);
}
const cand = [['https://rpc.flashbots.net', 2000], ['https://rpc.mevblocker.io', 9000], ['https://gateway.tenderly.co/public/mainnet', 1000], ['https://gateway.tenderly.co/public/mainnet', 100], ['https://0xrpc.io/eth', 9000], ['https://eth1.lava.build', 9000], ['https://ethereum.rpc.thirdweb.com', 1000], ['https://1.rpc.thirdweb.com', 1000], ['https://rpc.eth.gateway.fm', 9000], ['https://ethereum-mainnet.gateway.tatum.io', 9000], ['https://public-eth.nownodes.io', 9000], ['https://eth.blockrazor.xyz', 9000], ['https://ethereum.public.blockpi.network/v1/rpc/public', 5000], ['https://ethereum-json-rpc.stakely.io', 9000], ['https://rpc.sentio.xyz/mainnet', 9000]];

console.log('\n## Spares, asked for the deposits of everybody');
async function one([url, span]) {
  const stop = Date.now() + 100_000;
  const n = await ask(url, 'eth_blockNumber', []);
  if (n.error) return `${url}: ${said(n)}`;
  const head = Number((await ask(app, 'eth_blockNumber', [], 'text/plain')).result) - Number(n.result);
  const old = await raw(url, portal, 26_528_598, 26_528_598);
  const first = await raw(url, FEE, START, START + span - 1);
  if (first.error && !/429|Timeout/.test(said(first))) return `${url} by ${span}: old ${said(old)}; ${said(first)}`;
  const list = []; for (let i = 0; i < 60 && Date.now() < stop; i += 4) list.push(...await Promise.all([0, 1, 2, 3].map((k) => { const a = START + ((i + k) * span) % 150_000; return raw(url, portal, a, a + span - 1); })));
  const fee = []; for (let i = 0; i < 8 && Date.now() < stop; i++) fee.push(await raw(url, FEE, START + i * span, START + (i + 1) * span - 1));
  return `${url} by ${span}: ${head} blocks behind, reads from a page ${n.cors}, old ${said(old)} (${old.ms} ms)\n  ${list.length} windows, four at once: ${count(list)}; ${ms(list)}\n  fee juice, ${fee.length} windows: ${count(fee)}; logs ${fee.map((x) => x.result?.length)}; bytes ${fee.map((x) => x.size)}`;
}
for (let i = 0; i < cand.length; i += 5) for (const line of await Promise.all(cand.slice(i, i + 5).map((c) => one(c).catch((e) => `${c[0]}: ${e.message}`)))) console.log(line);
