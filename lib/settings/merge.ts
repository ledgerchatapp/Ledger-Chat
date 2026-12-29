/**
 * lib/settings/merge.ts: what stays when a device saves its settings (29 Dec 2026).
 *
 * The engine sends the whole object, and says which settings the person changed on that device. The
 * rest can be older there than on the server: written over, a phone that changed its name had the old
 * one back as soon as a computer that had been asleep changed its wallpaper.
 *
 * Pure. lib/settings/store.ts runs it in one transaction.
 */

export function mergeChanged<T extends Record<string, unknown>>(stored: T, sent: T, changed: unknown): T {
  // An older app does not say what changed, and an account with nothing stored takes it all.
  if (!Array.isArray(changed) || !Object.keys(stored).length) return sent;
  const mine = new Set(changed.filter((k): k is string => typeof k === 'string'));
  const out: Record<string, unknown> = { ...sent, ...stored };
  for (const [k, v] of Object.entries(sent)) if (mine.has(k)) out[k] = v;
  if (sent.schema_version !== undefined) out.schema_version = sent.schema_version;
  // Never backwards: a device with a slow clock would make this copy look older than it is.
  const at = Math.max(Number(stored.last_synced_at) || 0, Number(sent.last_synced_at) || 0);
  if (at) out.last_synced_at = at;
  return out as T;
}
