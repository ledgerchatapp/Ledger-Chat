# Third-party marks used by the site

Estado: vigente · Fecha: 23/12/2026 · Dueño: el operador (`lib/constants/legalEntity.ts`) · Fuente de verdad: este archivo y `BRAND_FILES` en `lib/landing/content.ts`

Each file that `BRAND_FILES` points to has one entry here, with its source, its download date and the conditions of use. `test/unit/landing/brand-files.test.ts` fails if a file in `BRAND_FILES` has no entry. Marks are shown at the size of the surrounding text (Aztec's wordmark at 60 px wide or more, its own rule), never as a seal or badge, and never with "partner", "official" or "backed by". The footer says: "Aztec and Ethereum are trademarks of their respective owners."

## /brand/ethereum/eth-diamond-black.svg

- **Source:** the `ethereum/ethereum-org-website` repository, `public/images/assets/svgs/`, commit afad4e9f (18/11/2026). These are the files behind https://ethereum.org/assets/. Details in `public/brand/ethereum/README.md`.
- **Downloaded:** 19/11/2026, unchanged.
- **Conditions:** the assets page offers the files to download and states no usage terms on the page itself (read 19/11/2026). ethereum.org links its general terms of use from the footer. **Pending (the operator, with counsel):** read those terms and record here whether they cover this use. Until then the diamond is used only to name the network, beside the word "Ethereum".

## /brand/aztec/aztec-wordmark-ink.svg

- **Source:** Aztec's brand kit; the same file is offered at https://aztec.network/brand/logo/aztec-wordmark-ink.svg. Added in commit 7e4ab8b.
- **Downloaded:** 12/11/2026, unchanged since (its hash is in `test/unit/landing/brand-files.test.ts`). It has not been compared byte by byte with the file they serve today: that address did not answer on 23/12/2026.
- **Conditions:** the rules published at https://aztec.network/media (read 23/12/2026): the wordmark in ink on light and in paper on dark; 60 px wide or more on a screen, 20 mm in print; other elements well clear; no other colour, outline, shadow or effect, not stretched or turned; the symbol and the wordmark never together as one mark. `components/brand/AztecWordmark.tsx` keeps them and is the only place that draws it.
- **Decision:** the operator turned it on on 23/12/2026 (decision D-1 closed). The page above says how the marks are used and does not say who may use them. There is no written permission from Aztec on file here. If they ask for it to be taken off, set both files to `null` in `lib/brand/aztec.ts`: the name comes back in text.
- **What it says:** which network private payments run on. Never "partner", "official" or "backed by", and the sentences that say Ledger Chat is not affiliated with Aztec stay.

## /brand/aztec/aztec-wordmark-paper.svg

- **Source:** the same kit; https://aztec.network/brand/logo/aztec-wordmark-paper.svg.
- **Downloaded:** 12/11/2026, unchanged since.
- **Conditions:** the same as the ink wordmark. For dark grounds.

## /brand/stores/google-play.webp

- **Source:** the Google Play logo (the play icon with the name), supplied by the operator in the chat of 27/12/2026 as a 3840 × 2160 PNG with a transparent ground (SHA-256 `f784884ebfe41771201f0e7f710d0c1fdbc8bc816de64ef1107f82abd4acb829`). Cropped to the logo with 4 px of air and resized to 567 × 128 (lossless WebP). Nothing else changed: colours, shapes and the name are as received. Shown at 28 px high.
- **Downloaded:** 27/12/2026 (received from the operator), unchanged since.
- **Conditions:** Google's brand guidelines (https://developer.android.com/distribute/marketing-tools/brand-guidelines, read 27/12/2026): «Use of the "Google Play" name and the Google Play Store icon is allowed only in association with devices licensed to access Google Play»; the badge for app developers is in the Partner Marketing Hub, and «All creatives that include or reference Android or Google trademarks must be reviewed and fully approved by the Android brand team». **Pending (the operator, with counsel):** check this use against the Partner Marketing Hub, and replace the logo with Google's official «Get it on Google Play» badge, with the link to the listing, when the app is public.
- **What it says:** the Android app is in closed beta on Google Play and will open to everyone (lib/brand/stores.ts). It does not link to the listing, which only testers can open.
- **The App Store:** written as a name in text, with no mark. Apple licenses its badge and the App Store icon only for apps available on the App Store (https://developer.apple.com/app-store/marketing/guidelines, read 27/12/2026); the operator chose the name in text until the app is published (27/12/2026). The icon the operator supplied (an unofficial 3D version) is not in the repository.
