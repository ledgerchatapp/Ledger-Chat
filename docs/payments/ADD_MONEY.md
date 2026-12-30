# Adding money: from Revolut to cUSDC in the private wallet

State on 30 December 2026: **on in production, by order of the operator; no real deposit has been made yet.** At 14:11 UTC the
app that is served said `finish`: no new deposits. The switch is
`NEXT_PUBLIC_ADD_MONEY=on` at build time, while `shield.pins.verifiedOnChain` is true in `deployments/aztec-mainnet.json`. In the code it
is still off by default: without the variable, the wallet looks as before.

## What the person does

1. In Revolut (or any exchange), buys USDC and sends it to their own Ethereum address, on the network Ethereum. The wallet shows the
   address and its QR code, and notices the money by itself. A little ETH is needed too, for the Ethereum fee.
2. Presses **Add to my private wallet**: a signature to sign in to Shield, an approval of the exact amount, and the deposit.
3. The money reaches Aztec in 15 to 50 minutes (Shield's own figure). The last step then runs by itself if the page is open, or with
   **Finish the deposit**, on any device. It ends in the private balance, as cUSDC.

Ledger Chat never holds the money and charges nothing. Revolut takes its own fees; Shield takes 0.5%. Our server only passes four
questions on to Shield (below) and keeps none of them.

## How it works

| Step | Where | Code |
|---|---|---|
| Pinned contracts, fee limit, switch | this repository | `lib/aztec/add-money/pins.ts`, `flag.ts` |
| Permission for one deposit (sign-in EIP-4361, then a signed authorization) | Shield's service, through our server | `shield-api.ts`, `relay.ts`, `app/api/beta/add-money` |
| `approve` of the exact amount, then `depositToAztecPublic` | Ethereum, Shield's portal | `deposit.ts` |
| `claim_public` and `transfer_public_to_private`, in one transaction | Aztec | `claim.ts`, `lib/aztec/wallet/client.ts` (`addMoneyHost`) |
| Where each deposit is, and the last step | the device | `wallet.ts` |
| Screen | the wallet | `components/zk/wallet/add-money/AddMoney.tsx` |

Shield's portal is called directly, not through its router or its SDK: one contract less, and no secret of ours is stored with anyone.

**Why our server is in between.** Shield's service does not let other sites read its answers in the browser (tried from
ledgerchat.org on 30 December 2026: every call fails). Its SDK also runs in Node.js and documents a same-origin address for the app that
uses it. `POST /api/beta/add-money` is that address, and no more: a nonce, a sign-in and two kinds of permission, to one pinned host. The
server writes the portal and the direction, sends on no cookie, header or address of the person, says it is Ledger Chat, and stores and
logs nothing. Being under `/api/beta`, it asks for the session, the document, the same origin and the country first. Shield sees our
server's address, not the person's: if Shield has rules by country, ours must be at least as strict (`GEOBLOCK_*`). Tell human.tech that
Ledger Chat uses its service this way, and ask them to allow ledgerchat.org, so that the server can go.

## What protects the money

- **Nothing to lose by losing the device.** The secret of each deposit comes from the wallet itself. Another device derives it again and
  finds the deposit in Ethereum's logs. The recipient is written in the message, so whoever learned the secret could only finish the
  deposit for the same account.
- **Checked before anything is signed:** the portal's token, bridge, Inbox, rollup version, that it is open, and its fee; the class of the
  bridge on Aztec, and that it answers a claim as Aztec's own message check does; that this account can pay the last step.
- **The message is computed here too.** The deposit is simulated first, and the message it would send must be, bit for bit, the one
  Aztec will look for. Otherwise it stops with the USDC still in the wallet.
- **Exact approval, never unlimited.** At most 100 cUSDC in the wallet through this route, and a fee of at most 1%.
- **One at a time, and never twice.** One deposit in this browser, whatever the tab. The hash is written down as soon as there is one.
  "Not known yet" is never treated as failed: a deposit is given up only when its event is gone, Aztec does not have the message and
  Ethereum does not know the transaction, and it is back if it appears.
- **No answer is not a no** (`lib/aztec/deposits/patience.ts`). A wallet has 5 minutes to sign and 10 to send; meanwhile Ethereum is asked too, because the
  answer of a phone gets lost. An error that does not say whether it was sent counts as sent for a quarter of an hour.
