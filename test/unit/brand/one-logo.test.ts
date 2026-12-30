/**
 * 30 Dec 2026: the sign-in code still had the world map of the former name in the middle, five days after "there is one logo". Text
 * searches did not find it, because a copy was called mark-96.webp and another came out of a stylesheet. Here the former brand is
 * looked for by name in the sources and by its drawing in the pictures. docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md
 */
import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import sharp from 'sharp';
import retired from '@/lib/brand/retired.json';

const files = (roots: string) => execSync(`git ls-files -co --exclude-standard -- ${roots}`, { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => f && fs.existsSync(f));
/** The world map, 24 by 24 in greys. Its copies are at 3 of it, and no other picture of the site is under 30. */
const MAP = Buffer.from('//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////79/P37/v/////////+/////////////v7////////////+/v39/f7+//////z8/vvFaqmV1P/39v7+/v76//38/P3///7/6LJ0YWEAkv/j5//t5fByu//5/////7nNlGCFgKoXwP//xMXNmUoNMWputM/68S0UGCJZrM++8ODtTio3HBgeGBEbHWv49L7LOw1XZW7//9+LQBoYHh4dHB2mwP3//vz/og0PJLP4/+puZzIYFRsYHkXL//3+//z++GtFwv/6/6wlZVIxSiQgTc36/v7////+//bWmJLx/5ErEhqY88KajNv//f///////vr/iwJA6//0PiDS///fp5G6//7///////z/5RiC//v/aGfp//r/qSJV/vv///////3/uHb//v7/7fP//v//7d2+7eD///////7/0M///f///v3+////////+fv///////////3+/////v7//////v39/////////////v7//////////////////v//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////', 'base64');
export async function distance(file: string | Buffer) {
  const px = await sharp(file).flatten({ background: '#fff' }).resize(24, 24, { fit: 'fill' }).greyscale().raw().toBuffer();
  return px.reduce((sum, x, i) => sum + Math.abs(x - MAP[i]), 0) / MAP.length;
}

describe('one logo', () => {
  it('the pictures of the former brand are gone, and their addresses lead to a picture that is there', () => {
    for (const { from, to } of retired.files) {
      expect(fs.existsSync(`public${from}`), from).toBe(false);
      expect(fs.existsSync(`public${to}`), to).toBe(true);
    }
  });

  it('the site answers those addresses with the current logo', async () => {
    const config = createRequire(import.meta.url)(`${process.cwd()}/next.config.js`) as { redirects(): Promise<{ source: string; destination: string; permanent: boolean }[]> };
    const rules = await config.redirects();
    for (const { from, to } of retired.files) expect(rules).toContainEqual({ source: from, destination: to, permanent: true });
  });

  it('no source names them', () => {
    const names = new RegExp(retired.files.map(({ from }) => from.split('/').pop()!.replace('.', '\\.')).join('|'));
    const said = files('app components lib hooks public android packages scripts middleware.ts README.md docs/design docs/BRAND_ICON.md')
      .filter((f) => /\.(tsx?|m?js|css|json|html|xml|kt|java|py|md|webmanifest|svg)$/.test(f) && f !== 'lib/brand/retired.json' && names.test(fs.readFileSync(f, 'utf8')));
    expect(said).toEqual([]);
  });

  it('no picture is the world map under another name', async () => {
    // The drawing itself, so that this test is known to see it: land in black on white, as in the file that was taken out.
    const again = await sharp(MAP, { raw: { width: 24, height: 24, channels: 1 } }).resize(96, 96).png().toBuffer();
    expect(await distance(again)).toBeLessThan(12);
    const found: string[] = [];
    for (const f of files('public assets docs/readme android packages app').filter((f) => /\.(png|webp|jpe?g|avif)$/.test(f) && !/logostoken|\/stickers|\/gifts\/|\/duo\//.test(f))) if (await distance(f) < 20) found.push(f);
    expect(found).toEqual([]);
  }, 60_000);

  it('every picture is a picture', () => {
    // public/wallets/trust.png was a web page saved with the name of one.
    const is = (b: Buffer) => { const h = b.subarray(0, 12).toString('latin1'); return /^\x89PNG|^\xff\xd8|^GIF8|^RIFF[^]{4}WEBP|^[^]{4}ftyp|^\0\0\x01\0/.test(h) || /<svg[\s>]/.test(b.toString('utf8')); };
    expect(is(Buffer.from('<!DOCTYPE html><html>'))).toBe(false);
    expect(files('public app').filter((f) => /\.(png|jpe?g|webp|avif|ico|gif|svg)$/i.test(f) && !is(fs.readFileSync(f)))).toEqual([]);
  });
});
