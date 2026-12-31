# 1:1 calls: how they connect, recover and how to check them

Ledger Chat calls are peer to peer (WebRTC through PeerJS), encrypted with DTLS-SRTP between the two
browsers. No media server: the app never holds call audio or video. XMTP carries the ring, answer,
decline and hang-up signals; PeerJS carries the WebRTC offer, answer and candidates.

## Pieces

| Piece | Where | Purpose |
|---|---|---|
| Media settings | `lib/calls/media.ts` | Mic processing (echo cancellation, noise suppression, gain), 720p30 camera, Opus for speech (FEC, mono, 32 kbps), RED preferred, voice sent at high priority, ICE list, PeerServer options |
| Recovery and voice→video | `lib/calls/resume.ts` + `LedgerChatV2.tsx` | Make-before-break "resume" connections |
| TURN credentials | `GET /api/calls/ice` | Short-lived TURN credentials, signed-in sessions only |
| Call screens | `components/chat/call/CallScreens.tsx` | Clock and voice pulse that never re-render the chat |

### Recovery (network change, Wi-Fi ↔ mobile, a dropped path)

PeerJS never negotiates a running connection again, and closes it when ICE fails. So a new connection is dialled, and
since 26 Dec 2026 another path is asked for first on the connection that is there:

1. Three seconds in which nothing arrives on the path (1.2 s just after a change of network), ICE
   `disconnected` for 2.5 s, or the connection closing, starts a recovery on a running call
   (`lib/calls/network.ts`); the call is not ended. Screen: "Reconnecting…". A connection closed by the
   other device while the path was up waits 1.2 s first: its hang-up is on the way
   (`lib/calls/control.ts`).
2. The caller (or the side whose peer id changed) dials a new connection to the same person,
   `metadata.kind = 'resume'`. A new connection gathers fresh candidates on the new network. The person
   called dials too if nothing came in 1.5 s; if both did, `glareKeepsMine` decides. A dial nobody
   answers in 3 s replaces the signalling socket and is tried again.
3. The other side answers it only during that call and only from the same account's peer id.
4. When the new connection has a path (ICE connected, not only an answer), it replaces the old one,
   which is then closed.
   If the old path recovers first, it is kept and the attempt is dropped.
5. After 25 s without success, the call ends on both sides ("The call lost its connection").

**A new path on the same connection** (`lib/calls/repath.ts`, `NEXT_PUBLIC_CALL_REPATH`). Whoever sees the path lost
starts ICE again and says it to the other side through the signalling server, inside a CANDIDATE message: PeerJS closes
a connection when it reads a second OFFER for it. Only three things are believed in such a message, the ICE name, its
password and the candidates; the certificate of the call stays the one it started with, so the second encryption
(`lib/calls/seal`) sees no change. The new connection of step 2 is dialled anyway if the path does not come back in time:
four round trips and 0.3 s, never less than 1 s nor more than 4.5 s. The first of the two that has a path stays.
With an app that does not know this, the call goes on as in step 2.

**The voice tells first.** Pings can go on for seconds after the voice has stopped. When the voice had been arriving
steadily, 1.6 s without any is a lost path (`createSteadyMeter`). And when the path works and the voice does not come,
whatever the reason in the other browser, a new connection is dialled after 6 s, without a word on the screen and three
times in a call at most (`createVoiceWatch`).

**A connection that was not agreed whole is not touched.** Somebody who turns the camera on while the other dials a call
of voice has a camera in that connection that nobody agreed on. Neither the packets nor the path are changed there
(`answerable`, `lib/calls/sdp.ts`): trying cut the voice for good.

Losing the PeerJS signalling socket during a call no longer destroys the peer (that used to end
every call on a network change). The socket reconnects at once, then every second and later every 3 s,
with the same id and the page's own token, so the server gives the id back to it.

Hanging up, the microphone and the camera are told on the call's own data channel
(`lib/calls/control.ts`): "bye" goes before the close, and "Muted" and "Camera off" show on the other side.

### Coming back to the signalling server (26 Dec 2026)

Outside a call, a lost signalling socket comes back in its own time: 8 s on average the first time, spread
from 1 to 15 s, then 15, 30 and 60 s (`signallingRetryMs`, `lib/calls/peer-lifecycle.ts`); at once when this
device has just changed network; and not at all while it has none. Everyone loses the server at the same
instant when it restarts, and they used to come back 1.5 s later, all together, each with two more requests to
our site. Relay credentials are kept while they are good (`iceConfigFor`).

