/**
 * Attacks W16, W17 and W22 of docs/wire/ATAQUES.md, over our own engine: real people, the real service, and the functions of the chat as
 * they are. The other nineteen are in engine/crates/wire-sim. Whoever attacks here is a person who may write to you and has a program of
 * their own: they can send any text at all, and cannot sign for somebody else.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import {
  BINDING_SCHEME_V2, bindingStatement, memoryPeerBindingStore, recordPeerAnnouncement, sdkBindingCrypto, valueBindingContext, verifiedAnnouncementFor, verifiedPeerBinding,
  type BindingCrypto,
} from '@/lib/aztec/peer-binding';
import { mayEdit, mayRevoke, sentAtMs } from '@/lib/chat/message-authority';
import { buildPaymentRequest, parsePaymentRequest } from '@/lib/payments/payment-message';
import { wireClient } from '@/lib/wire/client';
import { holdToken, Refused } from '@/lib/wire/held-token';
import { comeIn, Runner } from '@/lib/wire/runner';
import { built, NativeCore, Server } from './native';

const h = vi.hoisted(() => ({ open: null as any }));
vi.mock('@/lib/wire/open', () => ({ openWire: (...a: unknown[]) => h.open(...a), makeRoom: async () => 0 }));

let server: Server;
const ends: (() => void)[] = [];
interface Person { address: string; inbox: string; client: any; chat: typeof import('@/lib/xmtp/client'); runner: Runner }

async function person(token: () => Promise<string> = async () => 't'): Promise<Person> {
  const wallet = privateKeyToAccount(generatePrivateKey());
  let runner!: Runner;
  h.open = async (signer: any) => {
    const sign = async (t: string) => signer.signMessage(t);
    const core = await NativeCore.open(await signer.getAddress());
    runner = new Runner({ core, connect: server.connect, token, sign });
    runner.start();
    await comeIn(runner);
    const client = await wireClient({ link: runner, sign });
    ends.push(() => { client.close(); core.end(); });
    return client;
  };
  vi.resetModules();
  const chat = await import('@/lib/xmtp/client');
  const client: any = await chat.getXMTPClient({ getAddress: async () => wallet.address, signMessage: async (m) => wallet.signMessage({ message: m as string }) });
  return { address: wallet.address.toLowerCase(), inbox: client.inboxId, client, chat, runner };
}
async function soon<T>(look: () => Promise<T>, good: (v: T) => boolean, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await look();
    if (good(v) || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
}
const say = (from: Person, to: Person, text: string) => from.chat.sendMessage(from.client, to.address, text, from.address);
const read = (who: Person, other: Person, atLeast: number): Promise<any[]> => soon(() => who.chat.getMessages(who.client, other.address), (m) => m.length >= atLeast);
/** What the three paths of the chat do with an edit: split it, find what it names, and ask who may. */
function edited(all: any[], id: string): string {
  let content = String(all.find((m) => m.id === id).content);
  for (const m of all) {
    if (typeof m.content !== 'string' || !m.content.startsWith('__EDIT__')) continue;
    const [target, ...rest] = m.content.replace('__EDIT__', '').split('__::');
    const next = rest.join('__::');
    if (target === id && mayEdit({ ...all.find((x) => x.id === id), content }, m.senderInboxId, sentAtMs(m.sentAtNs) ?? Date.now(), next)) content = next;
  }
  return content;
}

