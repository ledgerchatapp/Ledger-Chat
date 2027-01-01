# The message server

Since 1 January 2027 it lives with the engine: [`infra/wire` in Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire/tree/main/infra/wire). There are its guide (what it reads, its database, its key, **its backup and how to put it back**), its image and its settings on fly.io. `scripts/wire/source.sh` brings them to `wire/infra/wire`, in the version that this app uses.

`node scripts/wire/deploy.mjs` still puts it on fly.io from here, and brings that version by itself.

Only `after-restore.sql` is kept here too: a server of one's own needs it to put a copy back, and that day there may be no network. `scripts/wire/source.sh check` holds it against the one of there.
