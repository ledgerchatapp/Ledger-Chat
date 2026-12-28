#!/usr/bin/env node
/**
 * Somebody who joins an encrypted community writes at once, with nobody inside open (28 Dec 2026, lib/communities/door.ts).
 * The app's own community code (lib/communities) and the SDK it ships, in a real browser, on the miniature network of
 * scripts/xmtp/lab. Each person is a browser profile of their own; "closed" means that the page does not exist.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/xmtp/community-door.mjs
 *
 * The server of communities is played here, with its rules: who is a member and which group a channel has. It does not cover the
 * screen (test/unit/communities/reader-waiting.dom.test.ts does), real phones, or the network of XMTP Labs.
 */
import { app, start } from './lab/app.mjs';
import { startLab, versions } from './lab/browser.mjs';

const CHAT = `
import { getXMTPClient } from './lib/xmtp/client.ts';
import * as mls from './lib/communities/mls.ts';
import * as door from './lib/communities/door.ts';
import { postThroughDoor } from './lib/communities/door-send.ts';
import { absorbHistory } from './lib/communities/mls-history-backfill.ts';
import { resolveGroupForClient, sendGroupMessage } from './lib/xmtp/groups.ts';
let client, me;
const f = async (url, init = {}) => { const r = await window.server(me, String(url), init.method ?? 'GET', init.body ?? null); return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } }); };
const community = async (id) => { const c = (await (await f('/api/chat/communities/' + id)).json()).community; door.noteChannels(c); return c; };
const wrong = (e) => 'NOT SENT: ' + (e?.message ?? e);
const chat = {
  async open(a) { me = a; client = await getXMTPClient(wallet(a)); return client.inboxId; },
  create: (name) => mls.createCommunityGroup(client, name),
  inside: async (gid) => !!(await resolveGroupForClient(client, gid)),
  post: (gid, t) => mls.postToGroup(client, gid, t).then(() => 'sent', wrong),
  door: async (cid, t) => { const c = await community(cid); return postThroughDoor(client, c, c.channels[0].id, me, t).then((id) => (id ? 'sent' : 'no id'), wrong); },
  /** What the screen shows (CommunityReader): the channel, the doors, and what others handed over. */
  async read(cid) {
    const c = await community(cid), gid = c.channels[0].xmtpGroupId;
    const inside = !!(await resolveGroupForClient(client, gid));
    const doors = await door.readDoors(client, gid, { sync: true });
    const native = inside ? await mls.readGroupPosts(client, gid) : [];
    const list = inside ? (await absorbHistory({ wallet: me, communityId: cid, groupId: gid, selfInbox: client.inboxId }, native, undefined, doors)).history : doors;
    return list.filter((m) => !m.content.startsWith('__')).map((m) => m.content);
  },
  welcome: (cid) => mls.syncCommunitiesMlsMembership(client, me, f, 0, true, new Set([cid])).then(() => true),
  doors: async (cid) => (await door.doorsHere(client, cid, 'ch1')).length,
  atDoor: async (cid, inbox) => { for (const g of await door.doorsHere(client, cid, 'ch1')) { await g.sync(); if ((await door.makerOf(g, await community(cid)))?.inbox === inbox) return (await g.members()).flatMap((m) => m.accountIdentifiers.map((i) => i.identifier.toLowerCase())); } return null; },
  /** Somebody at another person's door tries to write in it, to bring a stranger in, and to change its name. */
  async meddle(cid, stranger) {
    const g = (await door.doorsHere(client, cid, 'ch1'))[0], out = [];
    out.push(await sendGroupMessage(client, g.id, door.wrapDoorPost(cid, 'ch1', 'soy otro')).then(() => 'wrote', () => 'no'));
    out.push(await g.addMembersByIdentifiers([{ identifier: stranger, identifierKind: 'Ethereum' }]).then(() => 'brought in', () => 'no'));
    out.push(await g.updateName('otra cosa').then(() => 'renamed', () => 'no'));
    return out;
  },
  /** A group that looks like a door, made by somebody who is not a member. */
  async fake(cid, victim) {
    const { createSecureGroup } = await import('./lib/xmtp/groups.ts');
    const id = await createSecureGroup(client, [victim], door.doorName(cid, 'ch1'), 'hl.community.v1', { adminOnly: true });
    return sendGroupMessage(client, id, door.wrapDoorPost(cid, 'ch1', 'soy un intruso')).then(() => 'sent', wrong);
  },
  /** What the list of chats would show: groups that no rule keeps out. */
  async chats() { const { isCommunityGroup } = await import('./lib/communities/group-marker.ts'); await client.conversations.syncAll([0, 1]); return (await client.conversations.listGroups()).filter((g) => !isCommunityGroup(g)).length; },
};`;

const code = await app(CHAT, '...chat');
const lab = await startLab();
let failed = 0;
const check = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : more); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const has = (list, ...t) => t.every((x) => list.filter((y) => y === x).length === 1);

const db = new Map();
const server = (me, url, method, body) => {
  if (url.startsWith('/api/chat/communities/welcome-queue')) return { status: 200, body: { ok: true } };
  const c = db.get(url.match(/^\/api\/chat\/communities\/([^/?]+)$/)?.[1]);
  if (!c || !c.members.some((m) => m.walletAddress === me)) return { status: 404, body: {} };
  return { status: 200, body: { community: { ...c, isMember: true } } };
};
const enter = async (p) => { await p.reload(); await p.page.exposeFunction('server', server); await start(p.page, code); return p.run((a) => app.open(a), p.address); };
const shut = async (p) => { await p.page.close(); };
const join = (p, role = 'MEMBER') => db.get('c1').members.push({ walletAddress: p.address, role });

