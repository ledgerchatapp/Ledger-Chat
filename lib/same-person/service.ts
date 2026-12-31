/**
 * "Is it still the same person?" on this device: what it remembers (localStorage, nothing on our server), what it reads and
 * writes in a chat (hidden messages inside the encrypted conversation), and XMTP's own check of each signature.
 * The rules are in core.ts; the design, in docs/design/SAME_PERSON.md.
 */
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { runGroupSerial } from '@/lib/xmtp/groups';
import {
  CONTACTS_NEEDED, SIGNAL, acceptAll, cleanIds, close, observe, pack, remember, settle, signedText, statusOf, unpack,
  type ContactStatement, type DeviceStatement, type PassportStatement, type Person, type Statement, type Status, type World,
} from './core';
import type { PassportBlob } from './passport';
import { keepUnsettled, unsettled } from './unsettled';

export const SAME_PERSON_KEY = 'hl.same-person.v1';
/** A statement arrived, or something was decided here: whoever is on the screen looks again. */
export const SAME_PERSON_EVENT = 'hl:same-person';
/** My devices have just been looked at: for a screen that only shows what was found (Settings, Linked devices). */
export const MY_DEVICES_EVENT = 'hl:same-person:mine';
const PEOPLE_MAX = 1000;
/** Hidden messages sent at a time when a device of yours is confirmed. */
const LANES = 4;
const SHARE_MAX = 400;
/** A chat that does not answer in this time leaves its lane to the next one. What it was sending may still go out. */
const SEND_WAIT_MS = 30_000;
/** How far back a statement is looked for in a chat. */
const LOOK_BACK_NS = 45n * 86_400_000_000_000n;

/** On unless the build says otherwise (NEXT_PUBLIC_SAME_PERSON=off). */
export const samePersonOn = (v: string | undefined = process.env.NEXT_PUBLIC_SAME_PERSON): boolean => !/^(?:0|off|false)$/i.test(String(v ?? '').trim());

interface Mine {
  me?: Person;
  /** This device was new when it looked for the first time, so somebody has to speak for it. */
  fresh?: true;
  /** What has been said about my devices: by the others of mine, by contacts, by our server. */
  said: Statement[];
  /** Devices of mine I have already answered about, here. */
  answered: string[];
  /** Devices I let in from here with a signature: that was the yes (approvedIn). */
  approved?: string[];
  /** What each chat already has, so it is not sent twice. */
  sent: Record<string, string>;
  /** Not every chat has been told yet: it goes on the next time the application opens (finishTelling). */
  telling?: true;
}
interface Kept { people: Record<string, Person>; mine: Mine }
type All = Record<string, Kept>;

