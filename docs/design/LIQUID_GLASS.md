# Liquid glass: one drop for every tab bar

22 December 2026, asked for by the operator ("the best liquid glass in all of Ledger Chat, in every tab"). The post on X given as the reference could not be read by the tools used, so this follows what he wrote and the iOS 26 tab bar.

## What there is

| Piece | File |
|---|---|
| Materials: bars, dock, composer, sheets, cards | `app/glassmorphism.css` |
| Light, press, springs, switches, the drop, the levels | `app/liquid-glass.css` |
| The drop of every tab bar | `components/ui/GlassTabs.tsx` |
| Its physics and optics, without the DOM | `lib/ui/liquid.ts` |
| The bend of the light at its rim | `lib/ui/refraction.ts` |
| How much glass a device draws | `lib/ui/glass-tier.ts`, `components/ui/LiquidGlassFx.tsx` |

Two bars keep their own capsule: the emoji panel, which follows the panes under the finger, and the private wallet, a protected design.

## Rules

- A new tab bar is a `GlassTabs`. `test/unit/ui/glass-tabs.dom.test.ts` fails if a component draws its own.
- `backdrop-filter` only on a few floating surfaces, never on rows of a list, and none on the drop.
- Nothing runs at rest. While the drop moves: one element, no layout read per frame.
- `tone="ink"` where the open tab is dark. `drag={false}` where the bar scrolls sideways or wraps.
- Reduce Motion, Reduce Transparency and forced colours have their own answer in the CSS.

## Why the refraction is on a copy

`backdrop-filter: url()` works only in Chromium. An SVG filter on the element itself is drawn by Safari too, so the drop holds an enlarged copy of the labels and bends that. The middle of the map is flat: a displacement map takes the nearest pixel, and bent letters look jagged.

## The glass kit on every control (26 December 2026)

Asked for by the operator: [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) (MIT) in the whole app. On 5 December only its behaviour was taken, because a page gets about sixteen WebGL contexts. The kit now draws every glass with one.

| Piece | File |
|---|---|
| The kit, byte for byte, with its commit and checksums | `components/liquid-glass/` |
| Which controls it draws, and as what | `lib/ui/glass-hosts.ts` |
| Hangs the glass on them, and takes it off | `components/ui/glass/GlassRuntime.tsx` |
| Milky glass, which never reads the page | `components/ui/glass/milk.ts` |
| The drop of the tab bars, the knob of the switches | `components/ui/glass/drop.ts`, `switches.ts` |
| The brand's colours on it | `app/liquid-glass-kit.css` |

How it works:

- **A class is the switch.** A control says what it is made of (`lg-ink`, `lg-orb`, `ld-btn--primary`), and that is all it takes. A button with colours of its own takes `kit-ink`, `kit-pearl` or `kit-lens`, which paint nothing. Round buttons that stand together go in one `lg-cluster`.
- **It lies on top of the stylesheet's glass.** Without WebGL2 on a graphics card, on a modest device, after a lost context or with "Less glass", each control is what it was, the same size and in the same place.
- **Most of it never pictures the page.** Only clear glass does: a control over a photo, on the full level. Over a video that is moving (a call, a camera) nothing is pictured: the browser's own blur follows it, and costs the page nothing.
- **It waits.** The chunk loads when the page is idle, and on the landing after the first touch, key or scroll. A control that comes in gets its glass once the sheet has come in, one at a time, between frames; never while something scrolls or a finger is down. Nothing runs at rest.
- **What a sheet covers comes last**, so the glasses are for what is seen.
- **Not on Safari yet**, nor on any browser of an iPhone: it does not say who draws, and with no graphics card the kit held the page for nine seconds. They keep the stylesheet's glass until it has been measured on a real one.
- **It gives up by itself.** Where one frame of its start takes more than 350 ms it goes, and does not come back for 30 days (`watchStart`, `lib/ui/glass-support.ts`).
- **Limits:** 14 glasses at once at the full level, 5 at the light one, none at the last (`MOST`). The rest keep the stylesheet's glass.

What stays out, on purpose: rows and bubbles, which come and go under the finger; the wallet card and the ID card, protected designs; the PIN, link codes and whatever is marked `data-lg-secret`; native `<select>` menus, which cannot hold a canvas. And two that were tried and measured, and are better without it (`docs/audit/VERIFICATION_2026-12-26_LIQUID_GLASS.md`): menus, which opened late and came out grey, and the bar over a video call, which took the whole main thread.

Nothing the glass draws leaves the device: the kit makes no request and turns no picture into a file, and a test holds that.

To update the kit, copy its files again, write the commit and the checksums in `VENDORED.json`, and run the tests. It is never edited here: what the brand changes is in `components/ui/glass/`.

## Verify

```bash
npx vitest run test/unit/ui test/unit/chat/dock-lens.test.ts test/unit/chat/liquid-glass.test.ts
node scripts/ui/glass-tabs.mjs http://localhost:3100 glass-shots   # a build with NEXT_PUBLIC_E2E_HARNESS=1
```

The workflow "Settings in WebKit" runs the second one in WebKit and Chromium. Real phones: not verified.
