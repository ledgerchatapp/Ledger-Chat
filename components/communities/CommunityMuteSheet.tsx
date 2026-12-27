'use client';
/**
 * Mute a community (design 146, wave 104, 27 Dec 2026): for how long, whether mentions of you still
 * count, then one button. Ficha docs/plan/fichas/146-silenciar-una-comunidad.md, form (a): a muted
 * community shows no number in the list of communities, except mentions of you while the switch is
 * on. What is stored, and where, is in lib/communities/community-mute.ts.
 *
 * Not from the board: «Notify me of announcements» (there is no announcements channel, decision 3 of
 * the ficha) and push notifications (communities say what is new only inside the app, form (a)).
 */
import React, { useEffect, useState } from 'react';
import { LdButton, LdNote, LdRadioGroup, LdSheet, LdToggleRow } from '@/components/ledger-ds';
import { MUTE_CHOICES, type MuteChoice } from '@/lib/chat/mute';
import { useT } from '@/lib/i18n/client';

export function CommunityMuteSheet({ open, communityName, onMute, onClose }: {
  open: boolean;
  communityName: string;
  onMute: (choice: MuteChoice, notifyMentions: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [choice, setChoice] = useState<MuteChoice>('always');
  const [mentions, setMentions] = useState(true);
  useEffect(() => { if (open) { setChoice('always'); setMentions(true); } }, [open]);
  return (
    <LdSheet open={open} title={t("Mute")} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="community-mute-sheet">
        <p className="ld-meta" style={{ margin: '-8px 0 0' }}>{communityName}</p>
        <LdRadioGroup
          label={t("Mute for")}
          value={choice}
          onChange={setChoice}
          options={MUTE_CHOICES.map((c) => ({ value: c.value, label: t(c.label) }))}
        />
        <div className="ld-card">
          <LdToggleRow title={t("Notify me if I'm mentioned")} checked={mentions} onChange={setMentions} />
        </div>
        <LdNote icon="clock">{t("While it is muted, this community shows no number in your list. Its posts still arrive and you can read them inside it.")}</LdNote>
        <p className="ld-small" style={{ margin: 0 }}>{t("Saved on this device and synced, encrypted, to your other devices. Nothing about it goes to our server.")}</p>
        <LdButton variant="primary" onClick={() => onMute(choice, mentions)} data-testid="community-mute-confirm">{t("Mute")}</LdButton>
      </div>
    </LdSheet>
  );
}