Nobody waits for that turn to call or to answer: both make the connection at once (`peerSoon`), and so does a
phone that starts to ring or an app that is opened again.

### A signalling socket that is open and dead (26 Dec 2026)

A phone that slept, or an operator that forgot the connection, leaves a socket that looks open and carries nothing.
Every call and every answer of that person was lost until the page was reloaded. `lib/calls/signalling-alive.ts`:

- before a call, before an answer, when a phone starts to ring and when the app is looked at again, the app says
  something to itself through the server. No echo in 2.5 s, or in three round trips if the network is slow, and the socket
  is made again. Anything heard from the server in the last 3 s counts as an echo;
- a socket that the server has not let in after 7 s is made again, and the next one has twice as long;
- an answer is said again if the socket came back while the call was still connecting: it may have been lost with the
  old one. The other side takes the first and ignores the second;
- whoever answered without a connection, only with the message, dials the caller back, and does it again every 5 s while
  nobody takes it.

### Which call a message belongs to

A call is rung and hung up directly between the devices, and again by a chat message that arrives later.
Offers, answers, declines and hang-ups carry the id of their call, and `lib/calls/call-ids.ts` keeps what
belongs to a finished call away from the next one: a declined call does not ring again when its message
arrives, and a late hang-up does not end the call that came after it.

### Who is on the other side, and the second encryption (26 Dec 2026)

WebRTC encrypts every call (DTLS-SRTP), with certificates the two browsers make and the signalling server
passes on. So whoever controls that server, or takes someone's id on it first, could put a certificate of
their own. And its key exchange is an elliptic curve in most browsers: a recording made today could be opened
the day a large quantum computer exists. `lib/calls/seal` closes both between two apps that have it:

1. The offer, a chat message (end-to-end encrypted, signed by the device), carries the fingerprint of the
   caller's certificate, 32 secret bytes, and public keys made for this call (P-256 and X-Wing, that is X25519
   with ML-KEM-768).
2. The person who answers replies on the connection itself, before anything else is said on it, with a second
   secret sealed to those keys and a proof made with both. The caller checks it against the certificate it
   really sees, and answers with its own proof.
3. Then every frame of voice, picture and shared screen is sealed before the browser sends it and opened after
   it arrives, in SFrame format (RFC 9605, AES-256-GCM), with a key for each stream and direction.

| What happens | What the call does |
|---|---|
| The certificate or the proof is of someone else | It ends, and says why |
| The signalling server changes the name of the call in the dial | The name is not signed, so it decides nothing. The certificate is compared with those in the offers that person signed in the last minute; their next offer is waited for 4 s, in case they loaded the page again, and then the call goes to the device that signed the last one |
| Two of their devices answer | The first whose proof holds stays. The connection with the other is closed |
| Someone answers for them and passes for an older app | It ends when the signed answer of the person arrives and names another certificate, some 4 s later. Until then that someone hears the caller |
| The other app is older, or its browser cannot do it | It goes on as before, on DTLS-SRTP. The call settings do not say otherwise |
| Safari or Firefox on either side | Who is there is confirmed; the second encryption is not used until it has been tested on real devices. On GitHub it works in both engines when it is put on from the start, as the app does. Put on a running call, the H.264 picture of one side stopped in WebKit |
| The offer arrives after answering | The worker that seals is in the call from the start and lets everything through; it seals when the offer comes. Put on later, some browsers leave it out (Chrome 143 to 158) |
| A browser says it seals and does not | Whoever sees that what arrives does not open, or does not go through the worker, says so within some 3.5 s. Both go on without the second encryption, with sound, and the settings only say that the device is confirmed |
| The network changes, or a camera or a screen is added | The new connection is sealed from its first frame. A connection with another certificate is not answered |

The microphone and the camera are held back until both have the keys (about one round trip), and for 1.5 s at
most; what the other side sends in clear meanwhile is still heard. `NEXT_PUBLIC_CALL_SEAL=0` turns all of this off, `20%` leaves it for one in five accounts.

What it does not do:

- An older app cannot prove who it is. Someone who took its place, or who answers for a person that never does,
  would be noticed only by what is missing: the call settings do not say the device is confirmed.
- The proofs rest on the signatures of the chat, which are not post-quantum: they protect recordings made
  today, not a call attacked by someone who already has a quantum computer.
