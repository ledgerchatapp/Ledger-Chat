# Alerts with Ledger Chat closed

30 December 2026, version 1. Code: `lib/push/wake/`, `public/wake-sw.js`, `components/push/useWake.ts` and `relay/src/push.mjs`. Off until the relay offers it. Internal review only.

## 1. What it is for

A message travels over XMTP and stays there until the app of whoever receives it opens. Until this day the alert was asked for by the page of that person, so with the app closed nobody asked. Now whoever writes wakes the other person's devices, through a [Ledger Relay](../../relay/README.md), and the relay does not learn who wrote, to whom or what.

## 2. How

1. The device makes a push subscription of its own for this, under `/wake/`, with the key of the relay. It is not the one our server has for the account's own notices.
2. For each chat it makes a random token of 16 bytes. It gives the relay the first 16 bytes of the SHA-256 of each one, and whether it is paused (`PUT /v0/push/device`), under a secret that only the device has.
3. It gives the token to the chat, in a hidden message inside the encryption: `__SIGNAL_WAKE_V1__{"d":<device>,"t":<token>}`, with `"g":1` in a group. Old versions skip it, as every `__SIGNAL_`.
4. Whoever writes sends the message, and when it is out shows the relay the tokens it has for that chat (`POST /v0/push/wake {tokens, kind}`).
5. The relay sends a push that says «a message» or «a call», closed for that browser (RFC 8291), the same length both.
6. `public/wake-sw.js` shows «New message» or «Incoming call». With the app on the screen it shows nothing. With the app alive behind, it waits 2.5 seconds for the app's own alert, which can say the name if the person wants, and gives way to it.

## 3. Rules

- **A stranger gets no token.** In a chat of two it is given only where this person has written. In a group, when they open it. So the first message of somebody new does not ring with the app closed.
- **Muted, blocked and «Do not disturb» are paused in the relay**: the phone is not even woken. The list goes out when the app is left. Whoever is paused gets the same answer as anybody.
- **A token is of whoever sent it**: the encryption of the chat says who that is. It serves for that chat only, so muting a group does not mute its people.
- **There is one relay for everybody**, from the build. A token does not name one: otherwise a contact could send the app of another person to a server of theirs and learn its address.
- **Measure:** one message alert every two seconds for each token; ten at once and then one every six seconds; twenty at once for a device and then one every three. Calls have a measure of their own, so messages cannot silence them.
- **Time:** a message waits three days at the push service for a phone that is off, and the next one takes its place. A call, 30 seconds.
- **Signing out**, erasing the device or turning the alerts off tells the relay to forget it. A device that does not come back in 60 days is forgotten.
- The list is the device's: it sends all of it each time. A relay that lost its disk has everything again when each person opens the app, with the same tokens.

## 4. Who sees what

| Who | Sees | Does not see |
|---|---|---|
| The relay | A push address, hashes of random tokens, when each is used, for a message or a call, and the IP address of who asks. Several tokens used together are probably one group | An account, a name, a chat, a text |
| The push service (Google, Apple, Mozilla) | That this browser was woken, when, and for how long the alert is kept, which tells a call from a message | What it says, and who wrote |
| Our server | Nothing: it is another service. With this on, it no longer hears when a message comes in behind | |
| The other person | That this person has alerts on, on how many devices, and until 60 days ago | Whether they are muted or blocked |

**Limits, as they are.** The relay and our server are run by the same people: with the logs of both, times and IP addresses could be put together. The relay writes no address and no token in any log. The alert does not say who wrote, because nobody but the app could tell it.

## 5. What it does not do

- Ring like a phone call on a locked screen. A website cannot: it takes native code.
- Wake a phone whose maker closes everything in the background (some Xiaomi, Oppo or Huawei), or with alerts forbidden in the system.
- Group calls: decision E-05 is still open.

## 6. Checks

`test/unit/push/wake/` (two people with the real relay between them, and the worker in each state), `relay/test/cases.mjs` («push: …»), and by hand two Chrome 159 with the relay: `docs/audit/VERIFICATION_2026-12-30_AVISOS_APP_CERRADA.md`. Not verified: a real phone.
