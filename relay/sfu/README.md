# The server of the group calls

The calls of three people or more. Each one sends their voice and picture once, and this hands them to the others. **It cannot hear or see them**: the app closes every piece before it leaves (`lib/calls/seal/`), and this has no key. It is in Ledger Chat the same thing as Cloudflare Realtime SFU, and speaks the same five orders, so the browser does not know the difference.

It sees who is connected from which address, when, how much each one sends and in which sizes. It writes none of it down.

What moves the packets is [mediasoup](https://mediasoup.org) (ISC). `worker.mjs` brings its program and stops if it is not the one with the fingerprint that is written there.

## In `selfhost/`

Nothing to do: `./ledgerchat install` puts it in, unless it is told to leave the calls out. No port of its own is opened: people reach it through the relay of the calls, by 3478.

## On a machine apart

For an app that lives where UDP does not come in, as on Railway. The machine needs a public address, and `40000` open over UDP and TCP.

```bash
docker build -t ledger-sfu relay/sfu
docker run -d --restart unless-stopped --name sfu -p 40000:40000/udp -p 40000:40000/tcp -p 127.0.0.1:8090:8090 \
  -e SFU_TOKEN="$(openssl rand -hex 32)" -e SFU_ANNOUNCE=203.0.113.7 ledger-sfu
```

The orders (`8090`) go behind https, and the app does not take an address without it: the key goes with each one. With Caddy it is one line, `calls.example.org { reverse_proxy 127.0.0.1:8090 }`. Then, in the app, `CALL_SFU_URL=https://calls.example.org` and `CALL_SFU_TOKEN`, the same as `SFU_TOKEN`. To go back, take `CALL_SFU_URL` out.

## What it is told

| | |
| --- | --- |
| `SFU_TOKEN` | The key that the app shows with each order. 32 characters or more |
| `SFU_LISTEN` | Where it takes the orders. `0.0.0.0:8090` |
| `SFU_MEDIA_IP`, `SFU_MEDIA_PORT` | Where the calls come in, over UDP and TCP. Its own address, `40000` and one more for each worker |
| `SFU_ANNOUNCE` | The address that the machine has for the others. Without it, people come in only through the relay |
| `SFU_WORKERS` | How many processors it uses: a number, or `auto`. One |
| `SFU_MAX_SESSIONS`, `SFU_MAX_TRACKS` | How many connections at once (each person has two), and how many voices and pictures each may receive. 4000, 400. When it is full, whoever asked for a connection and never came leaves the place |

`/health` answers to anybody, and says only whether the program that moves the packets lives. `/counts`, with the key: how many connections and how many voices and pictures there are. Never whose.

## How much it holds

`node bench/many.mjs`, on 31 December 2026, one processor (Xeon at 2.10 GHz, virtual, with the people played on the other one):

| Call | Handed on, each second | Of one processor | Voice lost |
| --- | --- | --- | --- |
| 4 people with camera, the largest size | 2,600 packets | 3 % | 0 |
| 8 with camera, the middle size | 6,532 | 7 % | 0 |
| 8 with camera, the largest size | 12,129 | 10 % | 0 |
| 16 with camera, the small size | 20,031 | 16 % | 0 |
| 50 with voice alone, 5 talking | 15,623 | 14 % | 0 |
| 100 with voice alone, 5 talking | 43,746 | 34 % | 0 |
| 50 with voice alone, all talking at once | 122,675 | 89 % | 0, and 1 of each 100 comes 0.3 s late |

Its voice took 0.3 to 2 ms inside the server, but in the last row. **It is the work of handing on, not a call of real people**: the way in is short, and nobody says how their line is, which a browser does all the time. What eight with camera need first is the line: 7 × 1.2 Mb/s to each one, some 70 Mb/s out of the machine. The app does not ask for the largest size of everybody.

With real browsers, `CLOUD=own PEOPLE=4 SFU_WORKERS=2 RELAYED=1 node scripts/calls/group-engines.mjs`: four people, two workers and everything through the relay. More than four has not been played with real ones.

## Tests

`npm ci --ignore-scripts && node worker.mjs && npm test`.
