# Models, not evidence

Each test here writes a small model of an idea inside the test file (a key schedule, a set of nullifiers, an access rule) and checks the model. **None of them runs the code of Ledger Chat**, so none of them says anything about the app. They are kept because they explain the idea, and they still run with the rest.

Until 29 December 2026 they were mixed with the real tests, and some documents cited them as evidence. Do not cite them. `test/unit/ops/tests-load-the-app.test.ts` stops a new test of this kind from landing anywhere else.

| The model | What tests the real thing |
|---|---|
| `mls_post_compromise`, `pxe_boundary_security` | Messages today: XMTP does the MLS, and we rely on it (`docs/TRACEABILITY_MATRIX.md`, A2). Our own engine: `engine/crates/wire-sim`, `engine/crates/wire-spike/tests/library_facts.rs` |
| `circuit_invariants`, `streams-escrow`, `replay_and_doublespend`, `crypto_integrity` | The contracts' own tests: `contracts/aztec/*/src/test.nr`, `circuits/g8_admission` |
| `api_authorization`, `security-findings`, `enclave-pin`, `ledger_chat_audit` | `test/unit/security/surface.test.ts`, `test/unit/auth/`, `test/unit/security/` |
| `siwe` | `test/auth/siwe-routes.test.ts`, `test/unit/connect/sign-in-message.test.ts` |
| `key_exfiltration` | `test/key_custody.test.ts` |
| `special-messages` | `test/unit/chat/` |
| `sidechannel_timing`, `social_engineering`, `infrastructure.chaos` | Only in part: `test/adversarial_inputs.test.ts`, `test/unit/security/`, `test/chaos/fault-injection.test.ts` |
