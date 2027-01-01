# Ledger Chat logo ("Dialogue") and app icons

Status: 1 January 2027. Official logo of Ledger Chat, chosen by the operator on 3 December 2026; since 1 January 2027 it is drawn in glass, "Lente", also by his decision (`docs/plan/DECISIONES_2027-01-01.md`). The outline did not change. The rest of the product follows `docs/design/BRAND.md`.
It is the only logo. The world map of the former name was taken out on 30 December 2026, the last place being the
middle of the QR code; its addresses lead here (`lib/brand/retired.json`), and `test/unit/brand/one-logo.test.ts`
fails if it comes back under any name.

In the QR code (`lib/chat/brandedQr.ts`) it is `ledger-chat-mark.svg` on the white disc, and the 1024 px PNG in the
picture that is saved. At 0.7 of the disc the bubbles stay inside it.

## The two drawings

| | What it is | Where |
| --- | --- | --- |
| **Lente** | Smoked glass over white. The front bubble is a lens, and the gold is the light that crosses both | Everywhere |
| **Noche** | Milk glass over ink. The gold is lit, and lights what is around it | Dark materials, and dark mode (`docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md`) |

Both are drawn by a program, from the same curves: `python3 scripts/brand/glass-logo/render.py .` writes every file below except Android's. It needs numpy,
opencv-python-headless, numba and pillow, and takes about three minutes. Do not touch a picture up by hand: the next run would lose it.

Geometry: grid 100 × 100; bubbles 48 × 38, radius 12, offset 22 on the diagonal, tail 11 grown from the straight bottom edge, tip rounded (2.2), outline 4.6.
The mark at 84 % of the plate. The same curves live in `components/shared/LedgerChatLogo.tsx`, in the SVG files and in `glass.py`, and a test compares them.

## Masters

`public/brand/ledger-chat/logo/`:

| File | What |
| --- | --- |
| `ledger-chat-icon.svg`, `ledger-chat-icon-dark.svg` | Lente and Noche as vector, full-bleed square |
| `ledger-chat-icon-small.svg`, `ledger-chat-icon-small-dark.svg` | 32 px and below: outline 6.6, flat gold, no light of the glass |
| `ledger-chat-icon-maskable.svg` | Mark at 68 %, inside the Android 80 % safe zone |
| `ledger-chat-mark.svg`, `ledger-chat-mark-dark.svg` | Mark without background |
| `*-1024.png` | The same with the whole of the glass: refraction, lips and shadow. Icons rounded, with transparent corners |
| `app/lente-192.webp`, `app/noche-192.webp` | What the app lays over its own vector above 32 px |

## Raster files

Each PNG is rendered at its own size, never scaled down from a larger one. Home screen icons are opaque, because iOS fills transparent pixels with black, and
have no light on their edge, because the system cuts the corners and lights them itself.

| File | Size | Drawing | Corners |
| --- | --- | --- | --- |
| `public/apple-touch-icon.png`, `app/apple-icon.png` | 180 | icon | square (iOS rounds) |
| `public/icon-192.png`, `public/icon-512.png`, `public/icons/icon-192x192.png` | 192, 512 | icon | square |
| `public/icon-maskable-192.png`, `public/icon-maskable-512.png` | 192, 512 | maskable | square |
| `public/favicon-32x32.png`, `public/favicon.png`, `public/favicon-16x16.png` | 32, 16 | small | rounded, transparent |
| `public/favicon.ico` | 16, 32, 48 | small | rounded |
| `public/favicon.svg`, `app/icon.svg` | vector | small | rounded |
| `app/icon.png` | 192 | icon | rounded |
| `public/boot-mark.webp` | 112 | small | square (CSS rounds) |
| `public/brand/ledger-chat/mail/mark.png` | 132 | icon | rounded |
| `packages/ledgerchat-agent/installer/icon.png`, `icon.ico` | 192; 16, 32, 48 | icon, small | square, rounded |
| `public/favicon-dark*`, `public/boot-mark-dark.webp` | as their light ones | Noche | as their light ones |
| `android/app/src/main/res/mipmap-*` | by density | icon, maskable | `scripts/android/generate.mjs` writes them, from the two 512 px ones |

`assets/ios-icon/` has the four flat layers for Icon Composer, for the day there is an iPhone app. Glass is not baked into them: iOS draws it.

The service worker takes a new name with each build, so installed apps fetch the new files by themselves. The icon on a home screen changes when the system
decides to, and on Android with a new version of the app.
`test/unit/brand/ledger-chat-logo.test.ts` checks sizes, opacity, manifests, the outline, and that no flat picture is left.
