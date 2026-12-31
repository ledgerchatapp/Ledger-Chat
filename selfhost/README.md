# Ledger Chat on a server of your own

`Status: built, installed and tried whole on GitHub, on amd64 and arm64, 31 December 2026. Not yet installed on a rented server, nor used on a real phone. No external audit.`

One program puts the whole of Ledger Chat on a machine of yours: messages, files, voice notes, groups, communities and calls, at your address. Nothing goes through ledgerchat.org. Accounts are by invitation, and there are no payments. En español: [`docs/runbooks/servidor-propio.md`](../docs/runbooks/servidor-propio.md).

## What you need

- A Linux machine, and a name that leads to it, such as `chat.example.org`.
- Docker with Compose 2.24 or later, `git` and `gpg`.
- 2 GB of memory. Only if there are no ready-made images of your version, and it has to be built, [8 GB](#building-it), counting swap.
- 10 GB of disk to begin with.
- These ports open: TCP 80 and 443, UDP 443; and for calls TCP and UDP 3478, and UDP 49152 to 65535.

## Install

```sh
git clone https://github.com/ledgerchatapp/Ledger-Chat.git
cd Ledger-Chat/selfhost
./ledgerchat install
```

It asks for the address, your name and how to reach you, which people will see. It makes every secret, brings the images, starts, gets the certificate, and prints a link that opens the first account: yours. With the images at hand it takes less than a minute. If nobody has published them for your version yet, it builds them: 10 to 40 minutes, once.

Then:

```sh
./ledgerchat doctor                  # what is wrong, and how to put it right
./ledgerchat backup --every-night
./ledgerchat watch --every-5-minutes  # raises what falls. To be told on your phone: install --tell https://ntfy.sh/a-name-that-nobody-guesses
./ledgerchat invite --people 5       # a link for five people, good for seven days
```

## Three kinds of network

| | How | Certificate |
|---|---|---|
| On the internet | `--mode public`, the usual one | Let's Encrypt, by itself |
| On your own network, with no internet | `--mode lan` | Of its own authority. Each device has to trust it once: `./ledgerchat certificate` |
| Behind a proxy or a tunnel of yours | `--mode behind --port 8080` | The one of your proxy, which passes everything to `127.0.0.1:8080`, WebSocket too, with the same `Host` |

There is no `.onion` mode yet.

**The name cannot change later.** The passkeys of your people belong to it.

## Building it

One build is for every server: it is made for an address that cannot exist, and the one of yours is written in it when you install. So any computer with 8 GB of memory can build it, and nothing of your server is in what you carry. Both have to be of the same kind (`amd64` or `arm64`) and have the same version of this repository.

```sh
./ledgerchat images make images.tar                          # on the big computer
./ledgerchat images load images.tar && ./ledgerchat install   # on the server
```

## Every day

| | |
|---|---|
| `status`, `logs [part]` | What is running, and what it says |
| `members` | Who has an account. `members remove @name` signs them out at once and keeps them out |
| `watch` | Raises what has stopped or hangs, and tells you once of what it cannot put right: the disk, the certificate, an old copy |
| `backup` | A sealed copy of everything, in one instant, while people write. `--check` puts it in two databases apart and says whether it is whole |
| `restore <copy>` | Puts it back, also on a new machine: `LEDGERCHAT_BACKUP_KEY=<its key> ./ledgerchat restore <copy>` |
| `upgrade --pull` | A new version. It starts beside the one that is there, which goes only when the new one answers: nobody is turned away, and if it does not answer nothing has changed |
| `rotate <secret>` | A new secret, of the ones that lose nothing |
| `uninstall` | Takes it away. The data stay, unless you say `--delete-data` |

**Two things to keep somewhere else:** the copies, and `state/backup.key`. With both, a lost machine comes back whole. Without the key no copy can be opened, by you or by anybody. A program of yours at `state/after-copy` is given each copy to take it away: for instance, `rsync "$1" me@another-machine:copies/`.

`state/.env` has every secret of the server. Whoever reads it can enter as anybody.

## What this server can see

It says so itself, to everybody, at `/server`. In short: which accounts and devices share a conversation, when and how much they write, their network address, the names and photos they save, and what is written in public communities and in Status. It cannot open private messages, groups, files or calls, and no key of an account reaches it.

**The app comes from the server too.** Whoever runs it, or breaks into it, could serve another app that does read. That is so of every web app. It is a reason to use the server of somebody you trust.

Others learn a little: Apple, Google, Mozilla or Microsoft, that there is an alert for a device; and the site of a link sent in a chat, that this server asked for its preview.

## What there is not

- Payments, and the check of the passport or ID card.
- Group calls: today they need Cloudflare. Calls between two people go through your own relay.
- The app of Google Play: it opens ledgerchat.org. On a phone, open your address and add it to the Home Screen.
- Talking to people of ledgerchat.org or of another server. Each one is apart.
- More than one machine.

## The parts

```
             80, 443                              3478, 49152-65535
                │                                         │
              door (Caddy)                          turn (coturn)
       ┌────────┼─────────┐
      app     /wire     relay        app    the web app and its API
       │      wire        │          wire   the messages, sealed (engine/)
       └────┬───┘    alerts, calls   relay  sets calls up and wakes devices (relay/)
     postgres · redis
```

Only the door and the relay of the calls can be reached from outside. The databases have no way out to the internet.

`.github/workflows/selfhost.yml` builds it from the public images, installs it, brings people in and looks after it, on a machine with nothing. It also breaks it: a version that does not start, a part that hangs.

## How it does

`node scripts/selfhost/measure.mjs https://chat.example.org` says it of yours. On a machine with 2 processors and 8 GB, on 31 December 2026: installed in 26 seconds with the images at hand, 900 MB of memory with two people inside, 794 KB the first time that somebody opens it, and nobody turned away while it changes for a new version. What there was before, and what has not been measured: [`docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_OPTIMO.md`](../docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_OPTIMO.md).

## The name

The code is `MIT OR Apache-2.0`. The name and the logo are not: [`TRADEMARKS.md`](../TRADEMARKS.md) says what may be done with them, and today it does not allow a service for other people under them without written permission.
