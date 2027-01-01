# Ledger Chat, for reviewers

Two pages. The short way in; `docs/audit/START_HERE.md` is the long one.

**There is no external audit.** `"audit"` is `null` in `deployments/aztec-mainnet.json`, and it stays so until a signed report is published. The internal reviews in `docs/audit/` were written by the engineering assistant and the operator.

## Five minutes, without installing anything

1. Open the latest run of **R8 two browsers (testnet)** in the repository's Actions tab. Its summary lists every check, and the `r8-two-browser` artifact has `r8-receipt.json` with the hash of a private payment. Each run starts from nothing: two new Ethereum accounts, two browsers, real XMTP, a real Aztec node, proofs made in the page. Paste the hash into the test-network explorer: the transaction is there, its amount and its recipient are not. How the run is built: `docs/alpha/R8_SESSION.md`.
2. Open `https://ledgerchat.org/connect` and make an account with a passkey, or with an Ethereum wallet. No phone number and no email. Write to another account; no fee and no Aztec account are needed to chat.
3. Open **Verify encryption** in the conversation and compare the code with the other person.

Payments are a closed beta of at most 100 invited people, so you cannot try one on your own. That limit and the 100 cUSDC per payment live in our app: Aztec and the cUSDC contract do not know them, and somebody with a program of their own is not bound by them. In some countries, the United States among them, the payments page answers 451 and the chat works.

## Half an hour, with the code

```bash
git clone --depth 1 --filter=blob:none https://github.com/ledgerchatapp/Ledger-Chat.git
cd Ledger-Chat
npm ci --legacy-peer-deps --ignore-scripts
npx prisma generate
npx tsc --noEmit
npm run test:run
npm run test:contracts
node scripts/license-gate.mjs --list
```

The tests need no database and no keys. The whole history is heavy, because it holds images and videos: the command above brings only today's files.

| You want to check | Look at |
|---|---|
| That a payment goes to the person you talk to | `lib/aztec/peer-binding.ts`, and its specification in `docs/aztec/G7_BINDING_SPEC.md` |
| What stops a payment | `lib/beta/cusdc-beta.ts` on the server, `lib/beta/cusdc-beta-client.ts` in the wallet |
| Where the keys live | `docs/ACCOUNT_MODEL.md`, `lib/aztec/wallet/keys.ts` |
| Who may call each route of the server | `docs/security/routes.csv`: for each one, how it knows who is calling, or that it is public |
| What our server can see | `docs/TRUST.md`, `lib/privacy/server-sees.ts` |
| The licence of each package, and why it can stay | `scripts/license-gate.mjs` |

## What we would ask first, in your place

1. **What happens on 1 February 2027?** The network that carries every message today closes. Our own engine is to replace it ([Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire), and `lib/wire/` here). It is written, tested in three browsers and switched off. No real phone has tried it on record, and nobody outside has read its cryptography. State: `docs/wire/STATUS.md`, in Spanish.
2. **Does the money depend on BN254?** Yes. The proofs of Aztec and of ZKPassport do, and the Ethereum Foundation calls that curve insecure since 6 December 2026. Messages do not use it. Layer by layer: `lib/security/bn254.ts`.
3. **Has a payment gone between two independent people?** The operator says so. The evidence is not archived, so we do not claim it: `docs/alpha/R8_LEVEL2_RECORD.md`.
4. **Which contracts are live?** Escrow and streams run on the Aztec test network only. The Ethereum portal is deployed nowhere.
5. **What is the weakest part of the code?** `components/terminal/LedgerChatV2.tsx` is one file of almost 14,000 lines. A test stops it from growing (`test/unit/ops/debt-goes-down.test.ts`), and taking it apart is still to be done.

## What to read next

- `docs/audit/START_HERE.md`: scope by priority, and the known issues before you find them.
- `docs/STATUS.md`: what is real, what is only in tests, what is not claimed.
- `docs/EVALUATION_DOSSIER.md`: each claim with its evidence.
- `SECURITY.md`: how to report a problem in private.
