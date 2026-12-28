import { readFile } from 'fs/promises';
import path from 'path';

/** The preview of ledgerchat.org/guess on X and in messages. The same one for every link: what comes after the # never reaches a server. Source: assets/og/source/guess.html. */
export const alt = 'Guess me, by Ledger Chat. Can you guess my five of today? Five bands, four of them lit in lime.';
export const size = { width: 2400, height: 1260 };
export const contentType = 'image/jpeg';

export default async function OpengraphImage() {
  const image = await readFile(path.join(process.cwd(), 'assets', 'og', 'guess-og.jpg'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
