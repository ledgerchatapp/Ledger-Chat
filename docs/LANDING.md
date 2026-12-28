# Landing page

## One tree

Since 21 November 2026 `/` renders one tree for every screen (`components/landing/site`): a server-rendered page with a
few client islands and native scrolling. The separate phone landing of 19 November and the immersive one are retired.

Only the document shell differs by device (`lib/landing/device.ts`, `middleware.ts`): on a phone the root layout mounts none
of the app's fixed layers or providers, and links into the app are full page loads. Next 15.5 replaces the page's `Vary` with
its own, so since 16 December 2026 `/` is `Cache-Control: private` (`next.config.js`): browsers keep it, shared caches do not.

## What it is about

A conversation has two sides: what the people in it see, and what everybody else does. The landing of 28 December 2026
(`components/landing/site/HomeLanding.tsx`) shows both.

- **One switch for the whole page.** Two radio buttons that stay at the foot of the screen while there are screens to turn. They set one
  number, `--out`, through `:has()`, so the page turns before any script and without one. Every display holds its two sides
  (`Phones.tsx`, `TwoSides`).
- **What is seen from outside is always written**, under each chapter and on both sides of the switch. A limit goes next to the
  thing it limits, not in a note at the end.
- **Then the page turns to ink** and says it of everybody. Our own row is the list that the app shows in Settings
  (`lib/privacy/server-sees.ts`); nobody types it twice.
- **Everything the app does has a row** in `lib/landing/capabilities.ts`: its state, where it works, the page that explains it and the
  file that shows it. The map of the landing and `/everything` are drawn from there. A new function gets its row in the pull
  request that builds it. What has not been tried where people will use it is «In testing», and says what it lacks.
- **The chapter of the direct link is built and off** (`DIRECT_CHAPTER` in `lib/landing/home.ts`) until its test with two phones.

| File | What it has |
|---|---|
| `lib/landing/home.ts` | What the landing says |
| `lib/landing/capabilities.ts` | What the app does |
| `lib/landing/chapters.ts` | The Duo, the questions, the closing, and all of `/how-it-works` |
| `lib/landing/claims.ts` | What may be said, and the five labels |
| `site.module.css`, `pages`, `home`, `phones`, `duo`, `deep`, `everything` | What every public page uses, what the pages of reading share, and what each part uses alone |

To look at it without Next.js: `node scripts/design/preview/site.mjs /tmp/site home en,es,de,ru,zh`.

## Rules, and what holds them

- **Scrolling:** native. Passive listeners only, no fixed body, no nested scroller. What moves is read first and written after.
- **Motion:** transform and opacity. None with reduced motion, and the page still shows the end of each story.
- **Media:** the hero picture is WebP with `fetchpriority="high"`; every other picture is lazy. The frames of the folding phone
  start after the page has loaded, at the size the screen needs, and are decoded in a worker.
- **Scripts:** an island never brings the app with it (`test/unit/landing/weight.test.ts`).
- **Copy:** all text comes from `lib/landing/`. `test/unit/landing/{home,capabilities,claims-register,honest-landing}.test.ts` hold it to the code.
- **Texts of a phone:** the page is drawn on the server, which has the whole dictionary. A phone gets only the texts that its scripts use, a
  dozen (`scripts/page-strings.mjs`, `DRAWN_ON_THE_SERVER`).

## Budgets

Set on 23 December 2026 to the page there is, a little above what it measured that day, so that a check turns red when the
landing gets worse. The ones before were for the phone landing retired in November and had been red since.

| What | Where | Budget | Before |
|---|---|---|---|
| JavaScript of the page, gzip, without the framework | `scripts/ui/mobile-budget.mjs` | 60 KB | 60 KB |
| CSS, gzip | `scripts/ui/mobile-budget.mjs` | 68 KB | 25 KB |
| Hero picture, its largest file for a phone | `scripts/ui/mobile-budget.mjs` | 60 KB | 120 KB |
| Largest paint, simulated phone | `lighthouserc.mobile.json` | 4 s | 2 s |
| Performance | `lighthouserc.mobile.json` | 0.85 | 0.95 |
| Blocked time, layout shift, contrast, accessibility | `lighthouserc.mobile.json` | 100 ms, 0.02, all, 0.95 | the same |
| Scroll on an iPhone 15 (WebKit), 95th percentile between frames | `scripts/ui/landing-webkit.mjs` | 2.5 times the same scroll with the page hidden, 40 ms at least; the middle of five passes | 28.5 ms, one pass |
| Scroll on a Pixel 7, processor 4 times slower | `scripts/ui/landing-webkit.mjs` | 25 ms and no frame over 50 ms, most of three passes | the same, one pass |

By default Next.js fills each style file up to 100 KB with those of any other page, so the landing got heavier when the dashboard did, and
splitting a module did not make it lighter. Since 28 December 2026 the build uses `cssChunking: 'strict'` (`next.config.js`): styles load in
the order they are imported, and a file takes those of another page only while it is under 30 KB.

A budget goes down when the page gets lighter. It goes up only with the operator's word and a line here.
The measures behind them: `docs/audit/VERIFICATION_2026-12-23_PORTADA.md`.
