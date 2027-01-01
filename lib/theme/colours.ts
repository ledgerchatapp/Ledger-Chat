/**
 * lib/theme/colours.ts: a colour of the brand written in code (`style={{…}}`, an SVG), so that it follows dark mode like the ones of a
 * stylesheet. It gives what scripts/theme/dark-colours.cjs writes in the stylesheets: the same colour in light, and in dark the value that
 * scripts/theme/dark-palette.cjs has for that job. words: text, icons and strokes that are read. ground: what is under them. line: edges.
 *
 * Not for a canvas, nor for what is the same in both modes (a logo, a code, a photo): there the colour goes as it is.
 */
const triple = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const of = (role: 't' | 'b' | 'l') => (hex: `#${string}`, alpha?: number): string =>
  `rgb(var(--${role}-${hex.slice(1).toLowerCase()}, ${triple(hex)})${alpha === undefined ? '' : ` / ${alpha}`})`;

export const words = of('t');
export const ground = of('b');
export const line = of('l');
