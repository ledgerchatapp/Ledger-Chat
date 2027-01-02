/** What runs in the page: lib/wire as the app loads it, with a wallet made of a key that the test gives. */
import { privateKeyToAccount } from 'viem/accounts';
import type { ChatClient, ChatDm } from '@/lib/xmtp/contract';
import { oldCopy } from '@/lib/wire/import/old-files';
import { openWire } from '@/lib/wire/open';
import { filesOpen } from '@/lib/system/deviceChecks';

let client: ChatClient;
let signed = 0;
const heard: string[] = [];
const dmWith = async (address: string): Promise<ChatDm> => client.conversations.newDmWithIdentifier({ identifier: address, identifierKind: 'Ethereum' });

const ask = (worker: string, m: object) => new Promise<string>((resolve, reject) => {
  const w = new Worker(worker);
  w.onmessage = (e) => { w.terminate(); resolve(e.data); };
  w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
  w.postMessage(m);
});

const api = {
  /** Whether the app would say that this window keeps nothing (lib/system/deviceChecks.ts). */
  filesOpen: () => filesOpen(),
  async open(key: `0x${string}`, generation = 0) {
    const wallet = privateKeyToAccount(key);
    const from = performance.now();
    client = await openWire(
      { getAddress: async () => wallet.address, signMessage: async (t) => { signed++; return wallet.signMessage({ message: t }); } },
      // As on ledgerchat.org: the app brings the key of the log of accounts. This is the one of the service of the tests (LOG_KEY in ../native.ts).
      { url: `ws://${location.host}/wire`, log: '197f6b23e16c8532c6abc838facd5ea789be0c76b2920334039bfa8b3d368d61' },
      { generation, report: (code, e) => console.log('report', code, String(e)) },
    );
    const stream = await client.conversations.streamAllMessages();
    void (async () => { for await (const m of stream) heard.push(String(m.content)); })();
    return { address: wallet.address, device: client.installationId, signed, ms: Math.round(performance.now() - from) };
  },
  async send(to: string, texts: string[]) {
    const dm = await dmWith(to);
    const from = performance.now();
    for (const t of texts) await dm.send(t);
    return Math.round((performance.now() - from) / texts.length);
  },
  /** Only written: the page may go before they leave. */
  async write(to: string, texts: string[]) {
    const dm = await dmWith(to);
    await Promise.all(texts.map((t) => dm.sendOptimistic(t)));
  },
  async texts(peer: string) {
    const dm = (await client.conversations.listDms()).length ? await client.conversations.getDmByIdentifier({ identifier: peer, identifierKind: 'Ethereum' }) : undefined;
    return (await dm?.messages() ?? []).map((m) => String(m.content));
  },
  heard: async () => heard,
  /** Until this device is in all its conversations. What is said before that is not for it: it did not have its keys. */
  settled: async () => { await client.conversations.sync(); },
  /** The files of the old SDK in this browser, as it keeps them, and one digest of them all. */
  leaveOld: (name: string) => ask('/old-files.js', { put: name }),
  oldDigest: () => ask('/old-files.js', {}),
  /** What the button of the settings does (components/chat/settings/OldMessagesCopy.tsx). */
  async deleteOld() {
    const copy = await oldCopy(await (client as unknown as { oldMark(): Promise<string> }).oldMark());
    await copy?.delete();
    return copy?.bytes ?? 0;
  },
  /** What there is of the old network, once it stops growing. */
  async old() {
    const all = await client.conversations.list({ consentStates: [0, 1, 2] });
    const messages = (await Promise.all(all.map((c) => c.messages()))).flat();
    return { conversations: all.length, messages: messages.length, names: messages.map((m) => m.id).sort() };
  },
  inside: async (peer: string) => !!(await (await client.conversations.getDmByIdentifier({ identifier: peer, identifierKind: 'Ethereum' }))?.members())?.some((m) => m.installationIds.includes(client.installationId)),
  close: async () => { client.close(); },
  /** Every private file of the page, looking for what was written. */
  async files(phrase: string) {
    const seen = { files: 0, bytes: 0, withThePhrase: 0, likeSqlite: 0 };
    const walk = async (dir: any): Promise<void> => {
      for await (const [, h] of dir.entries()) {
        if (h.kind === 'directory') { await walk(h); continue; }
        const text = new TextDecoder('latin1').decode(await (await h.getFile()).arrayBuffer());
        seen.files++;
        seen.bytes += text.length;
        if (text.includes(phrase)) seen.withThePhrase++;
        if (text.includes('SQLite format 3')) seen.likeSqlite++;
      }
    };
    await walk(await navigator.storage.getDirectory());
    return seen;
  },
  /** Whether the key that wraps the one of the database can be taken out of the browser. */
  async key() {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('wire-keys'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const all = await new Promise<any[]>((resolve, reject) => { const r = db.transaction('keys').objectStore('keys').getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    db.close();
    const out = await Promise.all(all.map((k) => crypto.subtle.exportKey('raw', k.wrap).then(() => true, () => false)));
    return { kept: all.length, canBeTakenOut: out.some(Boolean) };
  },
  async loseTheKey() {
    await new Promise<void>((resolve, reject) => { const r = indexedDB.deleteDatabase('wire-keys'); r.onsuccess = () => resolve(); r.onerror = () => reject(r.error); });
  },
};
export type Api = typeof api;
(window as unknown as { api: Api }).api = api;
