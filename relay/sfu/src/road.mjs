/**
 * When the server believes that nothing fits in the road of somebody, and it may be wrong (1 January 2027).
 *
 * How much fits is known by what the browser says that has come. While there is only voice there is nothing to measure with, and in Firefox the number then fell to
 * 30 kbps: when there were pictures again none fitted, so none was sent, so it was never known that they did. That person saw nobody until they left the call.
 *
 * So whoever wants a picture and has got none for two seconds, with the voices arriving well, is sent the smallest all the same. If it fits, the browser says so and
 * the number goes up by itself. If it does not, the voices are the first to say it: it stops at once, and it is tried again later and later. The voice comes first.
 */
/** The voices and the smallest size of two pictures, in bits a second. */
export const LEAST = 500_000;
const PATIENCE = 2_000, TRY = 8_000, SOON = 1_500, WAIT = 10_000, MOST = 120_000, LONGEST = 5 * 60_000;
/** Of the score of mediasoup, of 0 to 10, that comes from what the browser says that it has lost. */
const WELL = 8;

/** `now` in ms, `starved`: wants a picture that comes, and is given none; `voice`: the worst score of those that it hears. `least`: what to tell the transport, or null: nothing. */
export function road(was, { starved, voice }, now) {
  const s = was ?? { since: null, began: null, long: TRY, next: 0, wait: WAIT };
  if (s.began !== null) {
    if (voice < WELL && now - s.began >= SOON) return { s: { ...s, began: null, since: null, next: now + s.wait, wait: Math.min(MOST, s.wait * 2) }, least: 0 };
    // It fitted. If the number falls again when it is let go, the next one is longer.
    if (now - s.began >= s.long) return { s: { ...s, began: null, since: null, next: 0, wait: WAIT, long: Math.min(LONGEST, s.long * 3) }, least: 0 };
    return { s, least: null };
  }
  if (!starved) return { s: s.since === null ? s : { ...s, since: null }, least: null };
  const since = s.since ?? now;
  if (now - since < PATIENCE || now < s.next || voice < WELL) return { s: { ...s, since }, least: null };
  return { s: { ...s, since, began: now }, least: LEAST };
}
