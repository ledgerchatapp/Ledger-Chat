# Security changelog

Every change with security impact, one line each, newest first. A line names what changed, where,
and what it protects. Fixes made before this file existed are in `CHANGELOG.md`.

## 2026-12-31

- A server of one's own behind another proxy (`selfhost/door/Caddyfile`, `--mode behind`): the address of a visitor is read from the end of
  `X-Forwarded-For`, which is what that proxy wrote. It was read from the beginning, which the visitor writes, and the limits for each address could be
  avoided. ledgerchat.org and the other two modes were never affected.
- The relay of the calls of a server of one's own has one port open and not 16,385, and is no longer on the network of the machine (`selfhost/docker-compose.yml`).
- The copies of the single container are sealed before they leave, and their key is never printed (`selfhost/vault.mjs`, `selfhost/fly/deploy.mjs`).
- A server of one's own (`selfhost/`, `lib/site/self-host.ts`): accounts by signed invitation, spent once (`lib/selfhost/access.ts`), and closed when
  Redis or the database cannot answer. A sign-in made for ledgerchat.org is not accepted there (`lib/security/siweNonce.ts`). Protects a private server
  from strangers, and accounts from a look-alike one.
- When Redis does not answer, as in the first moment after a start, a session that was ended is taken as good for one second and not for 15
  (`lib/security/sessionRevocation.ts`). Found by putting somebody out of a server. It also happened on ledgerchat.org after each deploy.
- `POST /api/server/invite` is new and reads no identity: whoever opens an invitation has no account yet. 404 on ledgerchat.org.

## 2026-12-30

- The presence request no longer names the person whose chat is open (`hooks/useLedgerChatPresence.ts`, `lib/chat/presence-people.ts`).
  Protects who talks to whom from our own server.
- Presence is not stored for whoever chose Nobody, and what was stored is deleted (`app/api/chat/presence/route.ts`).
- When blocks cannot be read, presence answers 503 and shows nobody. Before, a block that could not be read was passed over.

## 2026-11-21

- `POST /api/user/profiles` returns only display name and photo, for at most 100 addresses, and
  needs a session, like `/api/user/search` (`app/api/user/profiles/route.ts`).
- Deleting a chat records a cut-off and a deletion time on the device and in the synced device
  state, so deleted messages are not shown again after a sync (`lib/chat/cleared-chats.ts`).
- The profile route answers 503 instead of success when the public profile could not be saved
  (`app/api/user/profile/route.ts`), so the app never says a photo is visible when it is not.
- Sign-in and device unlock show the exact message the wallet will sign, field by field, and warn
  when the website in a sign-in message is not the page in the address bar
  (`components/auth/SignaturePreview.tsx`). Protects against signing on a look-alike site.
- Call screens say "encrypted in transit" instead of "encrypted end to end", matching what
  DTLS-SRTP with a signalling server can claim (`components/chat/call/CallScreens.tsx`).
- Large files: each 16 MiB piece is bound to its position and to the number of pieces through
  AES-GCM associated data, and checked against its SHA-256 before decryption, so pieces cannot be
  reordered, repeated or dropped (`lib/chat/large-file.ts`). Large-file messages carry a key and
  are never previewed, moderated or copied as text (`lib/chat/remote-attachment.ts`).
- `security.txt` lists GitHub private vulnerability reporting first and points its policy to
  `/trust#disclosure`; the link to a page that did not exist was removed.
