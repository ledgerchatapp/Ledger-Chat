# The sounds of the chat (30 December 2026)

Asked for by the operator: no shrill noise while typing, the sound of the keys of an iPhone in its place, and a sound for everything that has one in iMessage.

## What it was
- "Keyboard sound" played a square wave of 800 Hz for 30 ms on every key, also on Shift, on the arrows and on Ctrl+C. 18 % of its energy was above 2.2 kHz.
- On an iPhone it played on top of the sound that its own keyboard makes.
- A photo, a reply, a sticker or a voice message arrived in silence (their text starts with `__`). So did any message of another chat with the app in front, if the alerts of the system were off.
- Turning "Message sound" on asked for `/sounds/toggle_on.mp3`, which does not exist.

## What it is
- `lib/utils/chat-sounds.ts` makes ten sounds, sample by sample: three keys (letter, delete, wide), sent, received, another chat, reaction, and a voice message that starts, ends or is discarded. `lib/utils/sounds.ts` plays them with one AudioContext.
- **They are ours, not Apple's.** The recordings of iOS and iMessage belong to Apple and there is no licence to ship them; none was copied, sampled or traced.
- On iPhone and iPad the page plays nothing on a key: what is heard is the keyboard of the device.
- "Message sound" turns off everything but the keys and the calls. "Keyboard sound" stays off by default.
- In front, the alert of the system comes without its own sound: one message, one sound.

## Evidence
- `test/unit/chat/chat-sounds.test.ts` (22): level, length, edges, energy above 2.2 kHz (under 4 % in the three keys, 2 to 3 % measured), which keys sound, iPhone and iPad, settings, thirty messages at once, a page that may not sound yet.
- Unit tests of settings, i18n, chat, ops, perf, communities, notifications, direct, calls, docs, audit, brand, design and net: 3400 pass. Three files fail for want of the Prisma client, which could not be downloaded there.
- `tsc`: no error in the files that changed; those that remain come from the same missing client. `eslint`: 0 errors. `check:copy`, `check:patterns`, `check:brand`: pass. `check:chrome`: the same 2 findings as main.
- The same samples played in Chrome from a test page.

## Not verified
- Nobody has judged them by ear yet. The whole app was not built nor opened with these changes.
- A real iPhone, an Android phone, Safari and Firefox; a voice message recorded with speakers on (the start sound could be heard in it).
