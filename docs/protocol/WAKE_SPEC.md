# Alerts with Ledger Chat closed

30 December 2026, version 2 (relay 0.4.0). Code: `lib/push/wake/`, `public/wake-sw.js`, `components/push/`, `scripts/android/java/call/` and `relay/src/push.mjs`. On in `relay.ledgerchat.org` since that day. Internal review only.

## 1. What it is for

A message travels over XMTP and stays there until the app of whoever receives it opens. Until this day the alert was asked for by the page of that person, so with the app closed nobody asked. Now whoever writes wakes the other person's devices, through a [Ledger Relay](../../relay/README.md), and the relay does not learn who wrote, to whom or what.

## 2. How

1. The device makes a push subscription of its own for this, under `/wake/`, with the key of the relay. It is not the one our server has for the account's own notices.
2. For each chat it makes a random token of 16 bytes. It gives the relay the first 16 bytes of the SHA-256 of each one, and whether it is paused (`PUT /v0/push/device`), under a secret that only the device has.
3. It gives the token to the chat, in a hidden message inside the encryption: `__SIGNAL_WAKE_V1__{"d":<device>,"t":<token>}`, with `"g":1` in a group. Old versions skip it, as every `__SIGNAL_`.
4. Whoever writes sends the message, and when it is out shows the relay the tokens it has for that chat (`POST /v0/push/wake {tokens, kind, call?}`). If the relay does not take it, it is asked again for a minute; for a call, only while it rings.
5. The relay sends a push closed for that browser (RFC 8291): `{"k":kind,"w":waker,"n":call}`. `w` is the hash of the token that it was asked with. Every kind has the same length.
6. The app leaves a **book** on the device: which chat each waker is of, and the name, only if the person lets the alerts say it (`lib/push/wake/book.ts`). `public/wake-sw.js` reads it and says «Ana · Wrote to you», or «New message». The relay cannot, and nobody asks it to.
7. With the app on the screen it shows nothing; in Safari, which takes the right away for a push that leaves nothing, one line without sound for a second. With the app alive behind, it waits 2.5 seconds for the app's own alert and gives way to it.

| `k` | What | Who asks | How long the push service keeps it |
|---|---|---|---|
| `m` | A message | Whoever wrote | 3 days |
| `c` | A call rings | Whoever calls | 60 s, as long as they call |
| `o` | Nobody picked up | Whoever called, when they hang up or give up | 3 days, in the place of the call that did not arrive |
| `t` | Somebody picked up, or said no | Whoever called | 60 s |
| `g` | A group call begins | Whoever begins it | 10 minutes |
| `x` | «Try it», in Settings | The device itself, with its secret | 60 s |

**A call.** `n` is made from the id of the call, which goes inside the encryption: 8 bytes of its SHA-256. The relay passes an end only to a device where that call rang through that token, once, and for two minutes. The worker shows the alert again every 8 seconds, until somebody deals with it, its end comes or a minute goes by.

- **Decline** says it to whoever calls through the server that set the call up, with a connection that carries only «decline», as the app does. No page is opened.
- **Answer** opens the chat and leaves word on the device (`/__wake/answer`). The app answers that call by itself only if it could already use the microphone, once, and within 90 seconds. An address or a message of another page cannot make it answer.
- **In the app of Android** the alert of a call is drawn by the app (`Ring.java`): the ring of the phone, over the lock, Answer and Decline. Chrome gives it the alert; there is no Firebase and no other token. Answering unlocks the phone, because it is the page that talks.

## 3. Rules

- **A stranger gets no token.** In a chat of two it is given only where this person has written, has called or has answered a call. In a group, when they open it. So the first message of somebody new does not ring with the app closed.
- **A new device is answered.** A token from a device that this one had not heard of means that the other person has a new phone, which has none of our tokens and reads nothing of before. If they had one, they are given it again, the same, within seconds (31 December 2026). Not in groups, where everybody would answer at once: there, and for a new device with its alerts off, it is given again after a week.
- **Muted and blocked are paused in the relay** (`1`): the phone is not even woken. **«Do not disturb» rests the messages and not the calls** (`2`), which is what Settings says. The list goes out when the app is left. Whoever is paused gets the same answer as anybody.
- **A token is of whoever sent it**: the encryption of the chat says who that is. It serves for that chat only, so muting a group does not mute its people.
- **There is one relay for everybody**, from the build. A token does not name one: otherwise a contact could send the app of another person to a server of theirs and learn its address.
- **Measure:** one message alert every two seconds for each token; ten at once and then one every six seconds; twenty at once for a device and then one every three. After a flood, the last one is told too. Calls have a measure of their own, so messages cannot silence them.
- **No silent no:** what Google, Apple, Mozilla or Microsoft answer is counted by service and code, with nothing of anybody (`/metrics`), and a refusal goes to the log once a minute. A 429 or a 5xx is asked again.
- **Time:** a message waits three days at the push service for a phone that is off, and the next one takes its place. A call, 30 seconds.
- **Signing out**, erasing the device or turning the alerts off tells the relay to forget it, and burns the book. A device that does not come back in 60 days is forgotten.
- The list is the device's: it sends all of it each time. A relay that lost its disk has everything again when each person opens the app, with the same tokens.

## 4. Who sees what

| Who | Sees | Does not see |
|---|---|---|
| The relay | A push address, hashes of random tokens, when each is used, for a message or a call, when a call stops ringing and whether it was picked up, and the IP address of who asks. Several tokens used together are probably one group | An account, a name, a chat, a text, the id of a call |
| The push service (Google, Apple, Mozilla) | That this browser was woken, when, and for how long the alert is kept, which tells a call from a message | What it says, and who wrote |
| Our server | Nothing: it is another service. With this on, it no longer hears when a message comes in behind | |
| The other person | That this person has alerts on, on how many devices, and until 60 days ago | Whether they are muted or blocked |

**Limits, as they are.** The relay and our server are run by the same people: with the logs of both, times and IP addresses could be put together. The relay writes no address and no token in any log. The book is on the device in the clear, as the list of chats is: whoever opens the browser of that person reads both.

## 5. What it does not do

- Ring like a phone call on an iPhone. A website cannot: the alert has the sound of the system. It takes a native app (`docs/plan/PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md`, F5 and F6).
- Take away the alert of a message that was read on another device.
- Tell of every chat after a day without network: the push service keeps one alert of messages, the last.
- Wake a phone whose maker closes everything in the background (some Xiaomi, Oppo or Huawei), or with alerts forbidden in the system.

## 6. Checks

`test/unit/push/wake/` (two people with the real relay between them, and the worker in each state), `relay/test/cases.mjs` («push: …»), `scripts/ui/wake-alerts.mjs` (a real Chrome, the real worker, the real relay and a real PeerJS), and `RingTest.java` for Android. `docs/audit/VERIFICATION_2026-12-30_SUENA_CERRADO.md`. Not verified: a real phone.