- **Every question of a deposit has been made to fail**, in five ways (`every-call.test.ts`), and also two and three at once (`every-pair.test.ts`): what the screen says about the money is
  true, what left is found on any device, and trying again never sends it twice.
- **Looking for earlier deposits goes on from where it was** (`lib/aztec/deposits/search.ts`). It is asked before every deposit. It begins at block
  26740000, because nobody made a deposit from 26578000 to there. What this device knows is shown at once.
- **One Ethereum server that refuses does not stop a deposit** (`lib/aztec/l1-logs.ts`). The one of the app refused 7 of every 100 questions
  on 30 December 2026. Then three spare ones are asked. They are not told whose deposits are looked for, and "there are none" is only taken
  from one that shows it has those blocks.
- **Nothing from a server is trusted or shown.** Shield's answers have fixed shapes, its nonce cannot write into the text the person signs,
  and its refusals are shown in our words.
- The closed beta and exits-only mode apply to every new deposit. Money already on its way can always be finished.

## What is public

The deposit: the Ethereum address, the Aztec account and the amount, on both networks. Shield also learns them, and checks the Ethereum
address. What is spent later from the private balance is private. The person accepts this before the first signature.

A fully private deposit (`depositToAztecPrivate`, `claim_private`) needs the artifact of Shield's bridge on Aztec, which is not published.
It is worth asking human.tech for it.

## Who can use it

- Whoever has cUSDC in their wallet list today: members of the closed beta.
- Shield decides per Ethereum address: a Human Passport score for small amounts, an identity check for larger ones.
- The account needs Fee Juice for the last step. Without it the deposit does not start, and the screen leads to Add Fee Juice.

## Evidence

- `test/unit/aztec/add-money/` runs Shield's own portal bytecode on a local Ethereum, and claims the deposit on Aztec's own public virtual
  machine with cUSDC's exact class. The bridge on Aztec is there the reference one, because Shield's is not published.
- `mainnet.test.ts`: the message computed here equals the one Ethereum recorded for three real deposits of Shield's portal.
- On 30 December 2026, asked from a browser on ledgerchat.org, read-only (Ethereum block 26741797, Aztec node 6.2.0): the portal's token,
  bridge, rollup version and Inbox are the pinned ones, it is open, and 50 USDC pay 0.25. The bridge on Aztec runs the pinned class, and
  answers the wallet's own check, a claim of nothing, with the assertion it must (`0xea4a236c8c4d5693`, in function `0xf858ba0c`).
- `test/live/add-money-preflight.live.test.ts` (workflow `add-money-preflight.yml`) asks the real networks and Shield's service, read-only.

## Turning it on: what was done

| | Step | State on 30 December 2026 |
|---|---|---|
| 1 | The preflight passes, all its lines | Done. Green since #1014. |
| 2 | **The Ethereum server of the app** gives logs since block 26740000. The app asks for them before every deposit, so without them nobody can deposit | Done. The preflight asks that server too: it gave them in 11 seconds. |
| 3 | The operator decides about BN254 | Done: see "The decision" in `docs/beta/BN254_DECISION_2026-12.md`. cUSDC on Aztec depends on that curve. |
| 4 | `NEXT_PUBLIC_ADD_MONEY=on` in Railway, and build again | Done. The preflight reads it in the code that ledgerchat.org serves. |
| 5 | The operator makes the first real deposit, of a few USDC, and records both transactions here | **Not done.** Until then, the whole way with real money has not been seen to work. |

To stop it: set `NEXT_PUBLIC_ADD_MONEY=finish` in Railway and build again. No deposit starts, and the ones on their way can still be finished. Remove the
variable only when none is left. **Do the same before an upgrade of Aztec, and before changing anything in `shield.pins`:** a new build looks
only at the contracts it has pinned, and would not see a deposit made through the old ones. Exits-only mode (`AZTEC_VALUE_MODE`) also stops
new deposits, at once and without a build.

## When something goes wrong

Every situation, what must happen and its test: `docs/plan/PROMPT_ANADIR_DINERO.md`. What was found on 30 December 2026:
`docs/audit/VERIFICATION_2026-12-30_ANADIR_DINERO_FALLOS.md` and `docs/audit/VERIFICATION_2026-12-30_ANADIR_DINERO_SEGUNDA_PASADA.md`.

## Not done

- Paying by card inside the app (Revolut Ramp or another provider): it needs a contract with the provider, and so a company.
- Paying the Ethereum fee in USDC, so that no ETH is needed.
