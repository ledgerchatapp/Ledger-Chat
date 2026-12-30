import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import fs from 'node:fs';
import { LOGO_IN_DISC, QR_LOGO_PNG, QR_LOGO_SRC, brandedQrShapes, drawBrandedQr } from '@/lib/chat/brandedQr';

// The geometry behind components/chat/profile/BrandedQr and the saved PNG. The scan itself is
// checked with a real decoder by scripts/qr/check-branded-qr.py; here: what the design may drop.
describe('branded QR geometry', () => {
  const link = 'https://ledgerchat.org/u#AbCdEfGhIjKlMnOpQrStUv';

  it('uses error correction H and keeps three modules of quiet zone', () => {
    const s = brandedQrShapes(link);
    const plain = QRCode.create(link, { errorCorrectionLevel: 'H' });
    expect(s.n).toBe(plain.modules.size);
    expect(s.quiet).toBe(3);
    expect(s.side).toBe(s.n + 6);
  });

  it('draws three finder eyes in the corners and no data dot inside them', () => {
    const s = brandedQrShapes(link);
    expect(s.eyes).toEqual([[3, 3], [3 + s.n - 7, 3], [3, 3 + s.n - 7]]);
    for (const [x, y] of s.dots) {
      for (const [ex, ey] of s.eyes) expect(x > ex && x < ex + 7 && y > ey && y < ey + 7).toBe(false);
    }
  });

  it('the logo clears at most 6 % of the code, well inside what level H recovers (30 %)', () => {
    for (const text of [link, 'ethereum:0x' + 'ab'.repeat(20) + '@1', 'https://ledgerchat.org/connect?s=' + 'x'.repeat(200)]) {
      const s = brandedQrShapes(text);
      const area = Math.PI * s.logo.r ** 2;
      expect(area / (s.n * s.n)).toBeLessThan(0.06);
      expect(s.logo.cx).toBe(3 + s.n / 2);
      for (const [x, y] of s.dots) expect(Math.hypot(x - s.logo.cx, y - s.logo.cy)).toBeGreaterThanOrEqual(s.logo.r);
    }
  });

  it('keeps every other dark module', () => {
    const s = brandedQrShapes(link);
    const m = QRCode.create(link, { errorCorrectionLevel: 'H' }).modules;
    let dark = 0;
    for (let i = 0; i < m.size * m.size; i++) if (m.data[i]) dark++;
    // finder eyes hold 3 × 33 dark modules; the rest are dots except those under the logo
    expect(s.dots.length).toBeGreaterThan(dark - 99 - Math.ceil(Math.PI * (s.logo.r + 1.5) ** 2));
    expect(s.dots.length).toBeLessThan(dark - 99);
  });

  // 30 Dec 2026: on /connect the white square came 1.8 px out of each corner of its frame (380 px, radius 20, 4 px of padding).
  it('the white card has round corners, which come out of no frame it is in', () => {
    const css = (file: string, rule: string, prop: string) => parseFloat(fs.readFileSync(file, 'utf8').match(new RegExp(`\\${rule} \\{[^}]*?[\\s;{]${prop}: (?:min\\()?([\\d.]+)px`))![1]);
    const frame = (name: string, file: string, rule: string, side?: number) => ({ name, r: css(file, rule, 'border-radius'), d: css(file, rule, 'padding'), side: side ?? css(file, rule, 'width') - 2 * css(file, rule, 'padding') });
    const frames = [
      frame('sign in', 'components/connect/ConnectView.module.css', '.qrBox'),
      frame('landing', 'components/landing/site/phones.module.css', '.qrBox'),
      frame('phone link', 'components/link/PhoneLink.module.css', '.qrFrame', 240),
      frame('payment request', 'components/zk/wallet/WalletCard.module.css', '.qrBox', 220),
      frame('your code', 'components/chat/profile/HumanIdCard.module.css', '.qr', 260),
    ];
    /** How far the corner of the card is past the arc of the frame. Nothing, if its own arc starts further in. */
    const out = (f: { r: number; d: number }, corner: number) => { const c = f.r - f.d - corner; return c <= 0 ? 0 : c * Math.SQRT2 + corner - f.r; };
    for (const f of frames) for (const text of ['https://ledgerchat.org', link, 'https://ledgerchat.org/connect?s=' + 'x'.repeat(200)]) {
      const s = brandedQrShapes(text);
      expect(out(f, (s.corner * f.side) / s.side), `${f.name}, ${s.n} modules`).toBeLessThanOrEqual(0);
    }
    expect(out(frames[0], 0), 'a square one does come out: this measure sees it').toBeGreaterThan(2);
  });

  it('those corners leave the three modules of quiet zone around each eye', () => {
    const s = brandedQrShapes(link), eye = s.quiet + 2.4; // 2.4: the corner of an eye (eyeRingPath)
    const gap = Math.SQRT2 * eye - 2.4 - (Math.SQRT2 * s.corner - s.corner);
    expect(gap).toBeGreaterThanOrEqual(3);
  });

  it('the logo in the middle is the official one, on the screen and in the saved picture, and fits its disc', () => {
    for (const f of [QR_LOGO_SRC, QR_LOGO_PNG]) expect(fs.existsSync(`public${f}`), f).toBe(true);
    expect(QR_LOGO_SRC).toMatch(/\/logo\/ledger-chat-mark\.svg$/);
    expect(QR_LOGO_PNG).toMatch(/\/logo\/ledger-chat-mark-1024\.png$/);
    // From the centre of the drawing (a square of 76) to its farthest line, the tail of the front bubble: 46.
    expect((46 / 76) * 2 * LOGO_IN_DISC).toBeLessThan(0.9);
    const view = fs.readFileSync('components/chat/profile/BrandedQr.tsx', 'utf8');
    expect(view).toContain('rx={s.corner} fill="#FFFFFF"');
    expect(view).toContain('img.src = QR_LOGO_PNG;');
    expect(view).not.toMatch(/logoSrc/);
  });

  it('the saved picture draws the same corners, also where the browser has no roundRect', () => {
    const arcs: number[] = [], images: number[][] = [];
    const ctx = new Proxy({}, { get: (_, k) => (k === 'roundRect' ? undefined : k === 'arcTo' ? (...a: number[]) => arcs.push(a[4]) : k === 'drawImage' ? (_i: unknown, ...a: number[]) => images.push(a) : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
    const kept = globalThis.Path2D; (globalThis as { Path2D: unknown }).Path2D = class {};
    try { drawBrandedQr(ctx, link, 0, 0, 780, {} as CanvasImageSource); drawBrandedQr(ctx, link, 0, 0, 780, null, 48); } finally { (globalThis as { Path2D: unknown }).Path2D = kept; }
    const s = brandedQrShapes(link);
    [...Array(4).fill((s.corner * 780) / s.side), ...Array(4).fill(48)].forEach((r, i) => expect(arcs[i]).toBeCloseTo(r, 6));
    expect(arcs).toHaveLength(8);
    expect(images).toHaveLength(1);
    expect(images[0][2]).toBeCloseTo(s.logo.r * 2 * LOGO_IN_DISC, 6);
  });
});
