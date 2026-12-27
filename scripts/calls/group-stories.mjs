// scripts/calls/group-stories.mjs: what happens in a group call once everybody is in it (played by group-engines.mjs).
const ways = ({ inCall, viewOf, wait }) => {
  const key = async (p) => (await viewOf(p)).me.key;
  const of = async (viewer, p) => { const k = await key(p); return (await viewOf(viewer)).peers.find((x) => x.key === k); };
  const others = (p) => inCall().filter((x) => x !== p);
  /** Lines and pictures a second that reach `viewer` from `p`. */
  const reaches = async (viewer, p, ms = 2000) => { const i = (await viewOf(viewer)).peers.findIndex((x) => x.inbox === p.inbox); const get = () => viewer.page.evaluate((n) => window.person.from(n), i); const a = await get(); await wait(ms); const b = await get(); return { w: b.w, h: b.h, fps: (b.frames - a.frames) / (ms / 1000), voice: (b.voice - a.voice) / (ms / 1000) }; };
  return { of, others, reaches };
};

export async function stories({ people, inCall, viewOf, until, measure, say, wait, join, allConnected }) {
  const { of, others, reaches } = ways({ inCall, viewOf, wait });
  const [ana, bruno] = people; const last = people.at(-1);
  // 1. A shared screen: everybody sees it whole, and it says it is a screen.
  const camera = await reaches(bruno, ana);
  const e = await ana.page.evaluate(async () => { const x = await window.person.screen(true); return x ? String(x) : null; });
  say(!e, `the browser gives the screen${e ? `: ${e}` : ''}`);
  if (e) return;
  const said = await until(async () => (await Promise.all(others(ana).map((p) => of(p, ana)))).every((x) => x?.screen && x.cam), 5_000);
  say(said, 'everybody is told that it is a screen');
  await wait(3000);
  const shown = await Promise.all(others(ana).map((p) => reaches(p, ana)));
  say(shown.every((x) => Math.min(x.w, x.h) >= 700 && x.fps > 0.5), `the screen arrives with its lines: ${shown.map((x) => `${x.w}x${x.h}@${x.fps.toFixed(1)}`).join(', ')} (the camera was ${camera.w}x${camera.h}@${camera.fps.toFixed(1)})`);
  say(shown.every((x) => x.voice > 1), 'and the voice goes on');
  await measure('while a screen is shared');

  // 2. Somebody who joins while it is shared sees it.
  await last.page.evaluate(() => window.person.leave()); last.in = false;
  say(await until(async () => (await viewOf(ana)).peers.length === people.length - 2, 5_000), 'one leaves, and the call goes on for the others');
  await last.page.reload(); await join(last);
  say(await until(allConnected, 20_000), 'and comes back');
  say(await until(async () => (await of(last, ana))?.screen === true, 5_000), 'who joins late is told of the screen');
  await wait(3000); const late = await reaches(last, ana);
  say(Math.min(late.w, late.h) >= 700, `and sees it: ${late.w}x${late.h}@${late.fps.toFixed(1)}`);

  // 3. The end of it: the camera is there again.
  await ana.page.evaluate(() => window.person.screen(false));
  say(await until(async () => { const x = await of(bruno, ana); return x && !x.screen && x.cam; }, 5_000), 'it stops, and they are told');
  await wait(2500); const back = await reaches(bruno, ana);
  say(back.h <= 360 && back.fps > 3, `the camera is back by itself: ${back.w}x${back.h}@${back.fps.toFixed(1)}`);

  // 4. Who looks away gets no pictures, and gets them again when they look.
  await bruno.page.evaluate(() => { const v = window.person.view(); window.person.look(Object.fromEntries(v.peers.map((p) => [p.key, 'none']))); });
  await wait(1500); const away = await reaches(bruno, ana);
  say(away.fps === 0 && away.voice > 1, `with the call closed no picture is sent to them (${away.fps.toFixed(1)} a second), and the voice goes on`);
  const still = await reaches(last, ana); say(still.fps > 3, `the others still see it (${still.fps.toFixed(1)} a second)`);
  await bruno.page.evaluate(() => window.person.look({}));
  await wait(2000); const again = await reaches(bruno, ana); say(again.fps > 3, `and it comes back when they look (${again.fps.toFixed(1)} a second)`);

  // 5. The headset goes: the microphone is opened again and they are heard.
  await ana.page.evaluate(() => window.person.loseMic());
  await wait(3000); const heard = await reaches(bruno, ana);
  say(heard.voice > 1 && !(await viewOf(ana)).me.micLost, `a microphone that goes comes back (${heard.voice.toFixed(0)} packets a second)`);

  // 6. The network of one comes back: a new joining, with everybody.
  await bruno.page.evaluate(() => window.person.rejoin());
  say(await until(allConnected, 20_000), 'a person whose network came back is with everybody again');
}

/** The last person has the app from before screens in group calls: nothing breaks, and they see the screen where the camera was. */
export async function withAnOlderApp(o) {
  const { people, viewOf, until, say, wait } = o; const { of, reaches } = ways(o);
  const [ana, bruno] = people; const old = people.at(-1);
  await ana.page.evaluate(() => window.person.screen(true));
  say(await until(async () => (await of(old, ana))?.cam === true && (await of(bruno, ana))?.screen === true, 5_000), 'the new app is told of a screen, and the older one of a picture');
  await wait(3000); const a = await reaches(old, ana); const b = await reaches(bruno, ana);
  say(Math.min(a.w, a.h) >= 700 && Math.min(b.w, b.h) >= 700, `both see it: ${a.w}x${a.h}@${a.fps.toFixed(1)} in the older, ${b.w}x${b.h}@${b.fps.toFixed(1)} in the new`);
  await ana.page.evaluate(() => window.person.screen(false)); await wait(2500);
  const c = await reaches(old, ana); const d = await reaches(ana, old);
  say(c.fps > 3 && c.h <= 360 && d.fps > 3, `and the cameras afterwards, both ways: ${c.w}x${c.h}@${c.fps.toFixed(1)} and ${d.w}x${d.h}@${d.fps.toFixed(1)}`);
  say(!(await of(ana, old)).screen, 'nobody takes the camera of the older app for a screen');
  void viewOf;
}

/** The network of the first person gets bad in the middle of the call. */
export async function onAWeakRoad(o) {
  const { people, measure, say, wait, weaken, heal, name, until } = o; const { of, reaches } = ways(o);
  const [ana, bruno, carla] = people;
  weaken(); await wait(20_000);
  await measure(`the first on ${name}`);
  const levels = await ana.page.evaluate(() => window.person.levels()); const x = await reaches(bruno, ana, 4000); const y = await reaches(bruno, carla ?? ana, 4000);
  say(x.voice > 3, `the voice of who is on a weak network goes on: ${x.voice.toFixed(0)} packets a second, picture ${x.w}x${x.h}@${x.fps.toFixed(1)} (${levels.join(', ')})`);
  if (carla) say(y.fps > 8, `the others go on between them as before: ${y.w}x${y.h}@${y.fps.toFixed(1)}`);
  say((await of(bruno, ana))?.link === 'connected', 'nobody drops');
  const joins = (await ana.page.evaluate(() => window.person.posts())).filter((x) => x.t === 'join').length;
  say(joins === 1, `and a bad network is not taken for a lost one (${joins} joining)`);
  heal();
  say(await until(async () => (await ana.page.evaluate(() => window.person.levels())).every((l) => l.startsWith('full')), 100_000), 'and when the network is good again, so is the picture');
}
