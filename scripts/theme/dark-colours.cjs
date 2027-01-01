/**
 * scripts/theme/dark-colours.cjs: dark mode at the place where the styles are built (postcss.config.js, after Tailwind).
 *
 * Every colour of the brand that a compiled rule writes becomes `rgb(var(--<role>-<hex>, <the same colour>) / <its alpha>)`. In light nobody
 * defines those variables, so each rule paints what it painted before: test/unit/theme/light-stays.test.ts undoes the change and compares.
 * In dark, app/theme-dark.css defines them, once (scripts/theme/dark-palette.cjs). So a screen needs nothing of its own to be dark, and
 * `text-[#141900]`, `bg-white` or a rule of a stylesheet keep being written as always.
 *
 * It does not reach a colour written in code: those go as var(--hl-…), or are read from the style when they are painted.
 */
const { ROLES } = require('./dark-palette.cjs');
const triple = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');
const KNOWN = Object.fromEntries(Object.entries(ROLES).map(([r, m]) => [r, new Map(Object.keys(m).map((h) => [triple(h), h]))]));
/** Drawings, the phones of the landing, and what is dark in both modes: a camera, a video call, a story. */
const AS_THEY_ARE = /components\/(liquid-glass|games?|play|overlap|gifts|device)\/|CallChrome|StoryViewer|PhoneShowcase|DeviceFrame|WalletParticles|activities\.module/;
/** They have dark values of their own, by name. */
const TOKEN_FILES = /app\/(theme-dark|logo-noche|ledger-tokens)\.css$/;
const WORD = /^(color|fill|caret-color|-webkit-text-fill-color|accent-color|text-decoration(-color)?|--tw-prose)/, GROUND = /^(background|--tw-gradient)/, LINE = /^(border|outline|column-rule|stroke|--tw-ring)/;
const roleOf = (prop) => (WORD.test(prop) ? 't' : GROUND.test(prop) ? 'b' : LINE.test(prop) ? 'l' : null);
const ALPHA = '(var\\([^()]*(?:\\([^()]*\\))?[^()]*\\)|[\\d.]+%?)';
const RGB = new RegExp(`rgba?\\(\\s*(\\d+)[\\s,]+(\\d+)[\\s,]+(\\d+)\\s*(?:[,/]\\s*${ALPHA}\\s*)?\\)`, 'g'), HEX = /#([0-9a-f]{6})([0-9a-f]{2})?\b/gi;

/** The grounds that are the same light in both modes, and what is written on them: ink on lime, and the brown of the gold on gold. */
const LIME = /^(#c8fa00|var\(--lime\)|rgba?\(200[ ,]+250[ ,]+0\s*(\/\s*(var\([^)]*\)|1))?\))/i, GOLD = /#(fff6c9|fff8dd|fff4cc|f7e3a8)\b/i;
const back = (...v) => v.map((x) => [`--${x}`, 'initial']);
const ON_LIME = [['--ink', '#141900'], ['--paper', '#fff9f2'], ['--hl-ink', '#141900'], ['--hl-ink-2', '#4b4f3b'], ['--hl-ink-3', '#626554'], ['--ld-ink', '#141900'], ...back('t-141900', 't-292e17', 't-4b4f3b', 't-626554', 'l-141900')];
const ON_GOLD = [['--gold-ink', '#7a5512'], ...back('t-141900', 't-6e470c', 't-7a5512', 't-8f5b00')];

/** The layers of a shadow: split at the commas that are not inside a colour. */
const layers = (v) => { const out = ['']; let deep = 0; for (const c of v) { if (c === '(') deep++; if (c === ')') deep--; if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c; } return out; };

module.exports = () => ({
  postcssPlugin: 'ledger-dark-colours',
  OnceExit(root) {
    const from = (root.source?.input?.file || '').replace(/\\/g, '/');
    if (AS_THEY_ARE.test(from) || TOKEN_FILES.test(from)) return;
    const own = /\.module\.css$/.test(from);
    root.walkDecls((d) => {
      // A shadow falls in both modes. What is not a shadow but is written as one turns: a hairline all round, and the light on an edge.
      if (/^(box-shadow|--tw-shadow)$/.test(d.prop) || (own && /^--/.test(d.prop) && /\dpx/.test(d.value))) {
        if (!/data-(ld-tone|chat-theme|wallpaper-tone|theme)=/.test(d.parent?.selector || '')) d.value = layers(d.value).map((one) => {
          const round = /^\s*(inset\s+)?0(px)?\s+0(px)?\s+0(px)?\s+[\d.]+px\s/.test(one) || /^\s*[^(]*\)\s+0(px)?\s+0(px)?\s+0(px)?\s+[\d.]+px/.test(one);
          const turn = (key, alpha, whole) => { const r = key === '20 25 0' ? (round ? 'l' : null) : 's', h = r && KNOWN[r].get(key); return h ? `rgb(var(--${r}-${h}, ${key}) / ${alpha ?? 1})` : whole; };
          return one.replace(RGB, (m, r, g, b, a) => turn(`${+r} ${+g} ${+b}`, a, m)).replace(HEX, (m, h, a) => turn(triple(h.toLowerCase()), a ? (parseInt(a, 16) / 255).toFixed(3) : undefined, m));
        }).join(',');
        return;
      }
      // A block that is already for one tone says what it wants.
      if (/data-(ld-tone|chat-theme|wallpaper-tone|theme)=/.test(d.parent?.selector || '')) return;
      let k = roleOf(d.prop);
      if (!k && own && /^--/.test(d.prop) && !/\dpx/.test(d.value)) k = 'v';
      if (!k || (/^--/.test(d.prop) && !/^--tw-/.test(d.prop) && k !== 'v')) return;
      const put = (key, alpha, whole) => {
        const h = KNOWN[k].get(key); if (!h) return whole;
        // A veil over the page (ink, a quarter or more of it) is a veil in both modes; a tint of ink is a tint of paper.
        if (k === 'b' && h === '141900' && alpha !== undefined && parseFloat(alpha) >= 0.25 && parseFloat(alpha) < 1) return whole;
        return `rgb(var(--${k}-${h}, ${key}) / ${alpha ?? 1})`;
      };
      d.value = d.value
        // Lime words are on ink, and where ink turned to paper they are its deep green.
        .replace(/^var\(--lime\)/, (m) => (d.prop === 'color' ? 'rgb(var(--t-c8fa00, 200 250 0) / 1)' : m))
        .replace(RGB, (m, r, g, b, a) => put(`${+r} ${+g} ${+b}`, a, m))
        .replace(HEX, (m, h, a) => put(triple(h.toLowerCase()), a ? (parseInt(a, 16) / 255).toFixed(3) : undefined, m));
    });
    root.walkRules((r) => {
      const on = (light) => r.some((d) => d.type === 'decl' && /^background(-color|-image)?$/.test(d.prop) && light.test(d.value));
      const kept = on(LIME) ? ON_LIME : on(GOLD) ? ON_GOLD : null;
      if (kept) r.prepend(...kept.map(([prop, value]) => ({ prop, value })));
    });
  },
});
module.exports.postcss = true;
Object.assign(module.exports, { ON_LIME, ON_GOLD }); // for the tests
