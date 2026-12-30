# Ledger Relay

`Status: reference implementation v0.4.0. relay.ledgerchat.org runs it for Ledger Chat: calls since 25 December 2026, alerts since 30 December 2026. Internal review only.`

Ledger Relay is a small, stateless service that anyone can run: a company on its own domain, a community, or Ledger Chat. It carries only what Ledger Chat cannot end-to-end encrypt away, and never plaintext:

| Capability | What it does | What the relay can see |
|---|---|---|
| TURN credentials | Hands out short-lived credentials for a coturn server, so calls work across strict networks | That a client asked, and when. The username carries no identity |
| Signalling | PeerJS-compatible WebSocket hub for call set-up, as a fallback to ringing over XMTP | Peer ids (derived by the app, no wallet address), timing, and the SDP the two browsers exchange |
| Encrypted files | Stores ciphertext addressed by its SHA-256, deleted on expiry | Opaque bytes, their size and the time of upload and download |
| Notifications | Wakes a device whose app is closed: «a message» or «a call», and nothing else ([protocol](../docs/protocol/WAKE_SPEC.md)) | A push endpoint, hashes of random tokens, and the time and address of each wake |

It never sees message content, keys, wallet addresses or amounts, and **it never carries payments**: those are proved on the user's device and settle on Aztec Network.

The design rationale, trust boundaries and failure modes are in [`docs/design/ledger-relay.md`](../docs/design/ledger-relay.md).

## Run your own relay

You need a host with a public address, Docker, and a TLS certificate for the relay's domain (browsers only talk to `https` and `wss`).

1. Copy the configuration and fill it in:

   ```sh
   cd relay
   cp .env.example .env
   ```

   Set `RELAY_TURN_SECRET` to a long random value, `RELAY_TURN_URLS` to your host, and `RELAY_ALLOWED_ORIGINS` to the origins your users open Ledger Chat from. To limit the relay to your organisation, list bearer tokens in `RELAY_ACCESS_TOKENS`.

2. Start the relay and coturn:

   ```sh
   docker compose up -d
   ```

3. Put the relay behind your TLS proxy (port 8080 to `https://relay.example.org`), with WebSocket upgrades allowed on `/peerjs/peerjs`. Open UDP 3478, TCP 3478, TCP 5349 and UDP 49152 to 65535 for coturn.

4. Check it:

   ```sh
   curl https://relay.example.org/v0/info
   ```

   The answer lists the capabilities this relay offers and the limits it applies.

On Kubernetes, the chart in [`helm/ledger-relay`](helm/ledger-relay) runs the same image as a non-root, read-only container; put secrets in a Secret named `ledger-relay`.

On Railway, create a service from this repository (not from a copy of it) and set, in its settings:

- Root Directory: `relay`
- Config-as-code path: `/relay/railway.toml` (Railway reads this path from the repository root, not from the root directory)
- Variables: `PORT=8080` and `RELAY_ALLOWED_ORIGINS` with the origins your users open Ledger Chat from
- Custom domain on port 8080

The deploy is healthy when `https://<your relay domain>/health` answers `{"ok":true}`. If it answers with a web page instead, the service is building something other than `relay/`. Railway runs one replica without a volume, so stored blobs are lost on restart unless you attach a volume at `/data`.

## Notifications

Set `RELAY_PUSH=1`. The relay makes its own VAPID key the first time and keeps it, with the devices, in `RELAY_PUSH_DIR` (`/data/push` in the image). That directory has to survive a restart: on Railway the relay looks for the volume and does not offer notifications without one. Its volumes belong to root, so there it also needs `RAILWAY_RUN_UID=0`. If something is missing, `/v0/info` says what in `pushNeeds`. Step by step, in Spanish: [`docs/runbooks/avisos-app-cerrada.md`](../docs/runbooks/avisos-app-cerrada.md).

## Point Ledger Chat at it

The client support is behind a flag that is off by default (`lib/relay/relays.ts`):

| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_LEDGER_RELAY=1` | Use relays at all |
| `NEXT_PUBLIC_LEDGER_RELAYS=https://relay.example.org` | The organisation's relays, comma separated |
| `NEXT_PUBLIC_LEDGER_RELAY_PIN=1` | Use only those relays, for data residency |
| `NEXT_PUBLIC_PEERJS_HOST`, `_PATH`, `_KEY` | A PeerServer of your own; when set it wins over the relay |

With the flag on, the app asks the first healthy relay for TURN credentials and falls back to `/api/calls/ice`, then to STUN only, exactly as before. Call set-up also goes through the first organisation relay (PeerJS protocol at `/peerjs/peerjs`, key `peerjs`) instead of the public PeerJS cloud, unless `NEXT_PUBLIC_PEERJS_HOST` names another server (`lib/calls/media.ts`, `peerServerOptions`). Add the app's origin to `RELAY_ALLOWED_ORIGINS`, or the relay refuses its WebSocket.

## API, protocol `ledger-relay/0`

| Method and path | Body | Answer |
|---|---|---|
| `GET /health` | | `{ ok: true }` |
| `GET /peerjs/peerjs/id` | | A random id, for PeerJS clients that ask for one. The list of peers is never given (`/peers` answers 401) |
| `GET /v0/info` | | Name, operator, protocol, capabilities, limits, signalling path and key, push public key |
| `GET /v0/turn` | | `{ iceServers: [{ urls, username, credential }], ttl }` |
| `PUT /v0/blobs/{sha256}` | Ciphertext. Optional `X-Relay-TTL` in seconds | `201 { hash, expiresAt, deleteToken }`; `422` if the body does not match its hash or looks like an unencrypted file; `507` when full |
| `GET` or `HEAD /v0/blobs/{sha256}` | | The bytes, as `application/octet-stream`, `no-store` |
| `DELETE /v0/blobs/{sha256}` | `X-Delete-Token` header | `204` |
| `PUT /v0/push/device` | `{ secret, endpoint, p256dh, auth, wakers: [[hash, 0 or 1], …] }`: the whole list, 1 for paused | `201` or `200 { expiresAt }`; `507` when full |
| `DELETE /v0/push/device` | `{ secret }` | `204` |
| `POST /v0/push/wake` | `{ tokens: […], kind: "message" or "call" }` | `202 { gone: [tokens of nobody] }`; at most one message push every two seconds per token |
| `GET /peerjs/{key}/id`, WebSocket `/peerjs/peerjs` | | PeerJS server protocol |
| `GET /metrics` | Bearer `RELAY_METRICS_TOKEN` | Counters, Prometheus text format |

With `RELAY_ACCESS_TOKENS` set, `/v0/turn` and uploads need `Authorization: Bearer <token>`, and so does registering a device when `RELAY_PUSH=token`. Downloads and wake-ups do not: the hash and the token are the capability, and they travel only inside MLS messages.

## Privacy and operations

* Logs are counters. No address, hash, id or token is written anywhere. Client addresses stay in memory for the rate limiter's one-minute window.
* Blobs live in one directory, one file each plus a small metadata file (expiry and the SHA-256 of the delete token). A sweep removes expired files every ten minutes.
* Signalling state is in memory: restarting the relay drops call set-ups in progress, not calls, whose media flows peer to peer or through coturn.
* coturn is configured to refuse relaying to private and loopback ranges.

## Tests

```sh
cd relay && npm install && npm test
```

The same cases run in the repository suite through `test/unit/relay/relay.test.ts`.

## What is not done yet

* No lockfile: generate `package-lock.json` with `npm install` before building images you deploy.
* No reproducible image build, SBOM or signed release yet.
* No load test. The target is a decision for the operator; the method and results will be published with it.
* Wake-ups have not been tried on real phones yet.
* No relay is deployed for users. The landing labels Ledger Relay "In design" until the Phase 2 exit criteria are met: two users on an organisation's own relay message, call and post Status with ledgerchat.org's backend blocked.

## Licence

MIT or Apache-2.0, like the rest of the repository.