- The first bytes of each picture stay readable (its size, and whether it is a complete one), because the
  browser needs them to cut it into packets (`lib/calls/seal/codec.ts`). So do the size and the time of each packet.
- It has had no external review.

### Weak networks (3G, the edge of coverage)

The browser lowers the picture by itself, and does it well down to a good 3G. Below that, each side
decides once a second what it sends (`lib/calls/adapt.ts`): everything, a small picture (180 lines, 12 a
second), or only the voice. A stopped picture is not a camera turned off: the other side reads "Video
paused: weak connection", yours says "Paused", and it comes back by itself. After a path that was lost, a
call starts again with the small picture. `NEXT_PUBLIC_CALL_ADAPT=0` turns this off.

The voice changes with it (`lib/calls/send.ts`, `NEXT_PUBLIC_CALL_PACKETS`, 26 Dec 2026). Each packet of voice carries
some 90 bytes of headers and seals, more than the voice in it, so on a narrow road fewer and longer packets leave room:

| | Voice | A packet every |
|---|---|---|
| everything | 32 kbps | 20 ms |
| small picture | 24 kbps | 40 ms |
| only the voice | 24 kbps | 60 ms |
| only the voice, and it does not fit | 16 kbps | 60 ms |

- The length of a packet is changed on the running call without saying anything to the other side: this browser
  describes its own side again and reads again the last description it had, with `a=ptime` added (`lib/calls/packets.ts`).
- Chrome fills an audio-only call with empty packets to measure the road, and more of them the worse it gets. A call
  without a picture does not need that measure, so it is not negotiated (`withoutProbes`, `lib/calls/sdp.ts`).
- Each side tells the other how much of its voice is being lost, on the call's data channel, instead of waiting for the
  browser's own report. One gap is not said, however long: it does not make a weak network.
- A network whose first round trip takes 0.9 s or more starts low and goes up, and not the other way round.

`scripts/ui/slow-link.mjs` slows one person's road to the relay (speed, queue, delay, losses in runs), with
the networks of Part 7 of `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`.

### Voice → video

The camera button is shown in voice calls. Turning it on adds a camera track and sends it on a
resume connection (`reason: 'upgrade'`); the voice keeps going on the old connection until the new
one carries the call. The other side sees the video and can turn on its own camera the same way.
If the other app cannot take it (an older version), the camera is turned off again and the voice
call goes on.

Both sides need this version for recovery, screen sharing and the switch to video. With an older
app on the other side, calls behave as before.

## Server variables (Railway)

TURN is what connects calls behind mobile carriers (CGNAT), strict routers and many public Wi-Fi
networks, and what "Hide my IP address in calls" relies on. Set ONE option, as server variables
(never `NEXT_PUBLIC_`):

| Option | Variables |
|---|---|
| Cloudflare Realtime TURN (recommended) | `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` |
| coturn with `static-auth-secret` | `TURN_URLS` (comma-separated `turn:`/`turns:` URLs), `TURN_SECRET` |
| Fixed credentials | `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` |

Credentials live 6 h; browsers fetch new ones 15 min before they expire, so long sessions keep
working TURN.

**Without any of these there is no relay at all.** The public `openrelayproject` relay that used to
be the fallback no longer allocates (every URL answers error 701, checked from ledgerchat.org on
12 Nov 2026), so it was removed: browsers get STUN only, ours if `NEXT_PUBLIC_STUN_URLS` names it (for instance
`stun:turn.example.org:3478`, with `relay/coturn`), else Cloudflare's. Google's was taken out on 31 December 2026. Two people on the same network, or behind
friendly routers, still connect directly; a phone on a mobile carrier usually does not. Such a call
now stays on "Connecting" and ends after 40 s with "The call couldn't connect through this
network" instead of a running clock over silence. The browser console says
`No TURN relay configured` when this is the reason.

Cloudflare Realtime TURN, step by step (free tier: 1,000 GB a month):

1. dash.cloudflare.com → Realtime → TURN Server → Create. Name it `ledger-chat`.
2. Copy the **Turn Token ID** and the **API Token** shown once.
3. Railway → humanity-ledger → Variables: `CLOUDFLARE_TURN_KEY_ID` = the token ID,
   `CLOUDFLARE_TURN_API_TOKEN` = the API token. Deploy.
4. Check: signed in, `/api/calls/ice` answers `"source":"cloudflare"`.

### Own signalling server (required before heavy traffic)

