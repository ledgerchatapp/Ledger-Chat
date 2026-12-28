# Direct link: specification, version 1

28 December 2026. Messages, voice and video between two devices of the same network, with no internet and no server, in the browser: `/direct`.
Code: `lib/direct/`, `components/direct/`, `app/direct/`. No external party has reviewed it, and it has not been tried on real phones: what has been
checked, and how, is in `docs/audit/VERIFICATION_2026-12-28_ENLACE_DIRECTO.md`.

## 1. Why it is not Bluetooth

A web page cannot reach another web page by Bluetooth. Safari gives pages no Bluetooth on any iPhone, and Chrome only lets a page look for devices, not be
found, so two pages never meet. In the Android app there is Bluetooth (`NEARBY_SPEC.md`). In a browser, what there is without a server is WebRTC over the local
network: a Wi-Fi, also one with no internet, or the hotspot of one of the two.

## 2. The code

Each device shows a QR code and looks for the other's with its camera. In it, as bytes in base 45 after `LCD1:`:

| Field | Bytes |
|---|---|
| Kind: 1 offer, 2 answer | 1 |
| Number of the link. An answer carries the one of its offer | 8 |
| SHA-256 of the certificate | 32 |
| ICE name and password, each with its length | about 30 |
| Up to 6 places: kind, address (IPv4, IPv6 or the hidden name of the browser), port | 7 or 19 each |

Some 124 characters with one place. There is one way to write each code, and any other is refused. A place outside the private ranges is refused too: a code stuck
on a wall cannot make a device call somebody on the internet.

## 3. Opening the link

Both show an offer. Whoever reads an offer shows its answer. Whoever reads the answer to its own offer opens the link. If both answered at once, the offer with the
higher number stays, and both know which. The answer may be read much later: the first device answers for its address while it waits.

Who is at the other end is the device whose screen was read: WebRTC ends the link if the certificate is not the one of the code. Reading somebody's code does not
open a link with them until they read yours.

## 4. What goes through it

A data channel, with one JSON for each thing: a message, its receipt, and for a call `ring`, `take`, `end` and the description of the media. The microphone and the
camera are asked for when the person calls or answers, and nothing of them is sent before the other one says yes. Only the device that made the offer changes the
connection, so the two never do it at once; after the first call nothing has to be agreed again.

It is encrypted by WebRTC: DTLS for the messages, SRTP for voice and picture. No server of ours or of anybody takes part: `iceServers` is empty.

The description of a call travels by the link, and it is not trusted: it is taken only with the certificate of the code that was read, and the addresses in it are
left out (`sameDevice`), so the other device cannot send this one anywhere. More than 400 things in ten seconds are not listened to.

Nothing is kept. Messages live in the page and go when it is closed.

### When the other device is not heard

- Some 5 seconds: «weak signal». Some 20 more: «waiting for the other device», and the call ends. The connection is not closed: a phone that was locked, or somebody
  who went away and comes back, picks it up by itself, and what was written meanwhile goes then.
- If it does not come back, both can read their codes again. Each page has one certificate for as long as it is open, so the same device is recognised: what had not
  arrived goes. If it is another device, or the same one with its page opened again, the earlier messages are deleted and it says so. They were for somebody else.

## 5. With no network

The service worker keeps `/direct` and the files it names the first time it is opened with internet, and again in each new version (`public/sw.js`). The chat asks for it
too, 20 seconds after it opens, but not on mobile data or with a slow network (`lib/direct/keep.ts`). With no internet the chat offers it only if it is kept.

## 6. What it does not do

- **It needs the same network.** Without it, both codes are read and nothing happens: 8 seconds later the device that read the answer says so. Many hotels, planes and offices keep the devices of their Wi-Fi apart: there it does not connect.
- **It does not say who the person is.** It says that it is the device in front of you. It is not tied to an account.
- **The keys are classical** (ECDH and ECDSA P-256 in DTLS). Somebody who records the Wi-Fi today and has a quantum computer one day could read it. The encrypted chat
  does protect from that.
- **An iPhone that locks, or that goes to another app, stops it** until it is opened again, and a call ends. The screen is kept awake while there is a link. If the
  iPhone throws the page away meanwhile, the codes have to be read again.
