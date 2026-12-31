# Threat model

21 November 2026. Scope: Ledger Chat as it runs today (ground truth in the state-of-the-project
prompt of the same date). STRIDE for security, LINDDUN for privacy, one table per component.
Each row says what is in place and what is not yet. Published summary: `/security#threats`.

Legend for status: **In place**, **Partial**, **Not yet**.

## Actors

| Actor | Capability assumed |
|---|---|
| Network observer | Sees traffic to and from the device, its timing and size |
| Our server, compromised or compelled | Everything Postgres, Redis and the app logs hold; can serve modified JavaScript |
| A third party in the path | XMTP nodes, Aztec sequencer and provers, TURN, push services, Reown relay |
| A malicious contact | Can send any message and announce any address |
| A phishing site | Can ask the wallet to sign anything |
| A thief with an unlocked device | Has the browser profile |

## Sign-in (SIWE, server session)

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Signature replayed or phished | Spoofing | Server nonce in an httpOnly cookie; domain checked; the screen shows every field and the domain check | In place |
| Session stolen | Spoofing, Elevation | httpOnly cookie, server check per route | In place |
| Server links wallet to sessions and IPs | Linkability, Identifiability | Shorter, device-bound sessions | Not yet |

## Direct and group messages (XMTP, MLS)

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Content read in transit or on nodes | Information disclosure | MLS (RFC 9420) end-to-end encryption | In place |
| Content read on a stolen device | Information disclosure | The device's own lock and disk encryption; app PIN in front of the screen. The local copy of the messages is **not encrypted** by the SDK (`docs/security/XMTP_DB_KEY.md`) | Not addressed in the app |
| Someone else on a new device of the account | Spoofing | The new device has to be vouched for by one the contact knew, by two people both know, or by the same document; paying from the chat waits (`docs/design/SAME_PERSON.md`). Not the first time, and not in groups | Partial |
| The server says that a username is another person's account | Spoofing, Tampering | A log of names that can only grow, checked on the device before a chat opens; the owner is told if the name pointed elsewhere (`docs/security/NAME_TRANSPARENCY.md`). Off until the operator sets its key. Two contacts compare what they saw inside their chat. A link that names another person is not caught yet | Not yet (code ready) |
| Who talks to whom, when | Linkability, Detectability | XMTP sees inbox pairs and timing. A laboratory that hides the pair, not the timing, runs at `/lab` and is not connected to the chats (`docs/research/BLIND_MAILBOXES.md`) | Not addressed |
| Modified client served by our server | Tampering | Each build publishes the hashes of what it gives, and anybody can build it again and compare (`docs/ops/reproducible-builds.md`). A server that lies to one person only is not caught | Partial |

## Calls (WebRTC, TURN, signalling)

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Media read in transit | Information disclosure | DTLS-SRTP between the two devices | In place |
| Signalling swaps fingerprints | Tampering, Spoofing | Ringing over XMTP; no fingerprint verification shown to people | Partial |
| Call metadata at the signalling server | Linkability | Ours and only ours since 31 December 2026 (`lib/calls/media.ts`). It still sees a name made with the address of the account | A random name for each session (P1.3) |
| TURN abuse | Denial of service | Credentials that last six hours. With Cloudflare one set serves every signed-in caller for its first three hours, so one person's use cannot be told from another's (`app/api/calls/ice/route.ts`) | Partial |
| Group call read by the media server | Information disclosure | Each frame is closed in the app (SFrame) with a secret of its sender, given one by one inside the group's encrypted conversation; without a key nothing leaves (`lib/calls/sfu/frames.worker.ts`) | In place, no external review |
| Who speaks and when, told from the traffic of a group call | Linkability | The browser's loudness mark is taken out; how much each one sends still tells it | Partial |
| Somebody in the group listens to a call without being in it | Information disclosure | The secrets go only to those in the call, never to the group | In place |
| Somebody in the call, with the server's help, sends as another | Spoofing | Whoever can open a sender's frames could also close them: the frames are not signed | Not yet |
| Our key of the media server is used by others | Denial of service, cost | The token stays in our server; sessions need an account; a ticket ties each to its account; 600 requests a minute. No spending limit, by the operator's decision | Partial |

## Attachments and large files

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Storage reads files | Information disclosure | AES-256-GCM on the device; key only in the MLS message | In place |
| Pieces reordered, dropped or swapped | Tampering | Associated data binds index and count; SHA-256 per piece | In place |
| Recipient's IP leaked to a host chosen by the sender | Linkability | Only same-origin attachment URLs are accepted | In place |
| Plaintext uploaded by a buggy client | Information disclosure | Server and relay refuse known file signatures | In place |

## Contacts, communities, Status, push

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Server is told which chat somebody has open | Linkability | The app asks for the presence of all its contacts with the same words, whatever is open, and says nothing more once last seen is on Nobody (`hooks/useLedgerChatPresence.ts`, 30 December 2026). Older windows keep naming the person until they are reloaded | In place |
| Server reads the social graph | Disclosure, Linkability | Contacts on the device, communities and Status on MLS | Not yet |
| Server reads community posts and Status | Information disclosure | Same; stated on the community screen and the landing | Not yet |
| Push reveals sender | Linkability | Opaque wake-ups | Not yet |

## Private payments (Aztec)

| Threat | STRIDE / LINDDUN | Control | Status |
|---|---|---|---|
| Amount or recipient visible on chain | Disclosure | Notes and nullifiers, proof built on the device | In place |
| Fee payer links transactions | Linkability | Private fee payment through an FPC | Not yet |
| Paying an address the contact does not control | Spoofing | Network-bound peer binding before value moves | In place |
| Contract bug | Tampering, Elevation | Internal review, TXE tests, caps per payment, no escrow or streams on Alpha | Partial |
| Lost device | Denial of service | Keys re-derived from the wallet signature; passkeys | Partial |

## Ledger Relay (in design, not deployed)

See `docs/design/ledger-relay.md`, section "Failure modes".

## Review

This model is a draft by the maintainers. It needs an outside reviewer before it is relied on.