It is `relay/` in this repository, and since 31 December 2026 the only one: a call never goes out to the public PeerJS cloud, also
when ours does not answer. The app keeps trying, and whoever calls meanwhile reads «Calling is reconnecting. Try again in a moment.»; the other phone does not ring. The steps, the check (`scripts/calls/check-signalling.mjs`) and how to go back are in
`docs/runbooks/senal-propia.md`.

#### Background


The PeerJS library goes to its own free cloud when it is given no server, so the app always gives it one: `relay.ledgerchat.org`
unless the build says another (`peerServerOptions`, lib/calls/media.ts). The build variables are `NEXT_PUBLIC_PEERJS_HOST`, and if needed `NEXT_PUBLIC_PEERJS_PORT` (default 443),
`NEXT_PUBLIC_PEERJS_PATH` (default `/`; `/peerjs/` for our relay) and `NEXT_PUBLIC_PEERJS_KEY`. TLS is always used. All clients must use the same server: during the
switch, people on a page loaded before the deploy cannot reach people on the new one until they
reload.

Two people can be tried on one machine: `scripts/ui/calls-two-person.mjs` (CI: "Calls between two people").

## What the screen shows, state by state

| State | Screen |
|---|---|
| starting | From the tap: "Starting", while the microphone opens. Cancel sends nothing |
| calling | "Calling", with your own camera (mirrored) for a video call; Cancel stops the other phone ringing |
| ringing | Incoming call: Decline, Answer |
| connecting | The call screen with "Connecting" (it used to show the chat for up to 30 s) |
| active | Voice: name and clock; video: the other person's camera, yours small and mirrored |
| reconnecting | "Reconnecting…" (voice: under the name; video: a pill; minimised: the green bar) |
| voice refused by the browser (iOS) | "Tap to hear …" button above the controls |
| screen shared to you | Their screen over the call; it goes away as soon as they stop |

## Measurements

Each call records, on the device only (`lib/calls/metrics.ts`): time to the other person's stream
(`setupMs`), time to their voice playing (`firstAudioMs`), route (direct or relay) and round trip,
recoveries, and JavaScript memory every 30 s (Chrome and Edge). The last 10 calls are in
`sessionStorage["hl.call.metrics"]`; in the console, `window.__ledgerCalls` after a call ends. Since 26 Dec 2026 also
what was heard: how much of the other person's voice the browser had to invent, how long it was held back to smooth it,
and how much was lost (`voice`).

On the bench (`scripts/ui/calls-two-person.mjs`): `MEASURE=audio` or `video` with the networks to try measures calls,
`WHAT=return` the time without voice after a lost path, and `STORM=<stories> SEED=<n>` plays random stories of two people
calling, answering, hanging up and losing their network, and checks that nobody is left stuck.

## Validation checklist (two real devices)

Do each on two devices signed in as different accounts, with the browser console open where you can.

1. **TURN is served.** Signed in, open `/api/calls/ice`: `source` is `cloudflare` (or `coturn`,
   `static`) and `iceServers` has `turn:` URLs. `none` means no TURN is configured.
2. **Relay works.** Turn on Settings → "Hide my IP address in calls" on one side (relay only) and
   call. It must connect. In `chrome://webrtc-internals` the selected candidate pair is `relay`.
3. **Mobile ↔ Wi-Fi.** Phone on 4G/5G (Wi-Fi off), computer on Wi-Fi: voice and video calls connect,
   both hear each other, no echo.
4. **Time to first audio.** From tapping Answer to hearing the other person: target under 2 s on
   Wi-Fi, under 3 s through TURN.
5. **Network change.** During a call, switch the phone from Wi-Fi to mobile data. Expected:
   "Reconnecting…" then the call continues within a few seconds, same clock. If it cannot, it ends
   on both sides within 25 s.
6. **Voice → video.** In a voice call, tap the camera: the other side sees you within a few
   seconds; the voice is not interrupted. The other side taps its camera: both see each other.
7. **Screen sharing** (desktop): share in a voice call and in a video call; "Stop" and the browser's
   own stop button both end it; hang-up ends it.
8. **Loss.** In `chrome://webrtc-internals`, `inbound-rtp` (audio): `concealedSamples` stays low and
   `packetsLost` / `packetsReceived` under 2 % on a normal network. With RED negotiated (Chrome/Edge
   on both sides) the audio codec shows `red`.
