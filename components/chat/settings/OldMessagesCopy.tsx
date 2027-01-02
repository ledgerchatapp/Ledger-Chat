'use client';
/**
 * Settings › Storage: the copy of the messages that the old message network left in this browser (lib/wire/import/old-files.ts).
 * It is only there with our own engine, and only when all of it is already in the new database. Deleting it is the person's decision, and it is not
 * offered while the old network is open: with these files we ask it for what it still has for this device (lib/wire/import/collect.ts).
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { formatBytes } from '@/lib/storage/usage';
import { wireConfig } from '@/lib/wire/config';
import { CLOSES } from '@/lib/wire/import/closes';
import { oldCopy } from '@/lib/wire/import/old-files';

type Client = { ownEngine?: boolean; oldMark?: () => Promise<string> };
type Tr = (text: string, vars?: Record<string, string | number>) => string;

export function OldMessagesCopy({ tr }: { tr: Tr }) {
  const [copy, setCopy] = useState<Awaited<ReturnType<typeof oldCopy>>>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const look = async () => {
      const c = (await import('@/lib/xmtp/client')).peekActiveXmtpClient() as Client | null;
      const found = c?.ownEngine && c.oldMark ? await oldCopy(await c.oldMark()) : null;
      if (alive) setCopy(found);
    };
    if (wireConfig() && Date.now() >= CLOSES) void look().catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!copy) return null;
  const size = formatBytes(copy.bytes);
  const remove = async () => {
    setBusy(true);
    try {
      await copy.delete();
      setCopy(null);
      toast.success(tr('Old copy deleted'));
    } catch {
      toast.error(tr('The old copy could not be deleted. Close the other windows of Ledger Chat and try again.'));
    } finally { setBusy(false); setSure(false); }
  };
  return (
    <div className="ld-card ld-card--pad mb-6" data-testid="old-messages-copy">
      <p className="ld-body" style={{ fontWeight: 500 }}>{tr('Old copy of your messages')}</p>
      <p className="ld-small !mt-1">{tr('{value} {unit}, from before we changed our message network. It is not encrypted. All of it is already in Ledger Chat.', { value: size.value, unit: tr(size.unit) })}</p>
      {sure ? (
        <div className="flex gap-2 mt-3">
          <button type="button" className="ld-btn ld-btn--secondary" style={{ flex: 1 }} onClick={() => setSure(false)}>{tr('Cancel')}</button>
          <button type="button" className="ld-btn ld-btn--secondary ld-btn--danger" style={{ flex: 1 }} disabled={busy} onClick={() => void remove()}>{tr('Delete old copy')}</button>
        </div>
      ) : (
        <button type="button" className="ld-btn ld-btn--secondary mt-3" onClick={() => setSure(true)}>{tr('Delete old copy')}</button>
      )}
    </div>
  );
}
