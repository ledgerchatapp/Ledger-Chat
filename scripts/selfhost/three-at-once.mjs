/**
 * The server of the group calls of a server that is running (relay/sfu), from three pages of the app with their session: each one sends a voice and
 * a picture once and gets those of the other two, with the orders of the app and through its relay (two-people.mjs, 31 Dec 2026).
 *
 * Not from the button of a group: the app has no way to make a new private group since 11 December 2026, and there are no calls in a community.
 * What the app does inside a call, closed, with these same orders, is in scripts/calls/group-engines.mjs.
 */
/** In the page: a voice and a picture up to the server of the group calls, once, with the orders of the app and its session. */
async function sendOnce() {
  const ask = async (body) => { const r = await fetch('/api/calls/sfu', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(`${body.op}: ${r.status} ${JSON.stringify(j)}`); return j; };
  const { iceServers } = await (await fetch('/api/calls/ice', { credentials: 'include' })).json();
  const road = () => new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay', bundlePolicy: 'max-bundle' });
  const up = road(), media = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 360 } }), said = [];
  for (const [name, track] of [['a', media.getAudioTracks()[0]], ['v', media.getVideoTracks()[0]]]) said.push([name, up.addTransceiver(track, { direction: 'sendonly' })]);
  await up.setLocalDescription();
  const mine = await ask({ op: 'open', sdp: up.localDescription.sdp, tracks: said.map(([name, t]) => ({ name, mid: t.mid })) });
  if (!mine.ours) throw new Error('the group calls of this server go through another company');
  await up.setRemoteDescription({ type: 'answer', sdp: mine.sdp });
  // There is nothing to hand on until it has come.
  for (let i = 0; i < 100 && up.connectionState !== 'connected'; i++) await new Promise((r) => { setTimeout(r, 200); });
  if (up.connectionState !== 'connected') throw new Error(`what goes up does not arrive: ${up.connectionState}, ${up.iceConnectionState}`);
  window.__three = { ask, road, up, media };
  return mine.session;
}
/** In the page: those of the others, which the server offers. */
async function getOthers(sessions) {
  const { ask, road } = window.__three, down = road(), { session, ticket } = await ask({ op: 'open' });
  window.__three.down = down;
  const { sdp, tracks } = await ask({ op: 'pull', session, ticket, tracks: sessions.flatMap((s) => [{ session: s, name: 'a' }, { session: s, name: 'v' }]) });
  if (tracks.some((t) => t.error)) throw new Error(JSON.stringify(tracks));
  await down.setRemoteDescription({ type: 'offer', sdp }); await down.setLocalDescription();
  await ask({ op: 'answer', session, ticket, sdp: down.localDescription.sdp });
}
async function whatCame() {
  const { up, down } = window.__three, r = { voices: 0, sound: Infinity, seen: 0, pictures: Infinity, ways: [] };
  for (const pc of [up, down]) {
    const all = await pc.getStats();
    for (const x of all.values()) {
      if (x.type === 'inbound-rtp' && x.kind === 'audio') { r.voices++; r.sound = Math.min(r.sound, x.packetsReceived); }
      // «probator» is of nobody: the line with which the server measures the road (relay/sfu/src/sdp.mjs). It never has a picture.
      if (x.type === 'inbound-rtp' && x.kind === 'video' && x.mid !== 'probator') { r.seen++; r.pictures = Math.min(r.pictures, x.framesDecoded ?? 0); }
      if (x.type === 'candidate-pair' && x.nominated) r.ways.push(all.get(x.localCandidateId)?.candidateType);
    }
  }
  return r;
}

export async function threeAtOnce(pages, check) {
  const opened = [];
  for (const p of pages) opened.push(await p.evaluate(sendOnce));
  for (const [i, p] of pages.entries()) await p.evaluate(getOthers, opened.filter((_, j) => j !== i));
  let got = []; const come = () => got.length > 0 && got.every((g) => g.voices === 2 && g.sound > 50 && g.seen === 2 && g.pictures > 20);
  for (let i = 0; i < 40 && !come(); i++) { await new Promise((r) => { setTimeout(r, 1_000); }); got = await Promise.all(pages.map((p) => p.evaluate(whatCame))); }
  check('three at once get the voice and the picture of the other two, through the server of the group calls', come(), got.map((g) => `${g.voices} voices, ${g.sound} packets, ${g.seen} cameras, ${g.pictures} pictures`).join('; '));
  const ways = new Set(got.flatMap((g) => g.ways));
  check('and they reach it only by the relay of this server', ways.size === 1 && ways.has('relay'), [...ways].join(', '));
  for (const p of pages) await p.evaluate(() => { const t = window.__three; t.up.close(); t.down.close(); t.media.getTracks().forEach((x) => x.stop()); });
}