try {
  console.log(`SDK ${versions.old}, ${lab.name}`);
  const owner = await lab.person(), ana = await lab.person(), leo = await lab.person(), eva = await lab.person(), nobody = await lab.person();
  await enter(owner);
  const gid = await owner.run((n) => app.create(n), 'Sacalaz');
  db.set('c1', { id: 'c1', name: 'Sacalaz', communityMls: true, ownerAddress: owner.address, channels: [{ id: 'ch1', name: 'general', xmtpGroupId: gid }], members: [{ walletAddress: owner.address, role: 'ADMIN' }] });
  await owner.run((g) => app.post(g, 'bienvenidos'), gid);
  await shut(owner);

  // 1. The report: the owner's app is closed, and somebody joins.
  const anaInbox = await enter(ana); join(ana);
  check('Ana is outside the channel, with nobody open', !(await ana.run((g) => app.inside(g), gid)));
  let r = await ana.run(() => app.door('c1', 'alo'));
  check('and what she writes goes out at once', r === 'sent', r);
  check('she sees it', same(await ana.run(() => app.read('c1')), ['alo']));
  r = await ana.run(() => app.door('c1', 'hay alguien'));
  check('the second one uses the same door', r === 'sent' && (await ana.run(() => app.doors('c1'))) === 1, r);

  // 2. Two people outside talk to each other.
  await enter(leo); join(leo);
  await leo.run(() => app.door('c1', 'soy leo'));
  await ana.run(() => app.door('c1', 'hola leo'));
  check('Leo joins too: with nobody inside, both read each other from then on', has(await leo.run(() => app.read('c1')), 'soy leo', 'hola leo') && has(await ana.run(() => app.read('c1')), 'alo', 'hay alguien', 'soy leo', 'hola leo'), JSON.stringify([await leo.run(() => app.read('c1')), await ana.run(() => app.read('c1'))]));
  await shut(ana);

  // 3. What each one may do at somebody else's door.
  const tried = await leo.run((s) => app.meddle('c1', s), nobody.address).catch((e) => [String(e)]);
  await enter(nobody);
  check('at the door of another: nobody brings strangers in or renames it', tried[1] === 'no' && tried[2] === 'no', JSON.stringify(tried));
  r = await nobody.run((v) => app.fake('c1', v), owner.address);

  // 4. The owner opens the app, with everybody else closed.
  await shut(leo);
  await enter(owner);
  let seen = await owner.run(() => app.read('c1'));
  check('the owner opens the app and reads all of it, once and in order', same(seen, ['bienvenidos', 'alo', 'hay alguien', 'soy leo', 'hola leo']), JSON.stringify(seen));
  check('nothing written by somebody else at a door, nor at the door of a stranger', !seen.includes('soy otro') && !seen.includes('soy un intruso'), JSON.stringify([seen, tried, r]));
  check('no door in the list of chats', (await owner.run(() => app.chats())) === 0);
  await owner.run(() => app.welcome('c1'));
  await new Promise((ok) => setTimeout(ok, 1500)); // the earlier posts are handed over just after letting them in
  await shut(owner);

  // 5. Ana comes back: she is in, with what came before.
  await enter(ana);
  check('Ana comes back and is in the channel', await ana.run((g) => app.inside(g), gid));
  check('writes in it as anybody', (await ana.run((g) => app.post(g, 'ya estoy dentro'), gid)) === 'sent');
  seen = await ana.run(() => app.read('c1'));
  check('and reads everything, what she wrote before included', has(seen, 'bienvenidos', 'alo', 'hay alguien', 'soy leo', 'hola leo', 'ya estoy dentro') && seen.length === 6, JSON.stringify(seen));

  // 6. Somebody who comes later was at no door: they get it from whoever lets them in.
  await enter(eva); join(eva);
  await ana.run(() => app.welcome('c1'));
  await new Promise((ok) => setTimeout(ok, 1500));
  await eva.run((g) => app.inside(g), gid);
  seen = await eva.run(() => app.read('c1'));
  check('Eva joins later and reads also what was written at the doors', has(seen, 'alo', 'hay alguien', 'soy leo', 'hola leo'), JSON.stringify(seen));

  // 7. Somebody is taken out of the community while a person still waits outside.
  const zoe = await lab.person(); const zoeInbox = await enter(zoe); join(zoe);
  await zoe.run(() => app.door('c1', 'soy zoe'));
  check('Leo is at the door of Zoe', (await zoe.run((i) => app.atDoor('c1', i), zoeInbox)).includes(leo.address));
  db.get('c1').members = db.get('c1').members.filter((m) => m.walletAddress !== leo.address);
  r = await zoe.run(() => app.door('c1', 'sin leo'));
  check('and is out of it before the next post', r === 'sent' && !(await zoe.run((i) => app.atDoor('c1', i), zoeInbox)).includes(leo.address), r);

  // 8. The same person on a second phone.
  const ana2 = await lab.person(ana.address); await shut(ana);
  await enter(ana2);
  check('a second phone, with the first one closed, writes too', (await ana2.run(() => app.door('c1', 'desde el otro'))) === 'sent');
  await enter(owner);
  seen = await owner.run(() => app.read('c1'));
  check('and the owner reads it', has(seen, 'desde el otro', 'soy zoe', 'sin leo', 'ya estoy dentro'), JSON.stringify(seen));
  void anaInbox;
} catch (e) { check('the run ends', false, String(e?.stack ?? e)); } finally { await lab.stop(); }
if (process.env.LAB_SEEN) console.log(JSON.stringify([...lab.net.seen]));
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
