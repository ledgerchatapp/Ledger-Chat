/**
 * 3 Dec 2026: "Dialogue" is the official Ledger Chat logo. Every icon a browser or a phone asks for
 * is the new drawing at its real size, the manifests list them (with maskable icons for Android), the
 * app and the docs draw it. Since 25 Dec 2026 it is the only logo: HLLogo draws no other.
 * 1 Jan 2027: the operator chose it in glass, "Lente" (docs/plan/DECISIONES_2027-01-01.md, D-1). The outline did not change.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import sharp from 'sharp';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const png = (p: string) => {
  const b = fs.readFileSync(p);
  expect(b.subarray(1, 4).toString('ascii'), p).toBe('PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
};

describe('official Ledger Chat logo', () => {
  it('every icon file exists at its real size', () => {
    const sizes: Record<string, number> = {
      'public/apple-touch-icon.png': 180, 'app/apple-icon.png': 180, 'public/icon-192.png': 192, 'public/icon-512.png': 512,
      'public/icon-maskable-192.png': 192, 'public/icon-maskable-512.png': 512, 'public/favicon-32x32.png': 32, 'public/favicon.png': 32,
      'public/favicon-16x16.png': 16, 'public/icons/icon-192x192.png': 192, 'public/brand/ledger-chat/logo/ledger-chat-icon-1024.png': 1024,
    };
    for (const [p, s] of Object.entries(sizes)) { const d = png(p); expect([d.w, d.h], p).toEqual([s, s]); }
  });
  it('home screen icons are opaque, because iOS fills transparent pixels with black', () => {
    for (const p of ['public/apple-touch-icon.png', 'app/apple-icon.png', 'public/icon-192.png', 'public/icon-512.png', 'public/icon-maskable-512.png'])
      expect(png(p).colorType, p).toBe(2); // truecolour, no alpha
  });
  it('the vector masters exist and use the brand colours', () => {
    for (const f of ['icon', 'icon-dark', 'icon-maskable', 'mark', 'mark-dark']) expect(read(`public/brand/ledger-chat/logo/ledger-chat-${f}.svg`), f).toMatch(/#f5d57f/i);
    for (const f of ['icon-small', 'icon-small-dark']) expect(read(`public/brand/ledger-chat/logo/ledger-chat-${f}.svg`), f).toMatch(/#e6b243|#ffc94f/i); // flat gold at 32 px and below
    expect(read('public/favicon.svg')).toContain('rx="22.37"');
  });
  it('both manifests list the icons, maskable ones included', () => {
    const json = JSON.parse(read('public/manifest.json'));
    const ts = read('app/manifest.ts');
    for (const src of ['/icon-192.png', '/icon-512.png', '/icon-maskable-192.png', '/icon-maskable-512.png', '/apple-touch-icon.png']) {
      expect(json.icons.map((i: any) => i.src)).toContain(src);
      expect(ts).toContain(`'${src}'`);
    }
    expect(json.icons.filter((i: any) => i.purpose === 'maskable')).toHaveLength(2);
  });
  it('the app, sign in, loading screen and docs draw the new logo, and there is no other', () => {
    expect(read('components/shared/HLLogo.tsx')).toMatch(/return <LedgerChatLogo /);
    expect(read('components/shared/HLLogo.tsx')).not.toMatch(/worldmap/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('<HLLogo variant="mark" size={40} brand="ledger-chat" label="Ledger Chat" />');
    expect(read('components/docs/v2/DocsHeader.tsx')).toContain('<HLMark size={26} label="Ledger Chat" />');
    expect(read('components/connect/ConnectView.tsx')).toContain('<HLLogo size={30} label="Ledger Chat" />');
    expect(read('app/icon.tsx')).toContain("'favicon-32x32.png'");
    expect(read('app/apple-icon.tsx')).toContain("'apple-touch-icon.png'");
    expect(read('components/chat/ChatCredit.tsx')).toMatch(/<HLLogo size=\{20\} variant="mark" \/>/);
    expect(fs.existsSync('app/icon.jpg')).toBe(false);
  });
  it('the brand page documents it', () => {
    const brand = read('lib/docs/pages/brand.ts');
    expect(brand).toContain('{ t: "h2", text: "Ledger Chat logo", id: "logo" }');
    expect(brand).toContain('/brand/ledger-chat/logo/ledger-chat-icon.svg');
  });
  /** The outline is the one of 3 December 2026 in every drawing: what may change is the material. */
  it('keeps its outline, point for point', () => {
    const BACK = 'M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z';
    const FRONT = 'M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z';
    for (const f of ['components/shared/LedgerChatLogo.tsx', 'public/favicon.svg', 'app/icon.svg', ...['icon', 'icon-dark', 'icon-small', 'icon-small-dark', 'icon-maskable', 'mark', 'mark-dark'].map((n) => `public/brand/ledger-chat/logo/ledger-chat-${n}.svg`)]) {
      expect(read(f), f).toContain(BACK);
      expect(read(f), f).toContain(FRONT);
    }
  });
  /** The flat bubble was one colour from edge to edge. In glass it is lighter below than above, in every picture that is served. */
  it('no picture is left with the flat drawing', async () => {
    const icon = (p: string, scale = 0.84) => ({ p, at: (x: number, y: number) => [0.5 + ((x - 50) / 100) * scale, 0.5 + ((y - 50) / 100) * scale] });
    const pictures = [icon('public/apple-touch-icon.png'), icon('public/icon-192.png'), icon('public/icon-512.png'), icon('public/icon-maskable-512.png', 0.68), icon('public/icons/icon-192x192.png'), icon('app/icon.png'), icon('app/apple-icon.png'), icon('public/boot-mark.webp', 0.96), icon('packages/ledgerchat-agent/installer/icon.png'), icon('public/brand/ledger-chat/mail/mark.png'), icon('public/brand/ledger-chat/logo/ledger-chat-icon-1024.png'), icon('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png')];
    for (const { p, at } of pictures) {
      const { data, info } = await sharp(p).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const light = ([u, v]: number[]) => { const i = (Math.round(v * info.height) * info.width + Math.round(u * info.width)) * 3; return data[i] + data[i + 1] + data[i + 2]; };
      expect(light(at(24, 48)) - light(at(30, 25)), p).toBeGreaterThan(9);
    }
  });
  it('the app lays the glass over the vector above 32 px, and nothing below', () => {
    const src = read('components/shared/LedgerChatLogo.tsx');
    expect(src).toContain('/brand/ledger-chat/logo/app/lente-192.webp');
    expect(src).toMatch(/const small = size <= 32;/);
    expect(src).toMatch(/\{small \? null : <span aria-hidden="true"/);
  });
  /** A new hash here is a decision of the operator. The last one: docs/plan/DECISIONES_2027-01-01.md, D-1. */
  it('is the same, file by file', () => {
    const files: Record<string, string> = {
      'app/icon.svg': '47c38bc98c5aaf61',
      'components/shared/LedgerChatLogo.tsx': '93fc88081ada6ac1',
      'public/apple-touch-icon.png': '365dcb593a80b11c',
      'public/brand/ledger-chat/logo/app/lente-192.webp': 'def559dc718fc616',
      'public/brand/ledger-chat/logo/ledger-chat-icon-1024.png': '6fc9086dfeb292d8',
      'public/brand/ledger-chat/logo/ledger-chat-icon-dark-1024.png': '9721673100d45a6d',
      'public/brand/ledger-chat/logo/ledger-chat-icon-dark.svg': 'cca33127242cc347',
      'public/brand/ledger-chat/logo/ledger-chat-icon-maskable.svg': '13c102b1f32d6fe6',
      'public/brand/ledger-chat/logo/ledger-chat-icon-small-dark.svg': 'a11fcba05c97dd01',
      'public/brand/ledger-chat/logo/ledger-chat-icon-small.svg': 'a1cefba40396a7d4',
      'public/brand/ledger-chat/logo/ledger-chat-icon.svg': '0b9b42cc06a7fde0',
      'public/brand/ledger-chat/logo/ledger-chat-mark-1024.png': 'db306e8298ba331a',
      'public/brand/ledger-chat/logo/ledger-chat-mark-dark-1024.png': '56976eb27d1c45b7',
      'public/brand/ledger-chat/logo/ledger-chat-mark-dark.svg': '87e899fb7dab7024',
      'public/brand/ledger-chat/logo/ledger-chat-mark.svg': 'd3a6f090c6fb2fa7',
      'public/favicon.svg': '47c38bc98c5aaf61',
      'public/icon-512.png': 'd2164056f40c4e6a',
    };
    for (const [f, h] of Object.entries(files)) expect(createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16), f).toBe(h);
  });
});