describe.skipIf(!built)('attacks from outside, over our own engine', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_WIRE', 'on');
    vi.stubEnv('NEXT_PUBLIC_WIRE_URL', 'wss://wire.example');
    server = new Server();
  });
  afterAll(() => { ends.forEach((f) => f()); server.end(); vi.unstubAllEnvs(); });

  it('W16: nobody edits or deletes what another person wrote, and words are only edited into words', async () => {
    const [ana, eve] = [await person(), await person()];
    const token = { symbol: 'cUSDC', address: `0x${'1'.repeat(64)}` };
    const request = (whole: bigint) => buildPaymentRequest({ network: 'mainnet', token, amount: whole * 1_000_000n, validForMs: 3_600_000, id: 'req-00000001' });

    const mine = await say(ana, eve, 'we said 10');
    await read(eve, ana, 1);
    const asked = await say(eve, ana, request(10n));
    const hello = await say(eve, ana, 'hello');
    await say(eve, ana, `__EDIT__${mine}__::we said 100`);
    await say(eve, ana, `__REVOKE__${mine}`);
    await say(eve, ana, `__EDIT__${asked}__::${request(100n)}`);
    for (const machine of [request(100n), '__CALL_OFFER__:video', '{"type":"hl.pq_session","v":1}', '__REVOKED__', `__REPLY__x__::${request(100n)}`]) await say(eve, ana, `__EDIT__${hello}__::${machine}`);
    await say(eve, ana, `__EDIT__${hello}__::hello, Ana`);

    const all = await read(ana, eve, 12);
    expect(all).toHaveLength(12);
    // The engine says who wrote each one, whatever the text says.
    expect(new Set(all.map((m) => m.senderInboxId))).toEqual(new Set([ana.inbox, eve.inbox]));
    expect(edited(all, mine)).toBe('we said 10');
    const revoke = all.find((m) => m.content === `__REVOKE__${mine}`);
    expect(mayRevoke(all.find((m) => m.id === mine), revoke.senderInboxId)).toBe(false);
    expect(parsePaymentRequest(edited(all, asked))?.amount).toBe('10000000');
    expect(edited(all, hello)).toBe('hello, Ana');
  }, 60_000);

  it('W16: ordinary words that look like those of the network arrive, live and in the history', async () => {
    const [ana, ben] = [await person(), await person()];
    const words = ['the old Telegram group is inactive', 'I moved from Cursor to another editor', 'our API returns addedInboxes and sequence_id', 'groupUpdated is a key of the SDK'];
    const heard: string[] = [];
    const stop = new AbortController();
    void (async () => { for await (const m of ana.chat.streamMessages(ana.client, stop.signal)) heard.push(String((m as any).content)); })();
    await new Promise((r) => setTimeout(r, 100));
    for (const w of words) await say(ben, ana, w);
    await soon(async () => heard.length, (n) => n === words.length, 5_000);
    stop.abort();
    expect(heard).toEqual(words);
    expect((await read(ana, ben, words.length)).map((m) => m.content)).toEqual(words);
  }, 60_000);

  it('W17: a proof of an Aztec address counts only from its owner, for its reader and on its network', async () => {
    const [ana, ben, eve] = [await person(), await person(), await person()];
    const NET = 'aztec:1:679261766';
    const net = valueBindingContext(NET, 'mainnet');
    const [bn, schnorr, keys] = (await Promise.all([import('@aztec-labs/foundation/curves/bn254'), import('@aztec-labs/foundation/crypto/schnorr'), import('@aztec-labs/aztec.js/keys')])) as any[];
    const crypto: BindingCrypto = await sdkBindingCrypto();
    // An account made as the wallet makes it (lib/aztec/wallet/client.ts), and what it says of itself.
    const signing = bn.Fq.random(), salt = bn.Fr.random().toString(), publicKeys = (await keys.deriveKeys(bn.Fr.random())).publicKeys.toString();
    const pk = await new schnorr.Schnorr().computePublicKey(signing);
    const signingPublicKey = { x: pk.x.toString(), y: pk.y.toString() };
    const address = (await crypto.accountAddress({ signingPublicKey, salt, publicKeys })).toLowerCase();
    const proof = async (from: string, to: string, network: string) => verifiedAnnouncementFor(address, {
      scheme: BINDING_SCHEME_V2, network, signingPublicKey, salt, publicKeys, signerInboxId: from, recipientInboxId: to,
      signature: (await new schnorr.Schnorr().constructSignature(bn.Fr.fromHexString(await crypto.messageField(bindingStatement(address, from, to, network))), signing)).toString(),
    } as any);

    const forAna = await proof(ben.inbox, ana.inbox, NET), forEve = await proof(ben.inbox, eve.inbox, NET), other = await proof(ben.inbox, ana.inbox, 'aztec:11155111:1');
    // Eve sends to Ana, as her own, everything of Ben's that she could have: what he told Ana, what he told her, and both with her name on them.
    const stolen = [forAna, forEve, forAna.replaceAll(ben.inbox, eve.inbox), forEve.replaceAll(ben.inbox, eve.inbox).replaceAll(`"recipientInboxId":"${eve.inbox}"`, `"recipientInboxId":"${ana.inbox}"`)];
    for (const s of stolen) await say(eve, ana, s);
    const take = async (store: ReturnType<typeof memoryPeerBindingStore>, m: any, peer: Person) => recordPeerAnnouncement(store, { senderInboxId: m.senderInboxId, peerInboxId: peer.inbox, body: m.content, selfInboxId: ana.inbox }, crypto, net);
    const store = memoryPeerBindingStore();
    const fromEve = await read(ana, eve, stolen.length);
    expect(fromEve).toHaveLength(stolen.length);
    for (const m of fromEve) expect(await take(store, m, eve)).toMatchObject({ status: 'rejected' });
    // Nor by saying that it came in the chat with Ben: who wrote it is what the engine says.
    for (const m of fromEve) expect(await take(store, m, ben)).toMatchObject({ status: 'ignored' });
    expect((await verifiedPeerBinding(store, eve.inbox, ana.inbox, crypto, net)).verified).toBe(false);
    expect((await verifiedPeerBinding(store, ben.inbox, ana.inbox, crypto, net)).verified).toBe(false);

    // From Ben: the one of another network does not count, and his own does.
    await say(ben, ana, other);
    await say(ben, ana, forAna);
    const [wrong, right] = await read(ana, ben, 2);
    expect(await take(store, wrong, ben)).toMatchObject({ status: 'rejected' });
    expect(await take(store, right, ben)).toMatchObject({ status: 'pinned', address, verified: true });
    expect(await verifiedPeerBinding(store, ben.inbox, ana.inbox, crypto, net)).toMatchObject({ address, verified: true });
  }, 120_000);

  it('W22: with the web app down the chat goes on, also after losing the connection, for as long as the permission lasts', async () => {
    let web: 'up' | 'down' | 'no' = 'up', clock = Date.now(), given = 0;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const token = () => holdToken(async () => {
      if (web === 'no') throw new Refused('no token: 401');
      if (web === 'down') throw new TypeError('fetch failed');
      // Its dates are those of a server whose clock is a year ahead of this one.
      const iat = Math.floor(clock / 1000) + 31_536_000;
      return `${b64({ alg: 'ES256' })}.${b64({ iat, exp: iat + 600, n: ++given })}.x`;
    }, () => clock);
    const [ana, ben] = [await person(token()), await person(token())];
    const on = (p: Person, want: boolean, ms?: number) => soon(async () => (await p.runner.call('me', {})).on, (v) => v === want, ms);
    const back = async (ms?: number) => { ana.runner.nudge(); ben.runner.nudge(); return Promise.all([on(ana, true, ms), on(ben, true, ms)]); };
    const seen = async (n: number) => (await read(ben, ana, n)).map((m) => m.content);
    await say(ana, ben, 'before');

    web = 'down';
    await say(ana, ben, 'with the web app down');
    expect(await seen(2)).toEqual(['before', 'with the web app down']);

    // Every phone changes its network at once.
    const asked = given;
    server.cut();
    await Promise.all([on(ana, false), on(ben, false)]);
    expect(await back()).toEqual([true, true]);
    expect(given).toBe(asked);
    await say(ana, ben, 'from another network');
    expect(await seen(3)).toEqual(['before', 'with the web app down', 'from another network']);

    // Ten minutes later nobody comes in with an old permission, and what is written waits.
    clock += 600_000;
    server.cut();
    await Promise.all([on(ana, false), on(ben, false)]);
    expect(await back(1_500)).toEqual([false, false]);
    await say(ana, ben, 'waits').catch(() => {});

    // The web app is back: it goes out once.
    web = 'up';
    expect(await back()).toEqual([true, true]);
    expect(await seen(4)).toEqual(['before', 'with the web app down', 'from another network', 'waits']);
    await new Promise((r) => setTimeout(r, 300));
    expect(await seen(4)).toHaveLength(4);

    // A "no" is obeyed at once, with nine good minutes still in hand, and it is not forgotten when the web app goes down after it.
    web = 'no';
    server.cut();
    await Promise.all([on(ana, false), on(ben, false)]);
    expect(await back(1_000)).toEqual([false, false]);
    web = 'down';
    expect(await back(1_000)).toEqual([false, false]);
  }, 90_000);
});
