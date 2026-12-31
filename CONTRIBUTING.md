# Contributing to Ledger Chat

Thank you for helping. Translations, accessibility, documentation and load testing are good places to begin. For anything large, open an issue first, so that nobody writes something twice.

**Found a vulnerability?** Do not open an issue. [`SECURITY.md`](SECURITY.md) says how to report it in private.

Taking part means keeping to the [code of conduct](CODE_OF_CONDUCT.md).

## Set it up

```bash
git clone https://github.com/ledgerchatapp/Ledger-Chat.git
cd Ledger-Chat
npm ci --legacy-peer-deps --ignore-scripts
npx prisma generate
```

To run the app with a database, follow [Run it locally](README.md#run-it-locally).

## Before a pull request

CI runs all of this, and a pull request that fails any of it is not merged:

```bash
npx tsc --noEmit
npm run lint
npm run test:run
npm run test:contracts
node scripts/forbidden-patterns.mjs
npm run check:copy
npm run check:brand
npm run check:traceability
node scripts/license-gate.mjs
```

[`docs/TESTING.md`](docs/TESTING.md) says what each set of tests covers, and what none of them covers.

## The rules

1. **Evidence, or nothing.** Say that something works only with a test, a command, a capture or a hash. Without it, write "not verified". No claim of an audit, of formal verification or of quantum resistance that the documents cannot back.
2. **A test is not made weaker to pass.** Do not skip, disable or loosen one. A test goes away only with the code that it tested. One that loads nothing of the project is not a test of it: see [`test/models`](test/models/README.md).
3. **One way to know who is calling.** Routes use `requireWallet` and `getClientIP`. A header that the caller can write, such as `x-forwarded-for` or `x-web3-address`, is never an identity.
4. **Keys stay on the device.** No key, seed or witness goes to the server, to a log or to an error message. Compare secrets with [`lib/security/constant-time.ts`](lib/security/constant-time.ts).
5. **Money is not a test.** Nothing sends a transaction on Aztec Alpha without the operator's approval of the amount and the recipient.
6. **What we owe only goes down.** No new `@ts-ignore`, `@ts-nocheck` or `as any` ([`debt-goes-down.test.ts`](test/unit/ops/debt-goes-down.test.ts)). What is new goes in a file of its own, not in `LedgerChatV2.tsx`.
7. **Words come in five languages.** Put new texts in fragments, as [`lib/i18n/messages/README.md`](lib/i18n/messages/README.md) explains.
8. **A new package needs a licence that somebody read.** [`scripts/license-gate.mjs`](scripts/license-gate.mjs) stops the others.

## Changes that need more care

[`CODEOWNERS`](.github/CODEOWNERS) lists the paths that the operator reviews: contracts, circuits, `lib/aztec`, `lib/crypto`, `lib/security`, sign-in, payments, the database and the deployment. For those, the description of the pull request also says:

- which property the change touches ([`docs/PROTOCOL_SPEC.md`](docs/PROTOCOL_SPEC.md)), and what would break it;
- the test that fails without the change;
- for a contract or a circuit, the new artifact pin ([`docs/VK_MONITORING.md`](docs/VK_MONITORING.md)) and the largest value that each `u64` can reach;
- for a claim that changes, its row in [`docs/TRACEABILITY_MATRIX.md`](docs/TRACEABILITY_MATRIX.md).

## Commit messages

One line that says what changes, with a prefix: `feat`, `fix`, `test`, `docs` or `chore`, and the area in brackets, as in `fix(security): …`.

## Licence of what you send

Unless you say otherwise, what you contribute is under [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as [`NOTICE`](NOTICE) explains.

Questions: `help@ledgerchat.org`
