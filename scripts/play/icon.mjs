/**
 * scripts/play/icon.mjs: the icon of the Google Play page, the logo as it is (public/icon-512.png), 512 px and
 * without round corners: Google Play rounds them. The icons of the app itself are written by scripts/android/generate.mjs.
 *
 *   node scripts/play/icon.mjs          # docs/play/out/icon.png
 */
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

mkdirSync('docs/play/out', { recursive: true });
await sharp('public/icon-512.png').png({ compressionLevel: 9 }).toFile('docs/play/out/icon.png');
