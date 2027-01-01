/**
 * scripts/theme/build.mjs: writes app/theme-dark.css from scripts/theme/dark-palette.cjs. Run it after changing the palette:
 *
 *   node scripts/theme/build.mjs          writes
 *   node scripts/theme/build.mjs --check  fails if the file is not what it would write (test/unit/theme/dark-palette.test.ts does it too)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { ROLES, TOKENS, MORE, LOGO } = createRequire(import.meta.url)('./dark-palette.cjs');
const triple = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');
/** What is the same in both modes. A message of one's own sits on the accent of its theme, and the styles with colours of their own (Terminal, Neon…) bring both. */
const KEPT = ':is([data-tone="fixed"], .msg-bubble-sent:not(.msg-bubble-plain), .msg-bubble-fixed, .msg-bubble-own)';
/**
 * The private wallet and the identity card write some inks in the code, and their files are not touched (test/unit/design/protected-surfaces.json).
 * So the ink is found as the browser writes it in `style`, and goes through the same variables: what stays light, stays light. Not where the
 * same `style` brings its own ground: the two were chosen together (a person's tones, the theme of a chat, a coin).
 */
const WRITTEN = ['141900', '4b4f3b', '626554', '93958a', '3d6b00', 'c0362c', '8f5b00', '7a5512'];
const inStyle = () => WRITTEN.map((h) => { const c = `color: rgb(${triple(h).split(' ').join(', ')})`; return `:root[data-theme="dark"] [style*="${c}"]:not([style*="-${c}"], [style*="background"]) { color: rgb(var(--t-${h}, ${triple(h)})) !important; }`; }).join('\n');
const FILE = 'app/theme-dark.css', SOURCES = ['app/ledger-tokens.css', 'app/globals.css', 'app/ledger-ds.css', 'app/glassmorphism.css'];
const block = (o, per = 4) => { const e = Object.entries(o).map(([k, v]) => `${k}: ${v};`), out = []; for (let i = 0; i < e.length; i += per) out.push('  ' + e.slice(i, i + per).join(' ')); return out.join('\n'); };