9. **Hang-up and decline** end the call on both sides, and the call log shows the real duration.
10. **Measurements.** After each call, in the console, `window.__ledgerCalls.at(-1)`: `firstAudioMs`
    under 2000 on Wi-Fi, under 3000 through TURN; `heapMb` stays flat over a 30-minute call.
11. **Cancel while ringing.** Caller cancels: the callee's phone stops ringing at once.
12. **Devices released.** After a call the camera light is off and the browser shows no microphone
    in use.
13. **Ring anywhere.** The callee has another chat open, or the chat list, or Communities: the call
    rings with the caller's name; Answer opens the caller's chat. Decline and hang-up reach the caller.
14. **Hang up in any state.** Hang up while the other side is still "Connecting" or "Reconnecting":
    both screens close within a second (direct PeerJS signal, then XMTP for a device that was offline).
15. **Clock skew.** Set the caller's clock two minutes ahead: the call still rings.

## How many people

Measured on one machine with two processors (`scripts/load/signalling.mjs`, 26 Dec 2026), the relay and
18,000 people on it, each with an open socket:

| | "Still here" every 5 s (before) | Every 25 s (now) |
|---|---|---|
| Processor used by the relay, 30 calls a second | 8 % of one | 4.7 % of one |
| Memory for each person | 6.5 KB | 6.6 KB |
| An offer arrives in (half / 99 %) | 0.3 / 2.1 ms | 0.3 / 3.9 ms |

- 18,000 is the most this machine lets one program open, not the limit of the relay. By those numbers, 100,000
  people would need about 700 MB and a quarter of a processor; that has not been measured.
- `RELAY_PEER_MAX_CLIENTS` is 50,000 by default (it was 5,000). One address may hold one place in twenty; somebody with
  many addresses can still fill it.
- One relay is one process: people on two relays do not find each other. It holds nothing on disk, and a restart that
  takes seconds has everyone back within about 45 s.
- Media does not pass through it. With "Hide my IP address in calls" on, the media goes through TURN, which is
  paid by the gigabyte: about 0.5 MB a minute for each side of a voice call and up to 19 MB for video in HD.

## Group calls

Two ways, chosen for each pair of people and not for the whole call:

- **Through a server** (`lib/calls/sfu/`, since 28 Dec 2026), when both apps can and the app has the keys of a media server: ours or Cloudflare's.
- **One with one**, as described after it, with anybody whose app or browser cannot, and for everybody without the keys.

### Through a media server

Each person sends once, however many they are, and the server hands it on. What it hands on is closed by the app first.

| Piece | File | What it does |
| --- | --- | --- |
| Our server's side | `lib/calls/sfu/server.ts`, `POST /api/calls/sfu` | Holds the token. Five operations. A session is changed only by the account that opened it (HMAC ticket) |
| The two connections | `lib/calls/sfu/room.ts` | `up` is agreed once; `down` is always offered by the server, one exchange at a time |
| What closes and opens | `lib/calls/sfu/frames.worker.ts` | Every frame, SFrame format (RFC 9605). Without a key nothing leaves, and what does not open is dropped |
| Who can open what | `lib/calls/sfu/keys.ts` | A secret for each sender, given to each of the others one by one (P-256 and X-Wing) inside the group's encrypted conversation |
| What people's apps say | `lib/calls/sfu/said.ts` | Microphone, camera, screen, how loud, how large each one is shown: inside the sealed voice |
| Sizes | `lib/calls/sfu/layers.ts` | Camera 720/360/180 lines, screen in two; a size nobody shows is not made |
| This device in the call | `lib/calls/sfu/cloud.ts` | Joins it all and mends it |

- **Who comes in** cannot open what was said before (everybody takes their secret one step on). **Who goes** cannot open what
  is said after: everybody makes a new one, in use some 3.5 s later. No external review yet.
- **It starts with silence and black.** The microphone and the camera go in only when the browser has shown, stream by
  stream, that it passes them through the worker.
- **What the media server sees**, ours or Cloudflare's: addresses, timing, how much each one sends and in which sizes, and the first bytes of each picture
  (whether it is a whole one, its size). When somebody speaks can be told from how much they send. The browser's mark of how loud
  somebody speaks is taken out of the offer. **What our server sees**: which account opens a session and which it asks to
  receive; it writes neither down.
- **It mends itself.** A lost road is opened again and told to the others in one post (`move`). A track the server forgot is
  found out because the others say that they do not hear. When the app's server or the media server do not answer, what is already
  going goes on; when the sound stops too, the call goes on one with one.
