# Nearby messages: specification, version 1

28 December 2026. Messages of the encrypted chat that go by Bluetooth, from phone to phone, when there is no internet.
Code: `lib/nearby/`, `components/nearby/`, `app/nearby/` (the page) and `scripts/android/java/near/` (the app). No external party has
reviewed it, and it has not been tried on real phones yet: what has been checked, and how, is in
`docs/audit/VERIFICATION_2026-12-28_CERCA.md`.

## 1. Who does what

| Piece | Knows | Does not know |
|---|---|---|
| The page (in the browser engine) | the keys, the texts, the contacts | who is near |
| The Android app | closed notes of 362 bytes, and 8-byte marks of the ones it must hand over | keys, texts, names, accounts |
| The phone of somebody else | closed notes | whose they are, who wrote them, what they say |
| Our server | that two people exchanged a sealed key message in their encrypted chat, as it knows of any message | that Nearby exists for them |

The page and the app talk through the `postMessage` channel of Trusted Web Activities. Chrome opens it only after it checks in
`/.well-known/assetlinks.json` that the app belongs to the site. The page accepts a port only from the origin
`android-app://ledgerchat.org/org.ledgerchat.app`, which no web page can put on a message; the app listens only to messages that Chrome
marks with the origin `https://ledgerchat.org`.

It is off until the person turns it on, in a screen of the app that says what it does, and then in Android's own permission question.
It is also turned on for each contact, by both people. It works in the Android app only: no browser and no iPhone page can do this.

## 2. Keys, once, with internet

Inside the encrypted chat of two people, and never shown in it:

- `hl.near_key {device, phone, sign, pub, until}`: a question, with a new key pair, P-256 and X-Wing (`lib/crypto/hybrid-seal.ts`), and an
  Ed25519 key. It lasts 14 days.
- `hl.near_root {to, phone, enc, iv, box}`: the answer, 48 random bytes and an Ed25519 key, closed for `pub`.

The seal binds the names of both in the encrypted chat, both phones and every key. A message with a field more, a field less, or written another
way is refused. An answer serves for one question. The encrypted chat says who sent each one: that is what ties a key to a person. A group cannot
use it, and a question from somebody who has not been turned on only marks that they asked.

Keys are renewed when they are 14 days old or have closed 200 notes, with the chat open and internet. The old ones still read what is on its
way for 4 days. After 56 days without renewing, nothing more is written with them.

## 3. Notes

The format is that of Ledger Zero, version 1 (`github.com/ledgerchatapp/Ledger-Zero`, `docs/SPEC.md`, `Session::from_group`), so there is one format
with two implementations, checked against each other in `test/unit/nearby/note.test.ts`. A note is always 362 bytes. Each one has its own
key, from a chain of HKDF-SHA384, that is erased when the note is opened or closed: AES-256-GCM outside, an Ed25519 signature inside, and an
8-byte mark in the clear that only the two people can foresee and that is used once.

Inside there is text, and only two things: `m1|id|time|top|words` and `a1|top|id|id…`, which says that those arrived. **Only words go by Bluetooth.**
Whatever the chat reads as something else (calls, payments, cards, reactions, files) is not sent, and is refused on arrival even from a contact.
Up to 1,896 bytes of text, in at most 8 notes.

Whoever writes stops 16 notes before the window of the reader (512), and goes on when the other person answers.

## 4. What two phones say to each other

Bluetooth Low Energy, service `4c53d146-ccfa-4571-ad76-939ae819ca39`. Android changes the address of the phone by itself. No name is announced.
Four frames, each with one way to write it:

| Frame | Content |
|---|---|
| `HELLO` | version and a number chosen for this run, so that two links with the same phone become one |
| `HAVE` | up to 60 note numbers it carries |
| `WANT` | up to 60 it asks for |
| `CARRY` | one note, its last minute and its stamp |