/** The light value of every token, as its own stylesheet says it in `:root`. */
export function light(root = '.') {
  const all = {};
  for (const f of SOURCES) for (const [, body] of readFileSync(`${root}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|\n)\s*:root\s*\{([^}]*)\}/g)) for (const [, k, v] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) all[k] ??= v.replace(/\s+/g, ' ').trim();
  return all;
}
/** What the dark block of the glass sets by itself, and a fixed piece has to undo as well. */
export const glassTokens = (root = '.') => [...readFileSync(`${root}/app/glassmorphism.css`, 'utf8').match(/\[data-ld-tone="dark"\] \{([^}]*)\}/)[1].matchAll(/(--lg-[\w-]+):/g)].map((m) => m[1]);

export function css(root = '.') {
  const was = light(root), names = [...new Set([...Object.keys(TOKENS), ...glassTokens(root)])];
  const missing = names.filter((n) => !(n in was)); if (missing.length) throw new Error(`no light value for ${missing.join(', ')}`);
  const roles = Object.fromEntries(Object.entries(ROLES).flatMap(([r, m]) => Object.entries(m).map(([h, to]) => [`--${r}-${h}`, triple(to)])));
  return `/* Written by scripts/theme/build.mjs from scripts/theme/dark-palette.cjs. Do not edit it here: docs/design/DARK_MODE.md. */
/* Dark mode. The person turns it on (lib/theme/appearance.ts puts data-theme on <html>); light is the default, and nothing here runs in light. */
@media not print { /* on paper it is always light */
:root[data-theme="dark"] {
  color-scheme: dark !important;
${block(roles, 6)}
${block(TOKENS)}
}
:root[data-theme="dark"].ld-contrast-more {
${block(MORE, 5)}
}
html[data-theme="dark"], html[data-theme="dark"].light { background-color: #141900 !important; color-scheme: dark !important; }
html[data-theme="dark"] body { background-color: #141900; color: #fff9f2; }
:root[data-theme="dark"] :is([data-chat-page="true"], .lg-canvas) { background-image: none; }
:root[data-theme="dark"] :is(.lg-sheet, .lg-drawer) { background-image: none; }
:root[data-theme="dark"] ::selection { color: #141900; } /* on lime */
/* The drop of a tab bar and the switches: what moves is lighter than what it moves on, in both modes. */
:root[data-theme="dark"] .lg-tabs[data-lg-tabs="pearl"] > .lg-tabs__lens { background: rgba(75, 79, 59, 0.94); box-shadow: inset 0 1px 0 rgba(255, 249, 242, 0.14), 0 0 0 0.5px rgba(255, 249, 242, 0.1); }
:root[data-theme="dark"] .lg-tabs[data-lg-tabs="ink"] > .lg-tabs__lens { background: rgba(255, 249, 242, 0.94); box-shadow: 0 2px 5px -2px rgba(20, 25, 0, 0.5); }
:root[data-theme="dark"] .lg-tabs[data-lg-held=""] > .lg-tabs__lens { background: #292e17; }
:root[data-theme="dark"] .lg-tabs[data-lg-glass] > .lg-tabs__lens { background: none; box-shadow: none; }
:root[data-theme="dark"] [role="switch"]:is(.ld-switch, .lg-ink, .lg-recessed) { background-color: #4b4f3b; }
:root[data-theme="dark"] [role="switch"][aria-checked="true"]:is(.ld-switch, .lg-ink, .lg-recessed) { background-color: #3f4d00; }
:root[data-theme="dark"] [role="switch"] :is(.ld-switch__knob, .brand-knob) { background-color: #fff9f2; }

:root[data-theme="dark"] [data-aztec-mark="paper"]:not([data-tone="fixed"] *) > img:not([hidden]) { display: none !important; }
:root[data-theme="dark"] [data-aztec-mark="paper"]:not([data-tone="fixed"] *) > img[hidden] { display: block !important; }

/* Somebody else's logo, whose letters are dark and whose only file is for a light ground: it brings its piece of paper. */
:root[data-theme="dark"] [data-on-paper]:not([data-tone="fixed"] *) { width: max-content; max-width: 100%; padding: 0 10px; border-radius: 9px; background: #fff9f2; }

/* Inks written in the code of the private wallet and the identity card, whose files stay as they are. */
${inStyle()}

/* A piece that is the same in both modes: a code that has to be read, a photo, a camera. Everything goes back to its light value in it.
   No weight: a card that has tokens of its own (ConnectView, .about) keeps them. */
:where(:root[data-theme="dark"] ${KEPT}) {
  color-scheme: light;
${block(Object.fromEntries(Object.keys(roles).map((k) => [k, 'initial'])), 8)}
${block(Object.fromEntries(names.map((n) => [n, was[n]])))}
}
:where(:root[data-theme="dark"] [data-tone="fixed"]) { color: #141900; } /* no weight: only for the words that say no colour */
}
/* While the mode changes nothing fades: each card would do it at its own pace. */
html[data-theme-turning] *, html[data-theme-turning] *::before, html[data-theme-turning] *::after { transition: none !important; }
`;
}
/** Apart, because its colours are the logo's and not the brand's (scripts/brand/files.mjs). */
export const logo = () => `/* Written by scripts/theme/build.mjs: in dark mode the logo is Noche (docs/BRAND_ICON.md). In a piece that stays light, and on paper, it is Lente. */
@media not print {
:root[data-theme="dark"] {
${block(LOGO, 3)}
}
:root[data-theme="dark"] [data-tone="fixed"] { ${Object.keys(LOGO).map((k) => `${k}: initial;`).join(' ')} }
}
`;
export const FILES = { [FILE]: css, 'app/logo-noche.css': logo };
if (process.argv[1]?.endsWith('build.mjs')) for (const [file, write] of Object.entries(FILES)) {
  const now = write();
  if (!process.argv.includes('--check')) { writeFileSync(file, now); console.log(`${file}: ${(now.length / 1024).toFixed(1)} KB`); }
  else if (readFileSync(file, 'utf8') !== now) { console.error(`${file} is not what scripts/theme/dark-palette.cjs says. Run: node scripts/theme/build.mjs`); process.exitCode = 1; }
}
