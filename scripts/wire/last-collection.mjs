#!/usr/bin/env node
/**
 * Whoever was written to in the old network with the app closed: does it all arrive on the day of the change (A1-01)?
 *
 * Invented people, the SDK that the app shipped and a network that is only in this computer (scripts/xmtp/lab). Ana uses the version of
 * before and closes it. Others write to her. Then she opens the app on our engine, which opens the old one only to receive
 * (lib/wire/import/collect.ts), and our reader brings it. Every message has to be there, once; nothing may have left her browser; and
 * the version of before has to go on working, as the same device.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/wire/last-collection.mjs [cuts, 12]
 *   BROWSER=webkit: Safari's engine
 */
import { startLab, versions } from '../xmtp/lab/browser.mjs';

const CUTS = Number(process.argv[2] ?? 12);
const lab = await startLab();
let good = true;
const check = (name, ok, detail) => { good &&= !!ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
const WRITES = ['SendGroupMessages', 'SendWelcomeMessages', 'PublishIdentityUpdate', 'RegisterInstallation', 'UploadKeyPackage', 'BatchPublishCommitLog', 'PublishCommitLog'];
/** What this device asks of the network, by name. */
const asked = new Map();
lab.trouble = (device, method) => { const all = asked.get(device) ?? asked.set(device, []).get(device); all.push(method); return lab.more?.(device, method); };

/** Our reader, as in old-history.mjs: what there is in the files of the disk. */
const bring = (p, mark = '') => p.run(([address, mark]) => new Promise((ok, no) => {
  const w = new Worker('/old-reader.js', { type: 'module' });
  w.onmessage = (e) => { w.terminate(); setTimeout(() => ok(e.data), 200); };
  w.onerror = (e) => { w.terminate(); no(new Error(e.message)); };
  w.postMessage({ address, mark });
}), [p.address, mark]);
/** The last collection, with the app's own code. In the place of our engine, something that writes down what it is given. */
const collect = (p, mark, limit = 60_000) => p.run(async ([address, mark, limit]) => {
  window.collecting ?? await import('/collecting.js');
  const c = window.collecting, db = c.databaseNow(mark, 'production', address, 0), from = performance.now();
  const got = { db, said: [], messages: [], chats: [], set: {}, marks: new Set() };
  const call = async (name, a) => {
    if (name === 'oldMark') return { mark, messages: 0 };
    if (name === 'chats') return got.chats.map((x) => ({ id: x.was, was: [x.was] }));
    if (name === 'set') { Object.assign(got.set, a.all); return null; }
    got.messages.push(...(a.messages ?? [])); got.chats.push(...(a.chats ?? [])); got.marks.add(a.mark);
    return { leftOut: 0, messages: got.messages.length };
  };
  got.took = db ? await c.take({ host: location.origin, address, db, limit, call, report: (code, e) => got.said.push(`${code}: ${e ?? ''}`) }) : 'nothing';
  await new Promise((r) => setTimeout(r, 200));
  return { ...got, marks: [...got.marks], ms: Math.round(performance.now() - from) };
}, [p.address, mark, limit]);
const texts = (b) => b.messages.map((m) => m.text);

try {
  console.log(`browser-sdk ${versions.old}, engine ${versions.oldEngine}, ${lab.name}\n`);
  const [ana, bea, leo] = [await lab.person(), await lab.person(), await lab.person()];
  const A = await ana.open(), B = await bea.open(), L = await leo.open();
  const ids = await ana.run(async ([b, l]) => {
    const c = lab.c.conversations, dm = await c.newDm(b), g = await c.newGroup([b, l], { name: 'Familia' });
    await dm.send('hello Bea'); await g.send('hello all');
    // Written without a connection: it waits in her browser, and it may not leave during the collection.
    await dm.sendOptimistic('this one is still waiting');
    return { dm: dm.id, g: g.id };
  }, [B.inbox, L.inbox]);
  await bea.run(async () => { await lab.c.conversations.syncAll([0, 1]); });
  await leo.run(async () => { await lab.c.conversations.syncAll([0, 1]); });
  await ana.close();
  const first = await bring(ana);

  /* ── With the app closed ─────────────────────────────────────────────────────────────────── */
  const write = (p, how, n, tag) => p.run(async ([how, n, tag]) => {
    const c = lab.c.conversations, v = how.id ? await c.getConversationById(how.id) : await c.newDm(how.to);
    for (let i = 0; i < n; i++) await v.send(`${tag} ${i}`);
  }, [how, n, tag]);
  await write(bea, { id: ids.dm }, 120, 'private');
  await write(leo, { id: ids.g }, 60, 'group');
  const neu = await lab.person(); await neu.open();
  await write(neu, { to: A.inbox }, 20, 'somebody new');
  const expected = [...Array.from({ length: 120 }, (_, i) => `private ${i}`), ...Array.from({ length: 60 }, (_, i) => `group ${i}`), ...Array.from({ length: 20 }, (_, i) => `somebody new ${i}`)];

  /* ── The change ──────────────────────────────────────────────────────────────────────────── */
  const without = await bring(ana, first.mark);
  check('without the collection none of the 200 arrives: it is what would have happened', without.nothing === true || !without.messages.length, { arrived: without.messages.length });

  asked.set(ana.device, []);
  const before = await ana.files();
  const after = await collect(ana, first.mark);
  const sent = asked.get(ana.device).filter((m) => WRITES.includes(m));
  check('the old engine collects', after.took === 'whole', { took: after.took, said: after.said, ms: after.ms });
  check('nothing leaves her browser but questions', sent.length === 0, { asked: [...new Set(asked.get(ana.device))], sent });
  check('and the files of before are the same, byte by byte', (await ana.files()).digest === before.digest, { files: before.files, bytes: before.bytes });
  check('the 200 are there, once each and in order', JSON.stringify(expected.map((t) => texts(after).filter((x) => x === t).length)) === JSON.stringify(expected.map(() => 1)) && ['private', 'group', 'somebody new'].every((k) => JSON.stringify(texts(after).filter((t) => t.startsWith(k))) === JSON.stringify(expected.filter((t) => t.startsWith(k)))), { arrived: after.messages.length });
  check('and the chat of somebody new, without accepting it for her', after.chats.length === 3 && !Object.entries(after.set).some(([k, v]) => k.startsWith('consent/c/') && v === '1' && !Object.values(ids).some((id) => k.endsWith(id))), { chats: after.chats.length });
  check('what the engine keeps of how far it got is of the files, and is not moved', after.marks.length === 1 && after.marks[0] === first.mark);
  const twice = await collect(ana, first.mark), names = (b) => JSON.stringify(b.messages.map((m) => m.id).sort());
  check('a second time gives the same ones, by the same names: the engine keeps each one once', twice.took === 'whole' && names(twice) === names(after));

  /* ── Going back to the version of before ─────────────────────────────────────────────────── */
  const again = await ana.open();
  check('the version of before is still the same device', again.installation === A.installation, { same: again.installation === A.installation });
  await ana.run(async () => { await lab.c.conversations.syncAll([0, 1, 2]); });
  const read = (await ana.read()).map((m) => m.text);
  check('and it receives them too, by itself', expected.every((t) => read.filter((x) => x === t).length === 1) && read.includes('this one is still waiting'), { reads: read.length });
  await ana.run(async (dm) => { const v = await lab.c.conversations.getConversationById(dm); await v.sync(); await v.send('I am back'); }, ids.dm);
  await bea.run(async () => { await lab.c.conversations.syncAll([0, 1]); });
  const heard = (await bea.read()).map((m) => m.text);
  check('and from it she goes on writing, and what was waiting leaves, once', heard.includes('I am back') && heard.filter((t) => t === 'this one is still waiting').length === 1);

  /* ── Another window has the version of before open ───────────────────────────────────────── */
  const held = await collect(ana, first.mark);
  check('with the version of before open it does not touch its files, and says so', held.took === 'busy', { took: held.took, ms: held.ms });
  await ana.run(async (dm) => { await (await lab.c.conversations.getConversationById(dm)).send('still here'); }, ids.dm);
  await ana.close();
  const second = await bring(ana, first.mark);

  /* ── No network, and somebody without a history ──────────────────────────────────────────── */
  lab.net.up = false;
  await write(bea, { id: ids.dm }, 1, 'lost').catch(() => {});
  const off = await collect(ana, second.mark, 20_000);
  check('without the old network it ends, and says that something may be missing', off.took !== 'whole' && off.took !== 'busy', { took: off.took, said: off.said, ms: off.ms });
  lab.net.up = true;
  await write(bea, { id: ids.dm }, 5, 'when it came back');
  const on = await collect(ana, second.mark);
  check('and the next time brings what there was', on.took === 'whole' && texts(on).filter((t) => t.startsWith('when it came back')).length === 5, { took: on.took, arrived: on.messages.length });
  let n = 0;
  lab.more = (device) => (device === ana.device && ++n % 3 === 0 ? { how: n % 2 ? 'cut' : 'lost' } : {});
  const bad = await collect(ana, second.mark);
  lab.more = (device, method) => (device === ana.device && method === 'QueryGroupMessages' ? { how: 'cut' } : {});
  const worse = await collect(ana, second.mark);
  lab.more = null;
  check('with a connection that fails one of every three times it brings all, or says that it did not', bad.took !== 'whole' || texts(bad).filter((t) => t.startsWith('when it came back')).length === 5, { took: bad.took, arrived: bad.messages.length, ms: bad.ms });
  check('and if the messages do not come it does not say that it is whole', worse.took === 'part' || worse.took === 'failed', { took: worse.took, ms: worse.ms });
  const fresh = await lab.person();
  const none = await collect(fresh, ''), files = await fresh.files();
  check('who has no history of before opens nothing and keeps no files', none.took === 'nothing' && files.files === 0 && !(asked.get(fresh.device) ?? []).length, { files: files.files });

  /* ── Ended at any moment: the window closes, or the time runs out ────────────────────────── */
  const seen = { cuts: 0, 'in time': 0, lost: 0, sent: 0, changed: 0 };
  const untouched = (await ana.files()).digest;
  await write(bea, { id: ids.dm }, 300, 'many');
  for (; seen.cuts < CUTS; seen.cuts++) {
    asked.set(ana.device, []);
    if (seen.cuts % 2) {
      // The window goes with everything open.
      await ana.run(async ([address, mark]) => { window.collecting ?? await import('/collecting.js'); const c = window.collecting; void c.take({ host: location.origin, address, db: c.databaseNow(mark, 'production', address, 0), limit: 60_000, call: async () => ({ mark, messages: 0 }) }).catch(() => {}); }, [ana.address, second.mark]);
      await new Promise((r) => setTimeout(r, 200 + Math.random() * 1_200));
      await ana.reload();
    } else if ((await collect(ana, second.mark, Math.random() * 400)).took === 'whole') seen['in time']++;
    seen.sent += asked.get(ana.device).filter((m) => WRITES.includes(m)).length;
    await new Promise((r) => setTimeout(r, 250));
    if ((await ana.files()).digest !== untouched) seen.changed++;
  }
  if (CUTS) {
    const rest = await collect(ana, second.mark);
    seen.lost = 300 - new Set(texts(rest).filter((t) => t.startsWith('many'))).size;
    check('ended at any moment it leaves nothing behind, and the next one brings it all', rest.took === 'whole' && !seen.lost && !seen.sent && !seen.changed && seen['in time'] < CUTS, seen);
  }
  check('and after all of it she is still the same device', (await ana.open()).installation === A.installation);
} catch (e) {
  check('it got to the end', false, String(e?.stack ?? e).slice(0, 900));
} finally { await lab.stop(); }
process.exit(good ? 0 : 1);