The number of a note is the start of the SHA-256 of the note and its last minute. The stamp is 16 zero bits of SHA-256 over the note, its last minute
and a counter: about 65,000 hashes for whoever writes, one for whoever checks. It makes flooding cost something. It does not make it impossible.

### How far

What the radio does about distance is in `near/Reach.java`. Bluetooth LE has three ways of sending, and two phones only use what both have:

| Way | When | What it gives |
|---|---|---|
| 2M | very near, from -58 dBm | half the time on the air |
| 1M | in between | what every phone has |
| Coded, S8 | from -86 dBm down | every bit said eight times: much slower, understood from further away |

A phone with the third one is also announced in it, at another address, and looks for others in both. So the same phone can be found twice, and the number of
`HELLO` leaves one link, as with any other pair. The phone that opened a link measures the signal every two seconds and asks for the change before the signal is
lost. It believes at once that a phone goes away and slowly that it comes back. What the other phone refuses is asked once.

When a link is lost, the phone looks for others as hard as it can for 45 seconds and calls again after one. A link that is cut loses no message: a note
stays on the shelf until its last minute, and goes on by the next link. Nobody can promise that the signal is never cut: bodies, walls and other radios cut it.

## 5. The mesh

Each phone says what it has, asks for what it lacks and gives what it is asked for. It takes a note once. There is no count of steps, on purpose: a
count tells who wrote the note, and a phone that lies about it stops the notes of others. What ends a note is its last minute, at most 72 hours.

| Limit | Value |
|---|---|
| Notes of others that are carried | 2,000 (about 0.8 MB), at most 500 from one link |
| Notes of our own waiting | 400 |
| Notes for this person waiting for the page | 512 |
| Asked of one link at a time | 32 |
| Speed of one link | 300 at once, then 2 each second |
| Links | 3 out, 4 in |
| A link that breaks the rules three times | closed, and that address is left for 10 minutes |

A note that was not asked for is not taken. The shelf is kept in the app's own folder, out of backups, and is deleted when Nearby is turned off.

## 6. One message, two ways

With no internet, a message goes by Bluetooth and also stays in the outbox of the chat (`lib/chat/outbox.ts`), which sends it when there is internet:
so it reaches the other devices of the person, and stays in the history. On the other side they are one message: same sender, same words, not
older. Whichever comes second takes the place of the first, and each copy answers for one message only.

What this phone keeps is in the IndexedDB `hl-near-v1`, closed with AES-256-GCM under a key the browser made and does not give out. A text and the key
that opened it change in one transaction. It is kept for 30 days, a disappearing message for as long as it says; deleting a message in the chat deletes it
here, and takes it back from the app if it had not left. Signing out deletes everything and tells the app to stop.

`/nearby` opens with no network: the service worker keeps that page and the files it names (`public/sw.js`, `NEARBY`).

## 7. What it does not protect from

- **Being seen to use it.** The service number is always the same: whoever is close with a receiver knows that a phone near them has Nearby on, not whose.
- **Being recognised for a while.** The list of notes a phone carries changes slowly. Somebody who connects to it in two places on the same day can tell that it is
  the same phone.
- **A guess of who wrote.** The first phone that announces a note is likely to have written it, or to have met whoever did. Whoever has receivers all over a
  place can narrow it down.
- **Jamming and flooding.** Anyone can cover Bluetooth with noise. Many devices together can fill the shelves of the phones around them. The limits of §5
  keep one link from doing it alone.
- **The hour of a message** says what the phone of whoever wrote it says.
- **A phone that is lost unlocked.** As in the chat: the lock of the app and of the phone.
- **Signatures are classical** (Ed25519). The secrecy is behind ML-KEM-768 together with P-256 and X25519; that a note is authentic, against somebody with a
  quantum computer at that moment, rests on the shared secret and not on the signature.

It is not an emergency service: nobody can say that a message will arrive. It depends on somebody with Nearby on being on the way.
