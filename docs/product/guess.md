# Guess me (`/guess`)

28 December 2026. Five questions a day with four pictures each. You pick yours, somebody else tries to guess them, and then you guess
theirs. In Spanish it is «Adivíname». No external party has reviewed it, and it has not been tried on real phones yet: what has been
checked, and how, is in `docs/audit/VERIFICATION_2026-12-28_ADIVINAME.md`.

## 1. Where it lives, and why there

| Place | What it is for | Code |
|---|---|---|
| A line in the list of chats, under Private Notes | The daily way in. It is lit until the five of today are picked, and it can be taken off | `components/guess/GuessRow.tsx` |
| The + of each chat, and `/guess` in the message box | To send your five to the person you are talking to | `openGuess` in `lib/guess/open.ts` |
| A card in the conversation | To guess, and to see how it went, without leaving the chat | `components/guess/GuessCard.tsx` |
| The page `/guess` | For whoever arrives from X or WhatsApp with no account | `components/guess/GuessPage.tsx` |
| Settings, next to Overlap | To find it again | `components/chat/LedgerSettingsFull.tsx` |

The game needs two people, and a conversation already has them: that is its place. The line in the list is what makes it daily. It is
not a tab of its own: the bar at the bottom is for what the app is, not for a game.

Switch: `NEXT_PUBLIC_GUESS`, on for everybody. With `0` and a new deploy the first two rows and the last one go away; the page and the cards stay,
because links that people have already sent have to open.

## 2. The message is a link

In a chat, what is sent is `https://ledgerchat.org/guess#m…` and nothing else. There is no new type of message:

- An app that does not know the game yet shows a link that works.
- One pasted from X or WhatsApp becomes a card, and is played in the chat.
- A message with other words around the link stays as text.

The card is drawn only when the whole message is that link, with that host and a code that reads well (`readMessage`). The name on it is the
one the chat knows, never the one the link carries. A link sent to a chat carries no name.

## 3. The code

Eleven bytes and a name of up to 20, in letters and digits:

| Field | Bytes |
|---|---|
| Version (1) and what it carries: picks, an answer or both | 1 |
| Day, from 1 on 28 December 2026 | 2 |
| Whose: a random number for that day on that device | 2 |
| Whom it answers, or 0 | 2 |
| Five picks and five guesses, two bits each, covered with a number made from the day and the owner | 3 |
| Checksum | 1 |
| Name, as its owner wrote it | 0 to 20 |

The questions of a day and their pictures come out of its number (`roundsOf`), so nobody has to be asked for them. **Codes carry the place of
a picture, not the picture**: moving anything in `lib/guess/questions.ts` changes what links already sent mean. A test holds the first year.

## 4. What it protects, and what it does not

- What comes after the `#` is not sent to a server by a browser. The app or the site where the link is posted does see it whole.
- **The picks are covered, not encrypted.** Whoever reads the code can uncover them before guessing. The page says so. Keeping them closed until
  the other person has answered would need both to be connected at once, or a server.
- Anybody can write an answer by hand. It is a game: nothing depends on it.
- Inside a chat, the link goes end-to-end encrypted like any other message.
- Who guesses whom, with names, is on the device only (`lib/guess/store.ts`). Signing out and «Delete all data» take it away.
- A post made from a chat does not say the name of the other person or carry their five.

## 5. With no internet

The page is kept by the service worker when it is opened, like `/direct` (`public/sw.js`), and works between two phones by QR code or by
handing over the phone. In the chat, a message written with no internet waits as any other.

## 6. Countries

`/guess` opens where the chat does not, like `/play` (`lib/security/geoPolicy.ts`): it has no account, no payment and no API. The chat stays closed there.
