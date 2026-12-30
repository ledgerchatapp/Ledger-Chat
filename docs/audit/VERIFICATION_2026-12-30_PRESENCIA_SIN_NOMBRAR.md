# Presence without naming the chat, and Maximum privacy (30 December 2026)

Asked for by the operator: twenty ideas of privacy, made again against the code, and a start on them. The plan is `docs/plan/PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md`. This is its first piece.

## What it was
- `POST /api/chat/presence` carried `peerAddress`: the person whose chat was open. It went out when a chat was opened and every 25 to 27.5 seconds after, about 137 times an hour. Our server did not write it to the database, but it was told who was reading whom, and `presence:mutual:<a>:<b>` stayed in Redis for two minutes.
- Whoever chose Nobody still sent the same, and the last time was kept for 30 days.
- `privacy_profile_photo`, `privacy_bio` and `privacy_group_invites` are obeyed by the server and had their sheet in Settings. No row opened it.

## What it is
- `{ state, visibility, people: true }`, the same with a chat open or without one. The answer has every contact who has you back, without a block in either direction, and shows something. Each one goes by the first 16 letters of the address. At most 500, the most recent.
- Opening a chat asks nothing. What it shows can be up to 27.5 seconds old; before, it was asked at that moment.
- Nobody: said once, the server deletes the key, and silence until the choice changes. It counts at once, not at the next beat.
- A block, an accepted request or a new contact makes the list again at once. A removed contact, within two minutes, as before.
- The old way (`peerAddress`) still answers, for windows that were open before. It can go in 30 days.
- `lib/privacy/maximum.ts`: ten lines, twelve settings. It is read from the settings, so it cannot say «on» with one of them off. It does not touch disappearing messages or locks.

## Cost
For each beat: one write, one read of the list and one read of all the presences, against one write and three reads with a chat open. Without a chat open it was one write. The database: two or three queries every two minutes for each person who is there. **Not measured with load.**

## Evidence
- `test/unit/chat/presence-unnamed.test.ts` (9), the route with its real list. Without the check of blocks, of who has you back, of a new block, or of Nobody, it fails (tried one by one).
- `test/unit/chat/presence-unnamed.dom.test.ts` (9), the real hook. With the hook of main, 7 fail.
- `test/unit/privacy/maximum-privacy.dom.test.ts` (11), rules and screen with taps.
- All of `test/unit`: 8796 pass, 14 files fail. Run again on their own, with this change and without it, the same ones fail in both, for want of the Prisma client, which could not be downloaded there. `hostile-messages` measures time: it failed with everything running at once and passes alone.
- `tsc`: in the files that changed, only the errors of the missing Prisma client. `eslint`: 0 errors. `check:copy`, `check:patterns`, `check:brand`: pass. `check:chrome`: the same 2 findings as main.
- The new screen, looked at in Chrome at 500 px in Spanish and German, on its own.

## Not verified
- The whole app built and opened with this change: that machine ran out of memory. The row in Settings has not been seen in its place.
- Two real people, a phone, Safari and Firefox.
- A new device of whoever chose Nobody: until its settings arrive it may say that it is there. Task P1.5 of the plan.
- Deploying it: windows that stay open keep the old way until they are reloaded.