- **There is no limit of people or of spending in the code**, by the operator's decision. There is one of requests for each
  account (600 a minute). What grows with the people is the posts of the keys: 8 people coming in are 44 posts and 75 KB, and it
  grows with the square, so some hundred people is where a tree of keys would be needed. XMTP groups hold 250.

- **What was said is not heard again.** Whoever carries the call can keep a sealed piece and give it again; the app of who hears it
  drops it (`lib/calls/sfu/frames.worker.ts`, 31 Dec 2026). The one exception: while a connection takes the place of another, the same
  piece is taken once by each, within two seconds.

**Our own (`relay/sfu`, 31 Dec 2026).** It speaks the same five orders as Cloudflare's, so nothing changes in the browser. `CALL_SFU_URL` and
`CALL_SFU_TOKEN` in the app, and it goes before Cloudflare's; badly written, there is none, and the call does not go to another company in
silence. The kit of `selfhost/` brings it. It needs a machine that takes UDP, and **Railway does not**, so ledgerchat.org needs one apart: how to set it up,
what it holds and what was tried, in [`relay/sfu/README.md`](../relay/sfu/README.md).

**Cloudflare's, to turn it on.** Cloudflare dashboard → Realtime → SFU → Create. Copy the App ID and the App token (it is not the TURN key).
Try them with `scripts/calls/check-sfu.mjs`. Railway → `CLOUDFLARE_SFU_APP_ID`, `CLOUDFLARE_SFU_APP_TOKEN`, and deploy. To turn it
off: delete either of them, which works at once, or `NEXT_PUBLIC_CALL_SFU=0` in the next build. Cost: $0.05 for each GB that goes
out, after 1,000 GB a month shared with TURN (Cloudflare's prices on 28 Dec 2026). One person who watches four in 360 lines gets
about 1.3 GB an hour.

`CLOUD=own PEOPLE=3 node scripts/calls/group-engines.mjs` plays it with real browsers and our server; `CLOUD=1`, with one that speaks as Cloudflare does
(`scripts/calls/sfu-lab.mjs`, on mediasoup); `CLOUD=real`, with the two keys in the environment, does it with Cloudflare.
Results: `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO_CLOUDFLARE.md`.

### One with one

A mesh: one connection between each two people, always through TURN, with the signal inside the group's own
end-to-end encrypted conversation (`lib/calls/group-call.ts`, `group-call-session.ts`). Since 27 Dec 2026:

- **What goes out is shared between everybody** (`lib/calls/group-send.ts`): the more people, the smaller each picture,
  so the whole stays near 1.2 Mbps for each person. The voice has priority, and silence is not sent (Opus DTX).
- **Nobody sends what nobody looks at.** Each device says of each person `want`: `big`, `small` or `none` (the call
  minimised, or the page hidden). `none` stops that picture at its source; the voice goes on.
- **A weak road** lowers only its own connection, with the rules of calls between two (`lib/calls/adapt.ts`).
- **A shared screen** goes where the camera went (`replaceTrack`), so nothing is negotiated again. It keeps 720 lines
  at least and loses pictures a second instead. `cam` is also true while it goes, so that an app from before shows it
  where the camera was.
- **A microphone that goes** (a Bluetooth headset that runs out) is opened again by itself. On computers the call lets
  you choose where the sound comes out; on phones the system does.

`PEOPLE=4 node scripts/calls/group-engines.mjs` plays it with real browsers and a real relay; `ROAD=P5` puts one person
on a bad 3G and `OLD=<checkout>` gives one of them an older app. Results: `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md`.

## Known limits

- PeerJS peer ids are derived from the account address and are not authenticated by the signalling
  server: someone who registers another person's id first can receive the direct ring meant for them. Between
  two apps with `lib/calls/seal` that person is found out and the call ends; with an older app it is not.
- A page cannot capture the screen in Chrome on Android, nor on iPhone and iPad before iOS 27: the share button is
  shown only where `getDisplayMedia` exists. On Android it needs the native app (MediaProjection), which does not do
  it yet. On a Mac the browser itself needs
  Screen Recording permission in System Settings; the error says so.
- The caller's address in the PeerJS metadata is a display hint until the XMTP offer (signed by the
  caller's XMTP identity) arrives; it is accepted only when it matches the PeerJS id the call came from.
