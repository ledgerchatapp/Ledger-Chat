import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { mergeChanged } from '@/lib/settings/merge';

/**
 * The one server pipeline for a wallet's synced settings (UserSettings row).
 * Every route goes through sanitizeSyncedSettings (lib/settings/schema.ts
 * keys and types). `replace` is for the settings engine, which always sends
 * the full object, and since 29 Dec 2026 also which settings changed on that device: the rest keep the
 * value they have here (saveChanged); `merge` is for partial writers, which must never wipe keys
 * they do not know about (the old /api/settings replaced the whole row and
 * erased the chat's settings on every save).
 */
export type SyncedSettings = Record<string, string | number | boolean>;

function asRecord(v: Prisma.JsonValue | null | undefined): SyncedSettings {
  return v && typeof v === 'object' && !Array.isArray(v) ? sanitizeSyncedSettings(v) : {};
}

export async function readSettings(wallet: string): Promise<SyncedSettings> {
  const row = await prisma.userSettings.findUnique({ where: { walletAddress: wallet.toLowerCase() } });
  return asRecord(row?.settings);
}

export async function writeSettings(wallet: string, input: unknown, mode: 'replace' | 'merge'): Promise<SyncedSettings> {
  const w = wallet.toLowerCase();
  const clean = sanitizeSyncedSettings(input);
  const next = mode === 'merge' ? { ...(await readSettings(w)), ...clean } : clean;
  const row = await prisma.userSettings.upsert({
    where: { walletAddress: w },
    update: { settings: next, lastSyncedAt: new Date() },
    create: { walletAddress: w, settings: next, lastSyncedAt: new Date() },
  });
  return asRecord(row.settings);
}

/** What the settings engine saves: its whole object, of which only `changed` is newer than what is stored. */
export async function saveChanged(wallet: string, input: unknown, changed: unknown): Promise<SyncedSettings> {
  if (!Array.isArray(changed)) return writeSettings(wallet, input, 'replace');
  const w = wallet.toLowerCase();
  const clean = sanitizeSyncedSettings(input);
  // Read and written one at a time per account: two devices at once each keep what they changed.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`settings:${w}`}, 0))`;
    const stored = asRecord((await tx.userSettings.findUnique({ where: { walletAddress: w } }))?.settings);
    const next = mergeChanged(stored, clean, changed);
    const row = await tx.userSettings.upsert({
      where: { walletAddress: w },
      update: { settings: next, lastSyncedAt: new Date() },
      create: { walletAddress: w, settings: next, lastSyncedAt: new Date() },
    });
    return asRecord(row.settings);
  }, { maxWait: 10_000, timeout: 15_000 });
}