const low = (x: unknown) => String(x ?? '').trim().toLowerCase();
const store = (): Storage | null => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };
const readAll = (): All => { try { const j = JSON.parse(store()?.getItem(SAME_PERSON_KEY) ?? '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } };
const empty = (): Kept => ({ people: {}, mine: { said: [], answered: [], sent: {} } });
const kept = (owner: string): Kept => { const k = readAll()[low(owner)]; return { ...empty(), ...k, mine: { ...empty().mine, ...k?.mine } }; };
function change(owner: string, f: (k: Kept) => void): void {
  const all = readAll(), k = { ...empty(), ...all[low(owner)] };
  k.mine = { ...empty().mine, ...k.mine };
  f(k);
  const peers = Object.keys(k.people);
  // Too many: first the ones never written to, then the newest. Forgetting an old friend would mean trusting the next device blindly.
  const worth = (p: string) => (k.people[p].wrote ? 0 : 1e15) + k.people[p].since;
  for (const p of peers.sort((a, b) => worth(b) - worth(a)).slice(0, Math.max(0, peers.length - PEOPLE_MAX))) delete k.people[p];
  all[low(owner)] = k;
  try { store()?.setItem(SAME_PERSON_KEY, JSON.stringify(all)); } catch { /* full or blocked: the chat still shows that a device changed */ }
}
const tell = (what = SAME_PERSON_EVENT) => { try { window.dispatchEvent(new Event(what)); } catch { /* not in a page */ } };

const idOf = (client: any) => cleanIds([client?.installationId])[0] ?? '';
const inboxOf = (client: any) => low(client?.inboxId);
const sortKey = (s: Statement) => JSON.stringify(s);
const add = (said: Statement[], more: readonly Statement[]): Statement[] => { const have = new Set(said.map(sortKey)); return [...said, ...more.filter((s) => !have.has(sortKey(s)))].slice(-40); };

async function checks(client: any, s: DeviceStatement | ContactStatement): Promise<boolean> {
  try { return (await client.verifySignedWithPublicKey(signedText(s), hexToBytes(s.sig), hexToBytes(s.by))) === true; } catch { return false; }
}

/** `about`: the account the statements are about; a document speaks for one account only. */
function worldOf(client: any, owner: string, about: string, nameOf: (address: string) => string): World {
  return {
    verify: async (text, sig, by) => (await client.verifySignedWithPublicKey(text, sig, by)) === true,
    contacts: () => Object.entries(kept(owner).people).filter(([, p]) => p.wrote).map(([address, p]) => ({ inbox: p.inbox, name: nameOf(address), since: p.since, devices: Object.keys(p.known) })),
    document: (token, id) => import('./document-check').then((m) => m.checkDocument(token, id, about)).catch(() => false),
    passport: (st) => checkerOfPassports(st),
  };
}

/** Who checks passport proofs: ZKPassport's verifier on this device (passport.ts); a test puts its own. */
let checkerOfPassports: (s: PassportStatement) => Promise<string | null> = (s) => import('./passport').then((m) => m.passportOf(s)).catch(() => null);
export const usePassportChecker = (f: typeof checkerOfPassports) => { checkerOfPassports = f; };

const dmWith = async (client: any, inbox: string) => (await client?.conversations?.getDmByInboxId?.(inbox).catch(() => null)) ?? null;
async function recent(dm: any, limit = 300): Promise<any[]> {
  const sentAfterNs = BigInt(Date.now()) * 1_000_000n - LOOK_BACK_NS;
  return (await dm?.messages?.({ limit: BigInt(limit), direction: 1, sentAfterNs }).catch(() => [])) ?? [];
}
const said = (messages: any[], sender: string): Statement[] => messages.filter((m) => low(m?.senderInboxId) === sender).flatMap((m) => unpack(m?.content));

/**
 * What we can say of the other person of a chat, with their devices as XMTP lists them now. `before`: the devices the chat
 * remembered, from an earlier version. Reads the chat only when a device waits for an answer.
 */
export async function checkPeer(client: any, owner: string, peer: string, devices: { inboxId: string; ids: string[] }, nameOf: (address: string) => string, before?: { inbox: string; ids: string[] } | null, now = Date.now()): Promise<Status> {
  const inbox = low(devices.inboxId), known = kept(owner).people[low(peer)] ?? null;
  let p = observe(known, inbox, devices.ids, now, before);
  const waits = Object.keys(p.pending).length > 0, dm = await dmWith(client, inbox);
  if (dm) {
    if (waits) await Promise.resolve(dm.sync?.()).catch(() => {});
    // From this device's own copy of the chat: no network.
    const messages = await recent(dm, waits ? 300 : 60), theirs = said(messages, inbox);
    if (messages.some((m) => low(m?.senderInboxId) === inboxOf(client) && typeof m?.content === 'string' && !m.content.startsWith('__'))) p.wrote = true;
    p = remember(p, theirs);
    if (waits) p = await settle(p, devices.ids, theirs, worldOf(client, owner, peer, nameOf), now);
  } else if (Object.values(p.known).some((k) => k.how !== 'first' && k.how !== 'me')) {
    // Accepted because someone said so: a "not mine" that came later still counts.
    const chat = await dmWith(client, inbox);
    if (chat) p = await settle(p, devices.ids, said(await recent(chat), inbox), worldOf(client, owner, peer, nameOf), now);
  }
  change(owner, (k) => { k.people[low(peer)] = p; });
  return statusOf(p);
}

/** What was last worked out about a person, without the network. Null: this device does not know them yet. */
export function lastStatus(owner: string, peer: string): Status | null {
  const p = kept(owner).people[low(peer)];
  return p ? statusOf(p) : null;
}

/** "I have checked it is them." Kept here, and said to them, signed, so the contacts you share can count on it. */
export async function confirmPeer(client: any, owner: string, peer: string, share = true): Promise<Status | null> {
  const p = kept(owner).people[low(peer)];
  if (!p) return null;
  const ids = Object.keys(p.pending), at = Date.now();
  change(owner, (k) => { k.people[low(peer)] = acceptAll(p, at); });
  tell();
  if (share && ids.length) {
    const dm = await dmWith(client, p.inbox), from = inboxOf(client), by = idOf(client);
    if (dm && from && by) {
      const words = await Promise.all(ids.map((id) => sign(client, { k: 'contact' as const, inbox: p.inbox, id, from, by, at })));
      await runGroupSerial(String(dm.id), () => Promise.resolve(dm.send(pack(words)))).catch(() => {});
    }
  }
  return lastStatus(owner, peer);
}

async function sign<S extends Omit<DeviceStatement, 'sig'> | Omit<ContactStatement, 'sig'>>(client: any, s: S): Promise<S & { sig: string }> {
  return { ...s, sig: bytesToHex(await client.signWithInstallationKey(signedText(s))) };
}

/** The device XMTP names in the text a person signs to let it in: "- Grant messaging access to app\n (ID: …)". */
export const approvedIn = (text: unknown): string[] =>
  typeof text === 'string' && text.startsWith('XMTP') ? cleanIds([...text.matchAll(/Grant messaging access to app\s*\(ID: (?:0x)?([0-9a-f]{64})\)/gi)].map((m) => m[1])) : [];
/** This device signed that text (after Face ID) for another one of mine: no need to ask again. */
export function noteApproved(owner: string, text: unknown): void {
  const ids = approvedIn(text);
  if (ids.length && samePersonOn()) change(owner, (k) => { k.mine.approved = [...new Set([...(k.mine.approved ?? []), ...ids])].slice(-20); });
}

export interface MyDevices {
  /** Devices that joined my account and nobody of mine has spoken about. `refused`: I said here that it is not mine, and it is still in. */
  asks: { id: string; at: number; refused?: true }[];
  /** This device, if it is new: who has spoken for it. Null: nothing to say. */
  self: { by: 'device' | 'passport' | 'document' | 'contacts' | null; contacts: number; others: number } | null;
  /** This device has sent its contacts a proof of its passport. */
  passport: boolean;
}

let lastMine: { owner: string; mine: MyDevices } | null = null;
/** What myDevices found last, for a screen that has no client (Settings, Linked devices). */
export const myDevicesNow = (owner: string): MyDevices | null => (lastMine?.owner === low(owner) ? lastMine.mine : null);

/** My own devices, seen from this one. Throws when the network does not say which they are: that is not «there is nothing to ask». */
export const myDevices = async (client: any, owner: string, now = Date.now()): Promise<MyDevices> => (await look(client, owner, now)).mine;

/** `ids`: what is in the account now. `open`: what waits for an answer in it, or was said not to be mine. */
async function look(client: any, owner: string, now = Date.now()): Promise<{ mine: MyDevices; ids: string[]; open: Person['pending'] }> {
  const none = { mine: { asks: [], self: null, passport: false } as MyDevices, ids: [], open: {} };
  const inbox = inboxOf(client), here = idOf(client);
  if (!inbox || !here || !owner) return none;
  const state = await client.preferences?.inboxState?.(true);
  if (!state) throw new Error('NO_DEVICES');
  const list: any[] = Array.isArray(state.installations) ? state.installations : [];
  const ids = cleanIds(list.map((i) => i?.id)), others = ids.filter((i) => i !== here);
  if (!ids.includes(here)) return none;
  const k = kept(owner), first = !k.mine.me;
  let me = observe(k.mine.me ?? null, inbox, ids, now);
  // Signed out and back: what was not settled does not become mine by being there (unsettled.ts).
  if (first) for (const [id, x] of Object.entries(unsettled(owner))) if (me.known[id]) { delete me.known[id]; me.pending[id] = { at: x.at }; }
  if (first && others.length) {
    const bornNs = Number(list.find((i) => cleanIds([i?.id])[0] === here)?.clientTimestampNs ?? 0);
    if (bornNs && now - bornNs / 1e6 < 86_400_000) change(owner, (x) => { x.mine.fresh = true; });
  }
  if (me.pending[here]) { const { [here]: mine, ...rest } = me.pending; me = { ...me, pending: rest, known: { ...me.known, [here]: { how: 'me', at: mine.at } } }; }
  const spoken = () => kept(owner).mine.said.some((s) => s.id === here && s.k !== 'contact');
  if (Object.keys(me.pending).length || (kept(owner).mine.fresh && !spoken())) await catchUp(client, owner);
  // Another device of mine may have answered already: it said so in my chats.
  if (Object.keys(me.pending).length) me = await settle(me, ids, kept(owner).mine.said, worldOf(client, owner, owner, () => ''), now);
  for (const id of Object.keys(me.pending)) {
    if (me.pending[id].denied || !kept(owner).mine.approved?.includes(id)) continue;
    await answerFor(client, owner, id, true).catch(() => {});
    delete me.pending[id];
    me.known[id] = { how: 'me', at: now };
  }
  change(owner, (x) => {
    // Answered here while the chats were being read: what was read before the answer does not undo it.
    for (const [id, k] of Object.entries(x.mine.me?.known ?? {})) if (k.how === 'me' && (me.known[id] || me.pending[id])) { me.known[id] = k; delete me.pending[id]; }
    x.mine.me = me;
    x.mine.said = x.mine.said.filter((s) => ids.includes(s.id));
  });
  const mine = kept(owner).mine, before = unsettled(owner), refused = (id: string) => !!before[id]?.refused || mine.said.some((s) => s.k === 'deny' && s.id === id && s.by === here), about = mine.said.filter((s) => s.id === here);
  keepUnsettled(owner, Object.fromEntries(Object.entries(me.pending).map(([id, x]) => [id, { at: x.at, ...(refused(id) ? { refused: true as const } : {}) }])));
  const contacts = new Set(about.flatMap((s) => (s.k === 'contact' ? [s.from] : []))).size;
  const byDevice = (await Promise.all(about.map(async (s) => s.k === 'device' && s.by !== here && ids.includes(s.by) && await checks(client, s)))).includes(true);
  const found: MyDevices = {
    // One I refused and that could not be removed reads what I am sent until it is out: it is asked about again.
    asks: Object.entries(me.pending).filter(([id, x]) => refused(id) || (!x.denied && !mine.answered.includes(id))).map(([id, x]) => ({ id, at: x.at, ...(refused(id) ? { refused: true as const } : {}) })),
    self: mine.fresh && others.length ? { by: byDevice ? 'device' : about.some((s) => s.k === 'passport') ? 'passport' : about.some((s) => s.k === 'document') ? 'document' : contacts >= CONTACTS_NEEDED ? 'contacts' : null, contacts, others: others.length } : null,
    passport: about.some((s) => s.k === 'passport'),
  };
  lastMine = { owner: low(owner), mine: found };
  tell(MY_DEVICES_EVENT);
  return { mine: found, ids, open: me.pending };
}

/** Devices I said here are not mine, since the application opened: what is said of a device that is gone is not kept. */
const refusedNow = new Set<string>();
/** I said on this device that that one is not mine: nothing else is asked about it, and nothing is given to it (HistoryRequestSheet). */
export const refusedHere = (id: string): boolean => cleanIds([id]).some((i) => refusedNow.has(i));

/**
 * Whether a device that asks for my earlier messages may be offered them (lib/sync/runtime.ts). false: never, it is not in my account or
 * was said not to be mine. null: not now. What is sent to my devices reaches all of them, so one that nobody has said is mine
 * holds it for the others too. Throws like myDevices.
 */
export async function mayHaveHistory(client: any, owner: string, id: string): Promise<boolean | null> {
  if (!samePersonOn()) return true;
  const [it] = cleanIds([id]);
  if (!it || refusedHere(it)) return false;
  const { ids, open } = await look(client, owner);
  if (!ids.includes(it) || open[it]?.denied || unsettled(owner)[it]?.refused) return false;
  return Object.keys(open).length ? null : true;
}

/**
 * Yes or no, about a device that joined my account. Signed with the key of this device and told to my chats, which goes on behind:
 * with many chats, or one that never answers, the question used to stay on the screen, and the device that is not mine was not
 * removed until the last chat had been told (30 Dec 2026).
 */
export async function answerFor(client: any, owner: string, id: string, yes: boolean): Promise<void> {
  const s = await sign(client, { k: yes ? 'device' as const : 'deny' as const, inbox: inboxOf(client), id, by: idOf(client), at: Date.now() });
  change(owner, (k) => {
    k.mine.said = add(k.mine.said.filter((x) => !(x.id === id && (x.k === 'device' || x.k === 'deny') && x.by === s.by)), [s]);
    k.mine.answered = [...k.mine.answered.filter((x) => x !== id), id].slice(-60);
    if (yes && k.mine.me?.pending[id]) { delete k.mine.me.pending[id]; k.mine.me.known[id] = { how: 'me', at: s.at }; }
  });
  if (yes) refusedNow.delete(id); else refusedNow.add(id);
  const { [id]: _it, ...rest } = unsettled(owner);
  keepUnsettled(owner, yes ? rest : { ...rest, [id]: { at: s.at, refused: true } });
  tell();
  void tellAll(client, owner);
  // Out of my inbox too, so it stops receiving my messages. XMTP asks for the signature of the account.
  if (!yes) await client.revokeInstallations([hexToBytes(id)]);
}

/** What the people I talk to should know about my devices: closed, when it says who vouched. */
async function outgoing(owner: string): Promise<Statement[]> {
  const mine = kept(owner).mine.said, out: Statement[] = mine.filter((s) => s.k === 'device' || s.k === 'deny' || s.k === 'document' || s.k === 'passport');
  const words = mine.filter((s): s is ContactStatement => s.k === 'contact');
  for (const id of new Set(words.map((s) => s.id))) {
    const one = [...new Map(words.filter((s) => s.id === id).map((s) => [s.from, s])).values()];
    if (one.length >= CONTACTS_NEEDED) out.push(...await Promise.all(one.slice(-6).map(close)));
  }
  return out;
}
/** Two chats with the same mark have been told the same. What contacts say only counts once there are enough of them. */
function stamp(owner: string): string {
  const said = kept(owner).mine.said;
  const enough = (id: string) => new Set(said.flatMap((s) => (s.k === 'contact' && s.id === id ? [s.from] : []))).size >= CONTACTS_NEEDED;
  return said.filter((s) => s.k !== 'contact' || enough(s.id)).map((s) => `${s.k}:${s.id.slice(0, 16)}:${'by' in s ? s.by.slice(0, 16) : ''}`).sort().join('|');
}

/** Once per chat and per news. Opening a chat, a yes and a message that arrives can all ask at once: the first one sends and
 *  the others find it done. They used to send the same words up to five times (24 Dec 2026). */
const sharing = new Map<string, Promise<boolean>>();
export function shareIn(client: any, owner: string, dm: any): Promise<boolean> {
  const key = `${low(owner)}|${idOf(client)}|${String(dm?.id ?? '')}`;
  const run = (sharing.get(key) ?? Promise.resolve(false)).catch(() => false).then(() => shareNow(client, owner, dm));
  sharing.set(key, run);
  const done = () => { if (sharing.get(key) === run) sharing.delete(key); };
  run.then(done, done);
  return run;
}
async function shareNow(client: any, owner: string, dm: any): Promise<boolean> {
  const id = String(dm?.id ?? ''), mark = stamp(owner);
  if (!id || !mark || kept(owner).mine.sent[id] === mark) return false;
  const out = await outgoing(owner);
  if (!out.length) return false;
  await runGroupSerial(id, () => Promise.resolve(dm.send(pack(out))));
  change(owner, (k) => { k.mine.sent[id] = mark; });
  return true;
}
/** The chats that have not been told what there is to say now. Throws when they cannot be read: that is not «everybody knows». */
async function untold(client: any, owner: string): Promise<any[]> {
  const mark = stamp(owner);
  if (!mark) return [];
  const dms: any[] = ((await client.conversations?.listDms?.()) ?? []).slice(0, SHARE_MAX), { sent } = kept(owner).mine;
  return dms.filter((d) => sent[String(d?.id ?? '')] !== mark);
}
export async function shareAll(client: any, owner: string): Promise<number> {
  const dms = await untold(client, owner).catch((): any[] => []);
  let next = 0, sent = 0;
  await Promise.all(Array.from({ length: Math.min(LANES, dms.length) }, async () => {
    while (next < dms.length) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<boolean>((go) => { timer = setTimeout(() => go(false), SEND_WAIT_MS); });
      if (await Promise.race([shareIn(client, owner, dms[next++]).catch(() => false), late])) sent++;
      clearTimeout(timer);
    }
  }));
  return sent;
}
/** News of mine for everybody. If the application closes half way, or a chat does not answer, the rest are told the next time. */
async function tellAll(client: any, owner: string): Promise<void> {
  change(owner, (k) => { k.mine.telling = true; });
  try {
    await shareAll(client, owner);
    if (!(await untold(client, owner)).length) change(owner, (k) => { delete k.mine.telling; });
  } catch { /* the next time */ }
}
/** The application opens: whoever was left without the last news gets it now. */
export const finishTelling = async (client: any, owner: string): Promise<void> => { if (kept(owner).mine.telling) await tellAll(client, owner); };
/** Opening a chat gives them what they do not have yet. */
export async function shareWith(client: any, owner: string, inbox: string): Promise<void> {
  if (!kept(owner).mine.said.length) return;
  const dm = await dmWith(client, inbox);
  if (dm) await shareIn(client, owner, dm).catch(() => {});
}

/** The client of the chat that is open, for screens that have none (Settings, Linked devices). */
let current: { client: any; owner: string } | null = null;
export const setCurrent = (client: any, owner: string) => { current = client && owner ? { client, owner: low(owner) } : null; };
export const currentIds = (): { inbox: string; id: string } | null => (current ? { inbox: inboxOf(current.client), id: idOf(current.client) } : null);

/** A proof of my passport for this device (passport.ts): stored encrypted once, and its pointer told to every chat. */
export async function linkPassport(blob: PassportBlob, store?: (b: PassportBlob) => Promise<PassportStatement['att']>): Promise<void> {
  if (!current) throw new Error('NO_CHAT');
  const { client, owner } = current, inbox = inboxOf(client), id = idOf(client);
  if (!inbox || !id) throw new Error('NO_CHAT');
  const att = await (store ?? (await import('./passport')).storeProof)(blob);
  const st: PassportStatement = { k: 'passport', inbox, id, att };
  change(owner, (k) => { k.mine.said = add(k.mine.said.filter((x) => !(x.k === 'passport' && x.id === id)), [st]); });
  tell();
  void tellAll(client, owner);
}

/** This device was opened with the document of the account a moment ago: our server says so, and the contacts are told. */
export async function askDocument(client: any, owner: string): Promise<void> {
  const id = idOf(client), token = id ? await (await import('./document-check')).exchangeTicket(id) : null;
  if (!token) return;
  change(owner, (k) => { k.mine.said = add(k.mine.said, [{ k: 'document', id, token }]); });
  tell();
  void tellAll(client, owner);
}

/** What a hidden message says of my devices: my own devices, or a contact in their own name. With its signature checked. */
async function aboutMe(client: any, senderInbox: unknown, content: unknown): Promise<Statement[]> {
  const sender = low(senderInbox), me = inboxOf(client), good: Statement[] = [];
  for (const s of unpack(content)) {
    if ((s.k !== 'contact' && s.k !== 'device' && s.k !== 'deny') || s.inbox !== me) continue;
    if (s.k === 'contact' ? s.from !== sender || sender === me : sender !== me) continue;
    if (await checks(client, s)) good.push(s);
  }
  return good;
}

/** What my own devices have said and this one has already heard: they say it once in every chat, and the stream brings them all. */
const heardOfMine = new Set<string>();
/** A hidden message arrived. What it says of my devices is kept, to show it to others; the rest is read when needed. */
export async function hear(client: any, owner: string, senderInbox: unknown, content: unknown): Promise<void> {
  if (typeof content !== 'string' || !content.startsWith(SIGNAL)) return;
  const from = low(senderInbox), key = from && from === inboxOf(client) ? `${idOf(client)}|${content}` : '';
  // One yes with four hundred chats was four hundred looks at the devices, each with a question to the network (30 Dec 2026).
  if (key && heardOfMine.has(key)) return;
  if (heardOfMine.size > 50) heardOfMine.clear();
  if (key) heardOfMine.add(key);
  // A contact's proof of their own passport, from one of their devices I know: remembered, checked only if one day it matters.
  const proofs = unpack(content).filter((s): s is PassportStatement => s.k === 'passport' && s.inbox === from && from !== inboxOf(client));
  if (proofs.length) change(owner, (k) => { for (const [a, p] of Object.entries(k.people)) if (p.inbox === from) k.people[a] = remember(p, proofs); });
  const good = await aboutMe(client, senderInbox, content);
  if (!good.length) heardOfMine.delete(key); // it could not be checked: the copy in the next chat may be
  if (good.length) change(owner, (k) => { k.mine.said = add(k.mine.said, good); });
  tell();
  if (good.some((s) => s.k === 'contact')) await shareAll(client, owner).catch(() => {});
}

/** The same, for what was said while the application was closed. */
async function catchUp(client: any, owner: string): Promise<void> {
  const dms: any[] = ((await client.conversations?.listDms?.().catch(() => [])) ?? []).slice(0, 60), had = stamp(owner), good: Statement[] = [];
  for (const d of dms) for (const m of await recent(d, 100)) if (typeof m?.content === 'string' && m.content.startsWith(SIGNAL)) good.push(...await aboutMe(client, m.senderInboxId, m.content));
  if (!good.length) return;
  change(owner, (k) => { k.mine.said = add(k.mine.said, good); });
  if (stamp(owner) !== had) void shareAll(client, owner).catch(() => {});
}
