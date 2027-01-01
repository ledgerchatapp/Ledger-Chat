// scripts/calls/cloud-stories.mjs: what happens in a group call through a server, for group-engines.mjs with CLOUD=1 (28 Dec 2026).
// Real: the session of the app, its keys and its worker, the browser's WebRTC, and the app's own side of the server.
// Played: the server of Cloudflare, by another one that hands the pictures on for real and speaks its API (sfu-lab.mjs).
export async function cloudStories(o) {
  const { people, inCall, viewOf, until, say, wait, join, allConnected, cloud, only, SECONDS, MEDIA, cpu, old, engine, relayed, weaken, name: network, heal } = o;
  const run = (p, f, a) => p.page.evaluate(f, a); const got = (p) => run(p, () => window.person.got()); const stats = (p) => run(p, () => window.person.stats());
  const wants = (name) => !only[0] || only.includes(name);
  const newer = () => inCall().filter((p) => !old || p.n !== people.length - 1); const see = (lines) => Promise.all(newer().map((p) => run(p, (n) => window.person.see(n), lines)));
  if (process.env.EACH) { await see(720); let last = null; for (let i = 0; i < Number(process.env.EACH); i++) { const x = await stats(people[0]); if (last) console.log(`     ${i} s: up ${Math.round((x.sent - last.sent) * 8 / (x.at - last.at))} kbps, down ${Math.round((x.received - last.received) * 8 / (x.at - last.at))}, room ${x.links.map((l) => l.room).join()}; ${x.layers.filter((l) => l.kind === "video").map((l) => { const y = last.layers.find((z) => z.mid === l.mid && z.rid === l.rid); return `${l.mid}${l.rid} ${Math.round((l.bytes - (y?.bytes ?? 0)) * 8 / (x.at - last.at))}/${Math.round((l.target ?? 0) / 1000)}`; }).join(" ")}`); last = x; await wait(1000); } }
  const mean = (xs) => xs.reduce((x, y) => x + y, 0) / Math.max(1, xs.length);

  async function measure(name) {
    const who = inCall(); const b = await Promise.all(who.map(stats)); const gb = await Promise.all(who.map(got)); const c0 = cpu(); await wait(SECONDS * 1000);
    const a = await Promise.all(who.map(stats)); const ga = await Promise.all(who.map(got)); const c1 = cpu();
    const r = who.map((_, i) => {
      const s = (a[i].at - b[i].at) / 1000; const v = a[i].voices.map((x) => { const y = b[i].voices.find((z) => z.mid === x.mid) ?? { heard: 0, invented: 0, silent: 0, packets: 0, delay: 0, count: 0 }; return { invented: 100 * ((x.invented - x.silent) - (y.invented - y.silent)) / Math.max(1, x.heard - y.heard), delay: 1000 * (x.delay - y.delay) / Math.max(1, x.count - y.count), packets: (x.packets - y.packets) / s }; });
      return { up: (a[i].sent - b[i].sent) * 8 / s / 1000, down: (a[i].received - b[i].received) * 8 / s / 1000, voices: v,
        layers: a[i].layers.map((l) => { const y = b[i].layers.find((z) => z.mid === l.mid && z.rid === l.rid) ?? { bytes: 0, frames: 0, whole: 0, again: 0, asks: 0, nacks: 0 }; return { ...l, whole: l.whole - y.whole, asks: l.asks - y.asks, nacks: l.nacks - y.nacks, resent: Math.round((l.again - y.again) * 8 / s / 1000), kbps: Math.round((l.bytes - y.bytes) * 8 / s / 1000), fps: Math.round((l.frames - y.frames) / s) }; }),
        seen: ga[i].map((g, k) => (g.camera && gb[i][k]?.camera ? (g.camera.n - gb[i][k].camera.n) / s : 0)), size: ga[i].map((g) => (g.camera ? `${g.camera.w}x${g.camera.h}` : '-')), shared: ga[i].map((g) => (g.shared ? `${g.shared.w}x${g.shared.h}` : null)).filter(Boolean) };
    });
    console.log(`     ${name}: each sends ${r.map((x) => Math.round(x.up)).join(', ')} kbps and gets ${r.map((x) => Math.round(x.down)).join(', ')}; seen ${mean(r.flatMap((x) => x.seen)).toFixed(1)} a second in ${[...new Set(r.flatMap((x) => x.size))].join(' ')}${r[0].shared.length ? `, screen ${r[0].shared.join()}` : ''}; voice invented ${mean(r.flatMap((x) => x.voices.map((v) => v.invented))).toFixed(2)} %, kept ${mean(r.flatMap((x) => x.voices.map((v) => v.delay))).toFixed(0)} ms; processor ${((c1 - c0) / SECONDS * 100).toFixed(0)} %`);
    console.log(`       the first makes ${r[0].layers.map((l) => `${l.kind}${l.rid ? ` ${l.rid}` : ''} ${l.w ? `${l.w}x${l.h}@${l.fps} ` : ''}${l.kbps} kbps${process.env.TALK ? ` whole ${l.whole} asked ${l.asks} nacks ${l.nacks} resent ${l.resent} target ${Math.round((l.target ?? 0) / 1000)}` : ''}${l.limit && l.limit !== 'none' ? ` (${l.limit})` : ''}`).join('; ')}`);
    if (process.env.RAW) { console.log(JSON.stringify(b[0].layers)); console.log(JSON.stringify(a[0].layers)); }
    return r;
  }

  const through = await Promise.all(newer().map(viewOf));
  say(through.every((v) => v.cloud), 'every person sends through the server');
  if (!through.every((v) => v.cloud) || process.env.TALK) for (const p of newer()) console.log(`     person ${p.n}: ${(await run(p, () => window.person.asked()))?.join('; ')}`);
  const LINES = Number(process.env.LINES || 720); await see(LINES); await wait(6_000);
  if (old) {
    // The last one has the app of before: through the server between the others, and one with one with that person.
    const old1 = people[people.length - 1]; const from = await Promise.all(people.slice(0, -1).map((p, i) => run(p, (k) => window.person.oneByOne(k), old1.inbox))); await wait(3_000);
    const then = await Promise.all(people.slice(0, -1).map((p) => run(p, (k) => window.person.oneByOne(k), old1.inbox)));
    say(then.every((x, i) => x && x.voice - from[i].voice > 60 && x.frames - from[i].frames > 3), 'the others see and hear whoever has an older app, one with one'); const v = await viewOf(old1);
    say(!v.cloud && v.peers.length === people.length - 1 && v.peers.every((x) => x.link === 'connected' && x.mic === true && x.cam === true), 'and that person sees everybody'); return;
  }
  const r = await measure(`${people.length} people`); const hear = r.every((x) => x.voices.length >= people.length - 1 && x.voices.every((v) => v.packets > 10)), sight = MEDIA !== 'video' || r.every((x) => x.seen.length === people.length - 1 && x.seen.every((f) => f > 1));
  say(hear, 'everybody hears everybody');
  if (MEDIA === 'video') say(sight, 'everybody sees everybody');
  // In an engine that is only on the machines of GitHub, this is all that there is to know why.
  const why = async () => { for (const p of people) console.log(`     person ${p.n}: ${JSON.stringify((await run(p, () => window.person.view())).peers.map((x) => [x.link, x.mic, x.cam]))}; asked: ${((await run(p, () => window.person.asked())) ?? []).join('; ')}`); await cloud?.lab.tell?.(); };
  if (!hear || !sight) { r.forEach((x, i) => console.log(`     person ${i}: voices ${x.voices.map((v) => Math.round(v.packets)).join()} a second, pictures ${x.seen.map((f) => f.toFixed(1)).join()}`)); await why(); }
  const posts = (await Promise.all(people.map((p) => run(p, () => window.person.posts())))).flat();
  console.log(`     posts of the group: ${posts.length}, ${Math.round(posts.reduce((n, x) => n + x.length, 0) / 1024)} KB, the longest ${Math.max(...posts.map((x) => x.length))}; connected after ${(await Promise.all(people.map((p) => run(p, () => Math.max(0, ...Object.values(window.person.connectedAt())))))).join(', ')} ms`);
  if (process.env.TALK) { console.log(`     ${JSON.stringify(posts.reduce((n, x) => ({ ...n, [x.t]: (n[x.t] ?? 0) + 1 }), {}))}`); for (const p of people) console.log(JSON.stringify(await got(p)).slice(0, 700), `\n     ${(await run(p, () => window.person.asked())).slice(-12).join('; ')}`); }
  if (only.includes('measure')) return;
  if (network) {
    // The first person is on a poor network; the others must not notice, and that one must go on hearing.
    await weaken(); console.log(`     the first person goes to: ${network}`); for (let i = 0; i < 5; i++) { await wait(3_000); if (process.env.TALK) console.log(`     ${JSON.stringify(await Promise.all(inCall().map((p) => run(p, () => window.person.mine()))))}`); } const bad = await measure('with the first on a poor network');
    say(bad.slice(1).every((x) => x.voices.filter((v) => v.packets > 10).length >= people.length - 2 && mean(x.seen.slice(1)) > 20), 'the others see each other as before');
    say(bad[0].voices.every((v) => v.packets > 5 && v.invented < 10), `the first goes on hearing everybody (invented ${bad[0].voices.map((v) => v.invented.toFixed(1)).join(', ')} %)`);
    await heal(); await wait(20_000); await measure('and when the network is good again'); return;
  }
  const [a, b] = people; const last = people[people.length - 1];

  if (wants('sizes')) {
    await see(180); await wait(5_000); const small = await measure('everybody drawn small');
    say(small[0].layers.filter((l) => l.rid === 'a' && l.kbps > 20).length === 0, 'a large picture that nobody shows is not made');
    await Promise.all(inCall().map((p) => run(p, () => window.person.look(Object.fromEntries(window.person.view().peers.map((x) => [x.key, 'none'])))))); await wait(6_000);
    const none = await measure('everybody with the screen closed'); const heard = none.every((x) => x.voices.every((v) => v.packets > 10)); say(heard, 'with the screen closed they are still heard');
    if (!heard) { none.forEach((x, i) => console.log(`     person ${i}: voices ${x.voices.map((v) => Math.round(v.packets)).join()} a second`)); await why(); }
    await see(720); const again = await until(async () => (await got(a)).every((g) => g.camera?.w >= 640), 8_000); say(again, 'and seen again when it opens'); if (!again) await why();
  }
  if (wants('switches')) {
    await run(a, () => window.person.loud(0.2)); say(await until(async () => (await got(b)).find((g) => g.inbox === a.inbox)?.level > 0.1, 3_000), 'how loud somebody speaks is told by their own device');
    const me = a.inbox; const of = async (p) => (await got(p)).find((g) => g.inbox === me);
    await run(a, () => window.person.mic(false)); say(await until(async () => (await of(b))?.mic === false, 3_000), 'the others are told that a microphone was turned off');
    await run(a, () => window.person.mic(true)); say(await until(async () => (await of(b))?.mic === true, 3_000), 'and on again');
    await run(a, () => window.person.cam(false)); say(await until(async () => { const g = await of(b); return g?.cam === false && !g.camera; }, 3_000), 'a camera turned off goes from the others');
    const t = Date.now(); await run(a, () => window.person.cam(true)); const back = await until(async () => { const g = await of(b); return g?.cam && g.camera?.n > 0 && g.camera.w > 0; }, 6_000); say(back, `and comes back when it is on, ${Date.now() - t} ms after`); if (!back) await why();
    const s = Date.now(); await run(a, () => window.person.screen(true)); await run(b, (k) => window.person.see(720, k), (await of(b)).key);
    say(await until(async () => { const g = await of(b); return g?.screen; }, 4_000), 'the others are told of a shared screen');
    await run(b, (k) => window.person.see(720, k), (await of(b)).key);
    say(await until(async () => { const g = await of(b); return g?.shared?.w >= (engine === 'chromium' ? 1000 : 300) && g.camera?.w > 0; }, 8_000), `a shared screen and the camera arrive at once, ${Date.now() - s} ms after`);
    await wait(3_000); await measure('one shares the screen');
    await run(a, () => window.person.screen(false)); say(await until(async () => { const g = await of(b); return !g?.screen && !g.shared; }, 4_000), 'and the screen goes when it is no longer shared');
  }
  if (wants('leave') && people.length > 2) {
    const n = inCall().length; last.in = false; await run(last, () => window.person.leave());
    say(await until(async () => (await Promise.all(inCall().map(viewOf))).every((v) => v.peers.length === n - 2), 5_000), 'whoever leaves goes from everybody');
    await wait(5_000); const after = await measure('without the one who left'); say(after.every((x) => x.voices.filter((v) => v.packets > 10).length === n - 2), 'and the others still hear each other, with a new key');
    await last.page.reload(); await join(last); say(await until(allConnected, 12_000), 'they come back in, and everybody hears everybody');
  }
  if (wants('road')) {
    const before = await viewOf(a); const place = await run(a, () => window.person.place()); const heard = run(b, (i) => window.person.quiet(i, 12_000), a.inbox); const hears = run(a, (i) => window.person.quiet(i, 12_000), b.inbox); await wait(200);
    await run(a, () => { window.person.cut(); window.person.moved(); });
    console.log(`     a road lost with a change of network: not heard for ${await heard} ms, and does not hear for ${await hears} ms`);
    say(await allConnected() && (await run(a, () => window.person.place())) !== place, 'whose road goes is back by themselves'); say((await viewOf(a)).me.key === before.me.key, 'as the same person of the call');
  }
  if (wants('forgotten')) {
    const t = Date.now(); const place = await run(a, () => window.person.place()); cloud.lab.forget(place);
    say(await until(async () => (await got(b)).find((g) => g.inbox === a.inbox)?.link === 'lost', 8_000), 'somebody whose tracks the server forgot is seen as lost');
    say(await until(async () => (await run(a, () => window.person.place())) !== place && (await allConnected()), 25_000), `and is back by themselves, ${Math.round((Date.now() - t) / 1000)} s after`);
  }
  if (wants('api')) {
    // The server stops answering and goes on handing on: nobody may notice.
    cloud.off.add('all'); await see(180); await wait(6_000); await see(720); await wait(4_000);
    const vs = await Promise.all(inCall().map(viewOf)); say(vs.every((v) => v.cloud && v.peers.every((x) => x.link === 'connected')), 'a server that does not answer for ten seconds cuts nobody'); cloud.off.clear();
    // The size that arrives is also up to the road, and three pages of another engine leave this machine none: there, that it was taken.
    const after = (await run(a, () => window.person.asked())).length;
    say(await until(async () => (engine === 'chromium' ? (await got(a)).every((g) => g.camera?.w >= 640) : (await run(a, (n) => window.person.asked().slice(n), after)).some((x) => / (layer|pull) .* 200 /.test(x))), 10_000), 'and what was asked meanwhile is done when it answers');
  }
  if (wants('gone') && relayed) {
    cloud.off.add('all'); cloud.lab.fall(); const t = Date.now();
    say(await until(async () => { const vs = await Promise.all(inCall().map(viewOf)); return vs.every((v) => !v.cloud && v.peers.length === inCall().length - 1 && v.peers.every((x) => x.link === 'connected')); }, 70_000), `without the server the call goes on person to person, ${Math.round((Date.now() - t) / 1000)} s after`);
    cloud.off.clear();
  }
  // Another engine may say little of what is wrong: here is what its console said.
  if (engine !== 'chromium') for (const p of people) if (p.log.length) console.log(`     person ${p.n} said: ${[...new Set(p.log)].filter((x) => !/Failed to load resource/.test(x)).slice(0, 6).join(' · ')}`);
  for (const p of people) { const bad = (await run(p, () => window.person.asked() ?? [])).filter((x) => !/ 200 /.test(x)); if (bad.length) console.log(`     person ${p.n} was refused: ${[...new Set(bad)].slice(0, 6).join('; ')}`); if (process.env.TALK) console.log(`     all of person ${p.n}: ${(await run(p, () => window.person.asked() ?? [])).join('; ')}`); }
}
