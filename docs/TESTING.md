# Tests: what they cover, and what they do not

29 December 2026. It replaces the version of 2 November, which gave as verified a property of the messages that its test did not check.

## Run them

| Command | What it runs | Needs |
|---|---|---|
| `npm run test:run` | Every unit and route test (Vitest) | Nothing: no database, no keys, no network |
| `npm run test:contracts` | The Ethereum contracts, compiled and run in a local chain (Hardhat) | The network the first time, to fetch the Solidity compiler |
| `npm run test:adversarial` | Hostile and random input, key custody, and the security folder | Nothing |
| `cd engine && cargo test` | Our own message engine | Rust |
| `aztec test`, inside each folder of `contracts/aztec/` | The Aztec contracts | The Aztec 6.0.0 tools |
| `npm run test:aztec:e2e` | A real payment on the Aztec test network | Network, and a few minutes |

CI runs the first two on every change. The others have workflows of their own in `.github/workflows/`: `aztec-contracts.yml`, `wire.yml`, `g8-circuit.yml`, and `r8-two-browser.yml`, which has two browsers talk and pay on the test network.

## What each claim rests on

| Claim | Evidence | State |
|---|---|---|
| Private payments use real proofs | `test/aztec_e2e_no_simulation.test.ts` reads that the end-to-end script has no made-up proof; `r8-two-browser.yml` makes real ones | Verified on the test network. On Aztec Alpha, only between the operator's own accounts |
| Messages cannot be read by the server, nor by a member who was removed | XMTP does the MLS | Relied on, not tested by us |
| The same, in our own engine | `engine/crates/wire-sim` and `engine/crates/wire-spike/tests/library_facts.rs` in [Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire), with their own CI | Tested by us, switched off, not reviewed by anybody outside |
| The Ethereum contracts have no way out for the owner | `test/contracts_invariants.test.ts` | Verified |
| The server cannot work out the keys of an account | `test/key_custody.test.ts` | Verified |
| Random input finds no failure in small helpers | `test/property_fuzz.test.ts`, `test/property/` | No counterexample found. It is not a proof |
| The documents agree with each other | `npm run check:traceability` | Verified |

## What no test covers

- Two real phones, and two people who do not know each other. The sheets to do it by hand: `docs/play/HOJA_DOS_MOVILES.md` and `docs/alpha/R8_LEVEL2_RECORD.md`.
- Many people at once: the load test is written and has not been run (`docs/ops/LOAD_TEST_40K.md`).
- The security of XMTP, Aztec, ZKPassport and the browsers. We rely on them.

## Models

`test/models/` holds tests that check a model written inside the test itself. They run with the rest and **prove nothing about the app**: do not count them, and do not cite them. Its [README](../test/models/README.md) says where the real tests are.

## Before each commit

The hook in `.husky/pre-commit` looks for secrets and forbidden patterns, and runs the whole suite.
