/**
 * scripts/theme/dark-palette.cjs: what each colour of the brand is in dark mode (docs/design/DARK_MODE.md). The only place that says it.
 *
 * ROLES: for a colour written by hand, its dark value by what it does. t: words and signs. b: grounds. l: lines. s: the light on an edge, in a shadow. v: a variable of a
 * stylesheet of its own, which may be used for any of the three: inks turn as words do, and papers as grounds do.
 * TOKENS: the dark value of each named colour of the app. No colour here is new: they are tones of scripts/brand/palette.mjs and of
 * app/ledger-ds.css, and the values of --ld-* and --lg-* are the ones the dark chat themes had since 23 December 2026 (design 230).
 */
const INKS = { '141900': 'fff9f2', '2f351a': 'e8e8e6', '3b4126': 'e8e8e6', '292e17': 'e8e8e6', '333922': 'e8e8e6', '4b4f3b': 'd3d4ce', '626554': 'b6b8b0', '757869': 'b6b8b0' };
const LIT = { 'c0362c': 'ff6a5c', 'a82e25': 'ff6a5c', '8f5b00': 'efb543', '6e470c': 'efb543', '7a5512': 'efb543', '3d6b00': '9cc21a', '335a00': '9cc21a', '6f9400': '9cc21a' };
const PAPERS = { 'fff9f2': '1c220a', 'f9f3ea': '141900', 'faf4ec': '141900', 'f2ede4': '292e17', 'e8e8e6': '333922', 'd3d4ce': '4b4f3b', 'faffe6': '222a00', 'f4ffcc': '222a00', 'ecffa8': '2e3800', 'fdeeec': '3a0f0b', 'f1c7c3': '6f1d17', 'fdf5e6': '2a1d14', 'f1dcb0': '4a2f1c', 'fff5f4': '3a0f0b', 'fffdf6': '2a1d14', 'fbf3dd': '2a1d14', 'f1e1b6': '4a2f1c' };
const ROLES = {
  t: { ...INKS, ...LIT, '93958a': '93958a', 'b6b8b0': '626554', 'd3d4ce': '4b4f3b', 'e8e8e6': '333922', 'c8fa00': '3d6b00', 'ecffa8': '3d6b00', 'f2ede4': '292e17', 'f9f3ea': '141900', 'fff9f2': '141900', 'faffe6': '141900' },
  b: { ...INKS, ...LIT, ...PAPERS, '93958a': '757869', 'b6b8b0': '626554' },
  l: { ...INKS, ...LIT, ...PAPERS, '626554': '93958a', '757869': '93958a', '93958a': '757869', 'b6b8b0': '626554', 'f9f3ea': '292e17', 'ecffa8': '3f4d00', 'f4ffcc': '2e3800', 'faffe6': '2e3800' },
  s: { 'fff9f2': '4b4f3b', 'f9f3ea': '4b4f3b', 'f2ede4': '333922', 'e8e8e6': '333922', 'd3d4ce': '4b4f3b', 'b6b8b0': '626554', '93958a': '757869' },
  v: { ...INKS, ...LIT, ...PAPERS, 'b6b8b0': '626554' },
};
const TOKENS = {
  // app/ledger-tokens.css
  '--paper': '#141900', '--ink': '#fff9f2', '--lime-tint': '#222a00', '--lime-soft': '#2e3800', '--grey-50': '#333922', '--grey-100': '#626554', '--grey-200': '#93958a', '--grey-300': '#b6b8b0',
  '--hl-bg': '#141900', '--hl-bg-subtle': '#1c220a', '--hl-bg-muted': '#292e17', '--hl-bg-hover': '#292e17', '--hl-bg-pressed': '#333922',
  '--hl-border': '#333922', '--hl-border-strong': '#4b4f3b',
  '--hl-ink': '#fff9f2', '--hl-ink-2': '#d3d4ce', '--hl-ink-3': '#b6b8b0', '--hl-ink-4': '#93958a', '--hl-ink-inverse': '#141900',
  '--hl-primary': '#fff9f2', '--hl-on-primary': '#141900', '--hl-primary-hover': '#e8e8e6',
  '--hl-accent': '#fff9f2', '--hl-accent-hover': '#d3d4ce', '--hl-accent-subtle': '#222a00', '--hl-focus': '#fff9f2',
  '--hl-success': '#9cc21a', '--hl-success-subtle': '#2e3800', '--hl-warning': '#efb543', '--hl-warning-subtle': '#2a1d14', '--hl-warning-border': '#4a2f1c',
  '--hl-danger': '#ff6a5c', '--hl-danger-subtle': '#3a0f0b',
  '--hl-shadow-xs': '0 1px 2px rgba(20, 25, 0, 0.3)', '--hl-shadow-sm': '0 1px 3px rgba(20, 25, 0, 0.4)', '--hl-shadow-md': '0 8px 24px -6px rgba(20, 25, 0, 0.6)', '--hl-shadow-lg': '0 24px 48px -12px rgba(20, 25, 0, 0.7)',
  '--ledger-n-900': '#fff9f2', '--ledger-n-800': '#e8e8e6', '--ledger-n-700': '#d3d4ce', '--ledger-n-600': '#b6b8b0', '--ledger-n-500': '#b6b8b0',
  '--ledger-n-400': '#93958a', '--ledger-n-300': '#4b4f3b', '--ledger-n-200': '#333922', '--ledger-n-100': '#292e17', '--ledger-n-000': '#141900',
  // app/globals.css
  '--bg-page': '#141900', '--bg-surface': '#1c220a', '--bg-card': '#1c220a', '--text-primary': '#fff9f2', '--text-secondary': '#d3d4ce', '--text-muted': '#93958a',
  '--border-main': 'rgba(255, 249, 242, 0.10)', '--glass-bg': 'rgba(28, 34, 10, 0.60)', '--glass-border': 'rgba(255, 249, 242, 0.08)',
  // app/ledger-ds.css
  '--ld-ink': '#fff9f2', '--ld-text-2': '#d3d4ce', '--ld-text-3': '#b6b8b0', '--ld-line': '#333922', '--ld-divider': '#333922', '--ld-canvas': '#141900', '--ld-surface': '#1c220a',
  '--ld-subtle': '#292e17', '--ld-control-line': '#4b4f3b', '--ld-ok': '#9cc21a', '--ld-warn': '#efb543', '--ld-warn-bg': '#2a1d14', '--ld-warn-line': '#4a2f1c',
  '--ld-danger': '#ff6a5c', '--ld-danger-line': '#6f1d17', '--ld-on-ink': '#141900', '--ld-shadow-1': '0 1px 2px rgba(20, 25, 0, 0.4)', '--ld-scrim': 'rgba(20, 25, 0, 0.6)',
  // app/glassmorphism.css: the ones its dark block does not have
  '--lg-ink': '#fff9f2', '--lg-ink-2': '#e8e8e6', '--lg-ink-soft': '#d3d4ce', '--lg-ink-mute': '#b6b8b0', '--lg-canvas': '#141900',
  '--lg-dock': 'rgba(41, 46, 23, 0.78)', '--lg-sheet': 'rgba(28, 34, 10, 0.94)', '--lg-smoke': 'rgba(255, 249, 242, 0.14)',
  '--lg-bevel': 'inset 0 1px 0 0 rgba(255, 249, 242, 0.14), inset 0 0 0 1px rgba(255, 249, 242, 0.08)', '--lg-hair': '0 0 0 0.5px rgba(255, 249, 242, 0.10)', '--lg-float-lg': '0 32px 64px -24px rgba(20, 25, 0, 0.7)',
};
/** More contrast, over the dark ones: the values of `.ld-contrast-more [data-chat-theme="dark"]` in app/ledger-ds.css. */
const MORE = { '--ld-text-2': '#e8e8e6', '--ld-text-3': '#d3d4ce', '--ld-line': '#757869', '--ld-divider': '#626554', '--ld-control-line': '#757869' };
/** Noche (docs/BRAND_ICON.md): the variables of components/shared/LedgerChatLogo.tsx. */
const LOGO = {
  '--logo-plate-1': '#272b34', '--logo-plate-2': '#08090b', '--logo-back-1': '#ffffff', '--logo-back-2': '#c6c8d0', '--logo-line-1': '#ffffff', '--logo-line-2': '#c9ccd4',
  '--logo-inside': '#0e0e11', '--logo-gold': '#ffc94f', '--logo-glass': "url('/brand/ledger-chat/logo/app/noche-192.webp')",
};
module.exports = { ROLES, TOKENS, MORE, LOGO };
