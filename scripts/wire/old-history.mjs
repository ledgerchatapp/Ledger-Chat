#!/usr/bin/env node
/**
 * Is the history of the old network read whole by our own reader (lib/wire/import), without the SDK of XMTP?
 *
 * Invented people write to each other with the SDK that the app shipped, in a real browser and on a network that is only in
 * this computer (scripts/xmtp/lab). Then our reader reads the files that are left, and it has to give, message by message,
 * what the old SDK itself gives: the text, the author, the hour and the name of each one. The files have to be the same
 * afterwards, byte by byte.
 *
 *   npm install --no-save playwright-core
 *   CHROMIUM=/path/to/chrome node scripts/wire/old-history.mjs [messages of the large history, 10000 by default] [cuts, 12]
 *   ... --fixture file.gz    also keeps the first database, for test/wire/old.test.ts
 *   BROWSER=webkit: Safari's engine
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { startLab, versions } from '../xmtp/lab/browser.mjs';

const args = process.argv.slice(2);
const fixture = args.includes('--fixture') ? args.splice(args.indexOf('--fixture'), 2)[1] : null;
const [LARGE, CUTS] = [Number(args[0] ?? 10_000), Number(args[1] ?? 12)];
const lab = await startLab();
let good = true;
const check = (name, ok, detail) => { good &&= !!ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`); };
/** Our reader, in its worker, over the files of this profile. It gives what the engine would keep. */
const bring = (p, more = {}) => p.run(([address, more]) => new Promise((ok, no) => {
  const w = new Worker('/old-reader.js', { type: 'module' });
  w.onmessage = (e) => { w.terminate(); setTimeout(() => ok(e.data), 200); };
  w.onerror = (e) => { w.terminate(); no(new Error(e.message)); };
  w.postMessage({ address, ...more });
}), [p.address, more]);
const same = (read, brought) => {
  const texts = read.filter((m) => m.text !== null), by = new Map(brought.messages.map((m) => [m.id, m]));
  const wrong = texts.filter((m) => { const b = by.get(m.id); return !b || b.was !== m.in || b.account !== m.from || b.ns !== m.at || b.text !== m.text; });
  return { ok: !wrong.length && by.size === texts.length && brought.messages.length === texts.length, theirs: texts.length, ours: brought.messages.length, wrong: wrong.length };
};

