// Your public profile (name, bio, photo). Saved in three places so it shows
// up everywhere it should: the settings engine (synced to your other
// devices), localStorage (read by older screens) and the server profile
// that other people's apps fetch.

export interface PublicProfilePatch {
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
}

/** The server accepts avatars up to 500 KB of data URL; aim far below it. */
export const AVATAR_MAX_EDGE = 320;

export async function downscaleAvatar(file: File, maxEdge = AVATAR_MAX_EDGE): Promise<string> {
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Could not read the photo.'));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('That file is not an image we can open.'));
    i.src = src;
  });
  // Centre-crop to a square so the round avatar never shows a squashed face.
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  const edge = Math.min(maxEdge, side);
  const canvas = document.createElement('canvas');
  canvas.width = edge;
  canvas.height = edge;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, edge, edge);
  // Keep data URL safely below the 40 KB settings/XMTP sync cap.
  for (const q of [0.84, 0.72, 0.58, 0.44]) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= 36_000) return out;
  }
  return canvas.toDataURL('image/jpeg', 0.35);
}

export interface PushResult { ok: boolean; avatarUrl?: string; error?: string }

// ─── What the server does not have yet ────────────────────────────────────────
// The app said "it will be shared once you are back online" and nothing sent it again (29 Dec 2026):
// whoever changed their name with no signal kept the old one for everybody else. Only which fields
// wait is written down, never their value: when they go, they go as they are at that moment.

type Field = keyof PublicProfilePatch;
const FIELDS: readonly Field[] = ['displayName', 'bio', 'avatarUrl'];
const unsentKey = (wallet: string) => `ledger_profile_unsent_${wallet.toLowerCase()}`;

export function unsentFields(wallet: string): Field[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(unsentKey(wallet)) || '[]');
    return Array.isArray(v) ? FIELDS.filter((f) => v.includes(f)) : [];
  } catch { return []; }
}

function writeUnsent(wallet: string, fields: Field[]): void {
  try {
    if (fields.length) localStorage.setItem(unsentKey(wallet), JSON.stringify(fields));
    else localStorage.removeItem(unsentKey(wallet));
  } catch { /* storage full or closed: this session only tries once */ }
}

const fieldsOf = (patch: PublicProfilePatch): Field[] => FIELDS.filter((f) => patch[f] !== undefined);

async function put(walletAddress: string, patch: PublicProfilePatch): Promise<PushResult & { again: boolean }> {
  try {
    const res = await fetch('/api/user/profile', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress, ...patch }),
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      const avatarUrl = typeof body?.data?.avatarUrl === 'string' ? body.data.avatarUrl : undefined;
      return { ok: true, avatarUrl, again: false };
    }
    const body = await res.json().catch(() => ({}));
    // Refused for what it says (400, 403, 409): the same thing again gets the same answer.
    return { ok: false, error: typeof body?.error === 'string' ? body.error : `HTTP ${res.status}`, again: res.status >= 500 || res.status === 429 || res.status === 401 || res.status === 408 };
  } catch {
    return { ok: false, error: 'offline', again: true };
  }
}

/** One save at a time for an account, in the order they were made: two names in a row end in the second. */
const lines = new Map<string, Promise<unknown>>();
function inOrder<T>(wallet: string, work: () => Promise<T>): Promise<T> {
  const key = wallet.toLowerCase();
  const run = (lines.get(key) ?? Promise.resolve()).then(work, work);
  const end = run.catch(() => undefined).then(() => { if (lines.get(key) === end) lines.delete(key); });
  lines.set(key, end);
  return run;
}

export function pushPublicProfile(walletAddress: string, patch: PublicProfilePatch): Promise<PushResult> {
  return inOrder(walletAddress, async () => {
    const { again, ...result } = await put(walletAddress, patch);
    const mine = fieldsOf(patch);
    const others = unsentFields(walletAddress).filter((f) => !mine.includes(f));
    writeUnsent(walletAddress, again ? [...others, ...mine] : others);
    return result;
  });
}

/** Sends what waits, with the values of now. null when nothing waits. */
export function sendUnsentProfile(walletAddress: string, now: () => PublicProfilePatch): Promise<PushResult | null> {
  return inOrder(walletAddress, async () => {
    const waiting = unsentFields(walletAddress);
    if (!waiting.length) return null;
    const values = now();
    const patch: PublicProfilePatch = {};
    for (const f of waiting) if (values[f] !== undefined) patch[f] = values[f];
    if (!fieldsOf(patch).length) { writeUnsent(walletAddress, []); return null; }
    const { again, ...result } = await put(walletAddress, patch);
    if (!again) writeUnsent(walletAddress, []);
    return result;
  });
}
