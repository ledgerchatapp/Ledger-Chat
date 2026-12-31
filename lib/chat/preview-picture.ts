/**
 * lib/chat/preview-picture.ts: the picture of a link preview, asked of our server and never of the linked site.
 *
 * Until 31 Dec 2026 the browser of whoever received a link loaded its picture from the address that the page of the link said. Whoever sends
 * a link chooses that page, so with one message they learned the IP address of the other person, and when they were reading.
 *
 * This half is what the browser needs. lib/chat/preview-picture-key.ts, only on the server, signs the address, so that nobody uses the route
 * to fetch what they like through us.
 */
export const PREVIEW_PICTURE = '/api/link-preview/picture';

/** The address, if it is one of ours. A preview kept by the browser from before may still bring one of the linked site: that one is not drawn. */
export function ownPicture(src: unknown): string | undefined {
  return typeof src === 'string' && src.startsWith(`${PREVIEW_PICTURE}?`) ? src : undefined;
}