try {
  console.log(`browser-sdk ${versions.old}, engine ${versions.oldEngine}, ${lab.name}\n`);
  // Keys that anybody can guess, so that the tests that use what is kept can be these people.
  const who = (byte) => lab.person(undefined, `0x${byte.repeat(32)}`);
  const [ana, bea, leo] = [await who('1a'), await who('2b'), await who('3c')];
  const A = await ana.open(), B = await bea.open(), L = await leo.open();
  const said = await ana.run(async ([b, l]) => {
    const c = lab.c.conversations;
    const dm = await c.newDm(b);
    for (const t of ['hola Bea', 'ñ 中文 🙂 ‏עברית', '__BURN_60__::this one disappears', '__REPLY__id__SNIPPET__hola__::and this one answers', '', 'x'.repeat(30_000)]) await dm.send(t);
    const mine = await c.newGroup([b, l], { name: 'Familia', description: 'the four of us', imageUrlSquare: 'https://example.org/a.png' });
    for (let i = 0; i < 5; i++) await mine.send(`grupo ${i}`);
    await mine.updateName('Familia, la buena');
    const blocked = await c.newDm(l);
    await blocked.send('buy this now');
    await blocked.updateConsentState(2);
    return { dm: dm.id, mine: mine.id, blocked: blocked.id };
  }, [B.inbox, L.inbox]);
  const hers = await bea.run(async ([a, l]) => {
    const c = lab.c.conversations;
    await c.syncAll([0, 1]);
    for (const v of await c.list({ consentStates: [0, 1] })) { await v.sync(); await v.send(`respuesta en ${v.id.slice(0, 6)}`); }
    const both = await c.newGroup([a, l], { name: 'De Bea' }), gone = await c.newGroup([a, l], { name: 'Sin Ana' });
    await both.send('welcome'); await gone.send('for a while');
    return { both: both.id, gone: gone.id };
  }, [A.inbox, L.inbox]);
  await ana.run(async (gone) => { const c = lab.c.conversations; await c.syncAll([0, 1, 2]); for (const v of await c.list({ consentStates: [0, 1, 2] })) await v.sync(); await (await c.getConversationById(gone)).send('hello all'); }, hers.gone);
  await bea.run(async ([gone, a]) => { const v = await lab.c.conversations.getConversationById(gone); await v.sync(); await v.removeMembers([a]); await v.send('she cannot read this'); }, [hers.gone, A.inbox]);
  await ana.run(async (dm) => { const c = lab.c.conversations; await c.syncAll([0, 1, 2]); for (const v of await c.list({ consentStates: [0, 1, 2] })) await v.sync().catch(() => {}); await (await c.getConversationById(dm)).sendOptimistic('this one never left'); }, said.dm);

  for (const [name, p, me, chats] of [['Ana', ana, A, 5], ['Bea', bea, B, 4]]) {
    const read = await p.read();
    await p.close();
    const before = await p.files();
    if (fixture && name === 'Ana') {
      const b64 = await p.run((d) => lab.database(d), `xmtp-production-${me.inbox}.db3`);
      writeFileSync(fixture, gzipSync(Buffer.from(b64, 'base64'), { level: 9 }));
      writeFileSync(`${fixture}.json`, `${JSON.stringify({ address: p.address, people: { bea: bea.address, leo: leo.address }, chats: { ...said, ...hers }, read: read.map((m) => ({ ...m, text: m.text?.length > 200 ? `${m.text.length}` : m.text })) }, null, 1)}\n`);
    }
    const b = await bring(p);
    check(`${name}: every text, with its author, its hour and its name`, same(read, b).ok, same(read, b));
    check(`${name}: every conversation`, b.chats.length === chats, b.chats.map((c) => c.name || (c.peer ? 'private' : '?')));
    check(`${name}: the files are the same afterwards`, (await p.files()).digest === before.digest);
    if (name !== 'Ana') continue;
    const by = (id) => b.chats.find((c) => c.was === id);
    check('a group of hers, with the name that it had at the end and its people', by(said.mine).owner === A.inbox && by(said.mine).name === 'Familia, la buena' && by(said.mine).people.length === 3 && by(said.mine).inside);
    check('a group of somebody else', by(hers.both).owner === B.inbox && by(hers.both).inside);
    check('one from which she was taken out', !by(hers.gone).inside);
    check('who was blocked', b.set[`consent/c/${said.blocked}`] === '2' && b.set[`consent/c/${said.dm}`] === '1');
    check('what never left', b.messages.filter((m) => !m.gone).map((m) => m.text).join() === 'this one never left');
    check('the address of each one', JSON.stringify(b.people.map((x) => x.address).sort()) === JSON.stringify([ana.address, bea.address, leo.address].sort()));
    const again = await bring(p, { mark: b.mark });
    check('a second time brings nothing', again.nothing === true);
    const other = await bring(p, { as: bea.address });
    check('to another account it gives nothing', other.nothing === true);
  }

  /* ── Large, and stopped in the middle ─────────────────────────────────────────────────────── */
  if (LARGE) {
    await ana.reload(); await ana.open();
    const from = Date.now();
    // A step of the lab has a minute and a half, so in parts.
    for (let done = 0; done < LARGE; done += 500) {
      await ana.run(async ([dm, from, to]) => {
        const v = await lab.c.conversations.getConversationById(dm);
        for (let i = from; i < to; i += 100) await Promise.all(Array.from({ length: Math.min(100, to - i) }, (_, k) => v.sendOptimistic(`message ${i + k} `.repeat(1 + ((i + k) % 9)))));
      }, [said.dm, done, Math.min(LARGE, done + 500)]);
    }
    for (let done = 0; done < 550; done += 50) {
      await ana.run(async ([dm, from]) => { const v = await lab.c.conversations.getConversationById(dm); for (let i = from; i < from + 50; i++) await v.sendOptimistic(`${i} `.padEnd(200_000, 'y')); }, [said.dm, done]);
    }
    const read = await ana.read();
    await ana.close();
    const before = await ana.files();
    const whole = await bring(ana);
    check(`${LARGE} messages and ${Math.round(before.bytes / 1e6)} MB`, same(read, whole).ok && before.bytes > 100e6, { ...same(read, whole), ms: whole.ms, 'longest part (ms)': whole.longest, 'written in (s)': Math.round((Date.now() - from) / 1000) });
    const first = await bring(ana, { stopAfter: 7 }), rest = await bring(ana, { mark: first.mark });
    const joined = { messages: [...first.messages, ...rest.messages] };
    check('stopped in the middle, it goes on from there', first.messages.length < whole.messages.length && same(read, joined).ok, { first: first.messages.length, rest: rest.messages.length });
    check('and the files are the same', (await ana.files()).digest === before.digest);
  }

  /* ── The old app was closed in the middle of a write ──────────────────────────────────────── */
  const seen = { cuts: 0, halfWritten: 0, lost: 0, damaged: 0 };
  let p = await lab.person();
  await p.open();
  await p.run(async (b) => { const dm = await lab.c.conversations.newDm(b); await dm.send('the first one'); }, B.inbox);
  while (seen.cuts < CUTS) {
    seen.cuts++;
    await p.run(async () => {
      const [dm] = await lab.c.conversations.listDms();
      const long = 'x'.repeat(200_000);
      window.kept = []; // what the SDK said that was written
      (async () => { for (let n = 0; ; n++) await Promise.all([0, 1, 2, 3].map(async (k) => { window.kept.push(await dm.sendOptimistic(long + n + k)); })); })().catch(() => {});
    });
    await new Promise((r) => setTimeout(r, 60 + Math.random() * 300));
    const kept = await p.run(() => window.kept.slice());
    await p.reload();
    await new Promise((r) => setTimeout(r, 250));
    if ((await p.journals()).some((j) => j.hot)) seen.halfWritten++;
    const b = await bring(p);
    if (b.damaged) seen.damaged++;
    const ids = new Set(b.messages?.map((m) => m.id));
    if (kept.some((id) => !ids.has(id))) seen.lost++;
    await p.open();
    if (!same(await p.read(), await (async () => { await p.close(); return bring(p); })()).ok) seen.lost++;
    await p.leave();
    p = await lab.person(); await p.open();
    await p.run(async (x) => { const dm = await lab.c.conversations.newDm(x); await dm.send('the first one'); }, B.inbox);
  }
  if (CUTS) check('closed in the middle of a write, it reads all that was written', seen.lost === 0 && seen.damaged === 0, seen);
  if (CUTS && !seen.halfWritten) console.log('\nNo cut fell in the middle of a write: run it again with more cuts.');
} catch (e) {
  check('it got to the end', false, String(e?.stack ?? e).slice(0, 900));
} finally { await lab.stop(); }
process.exit(good ? 0 : 1);
