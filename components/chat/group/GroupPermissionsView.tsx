'use client';
/**
 * Design 109 «Permissions» (27 Dec 2026; approved by the operator's delegation: show the policy,
 * never change it, docs/plan/DECISIONES_2026-12-27.md). Opened from the group's info (106).
 *
 *   group name                 under the sheet's title
 *   «All members can»          what XMTP's policy for this group lets every member do:
 *     Add people               addMemberPolicy
 *     Change the name, …       the three metadata policies as one row (Ledger Chat has no screen
 *                              to change them; other XMTP apps do)
 *   «Admins can always …»      only when it is true for both rows
 *   the closing note           XMTP enforces the rules in every app; this app only shows them
 *
 * Not from the board: «Send messages» and «Send files» (XMTP has no such permission, and a switch
 * that only hid our button would stop nobody) and the switches themselves (shown, not changed).
 * Everything is read on this device (lib/xmtp/groups.ts, readGroupPermissions); nothing is sent.
 */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { LdCard, LdIcon, LdNote, LdRow, LdStatus } from '@/components/ledger-ds';
import { permissionsView, WHO_WORD, type GroupPermissionsRead, type GroupPermissionsView as View, type GroupWho } from '@/lib/chat/group-manage';

function WhoWord({ who }: { who: GroupWho }) {
  const tr = useT();
  if (who === 'everyone') return <LdStatus kind="ok">{tr(WHO_WORD[who])}</LdStatus>;
  // A limit is not an error: the muted word with an «x», never a red one.
  if (who === 'custom') return <span className="ld-status ld-status--warn"><LdIcon name="alert" size={16} strokeWidth={2} />{tr(WHO_WORD[who])}</span>;
  return <span className="ld-status ld-status--muted"><LdIcon name="x" size={16} strokeWidth={2} />{tr(WHO_WORD[who])}</span>;
}

export function GroupPermissionsView({ groupName, read }: { groupName: string; read: () => Promise<GroupPermissionsRead | null> }) {
  const tr = useT();
  const [state, setState] = useState<{ phase: 'loading' } | { phase: 'error' } | { phase: 'ready'; view: View }>({ phase: 'loading' });
  useEffect(() => {
    let live = true;
    setState({ phase: 'loading' });
    read()
      .then((r) => {
        if (!live) return;
        const view = r ? permissionsView(r.permissions) : null;
        setState(view ? { phase: 'ready', view } : { phase: 'error' });
      })
      .catch(() => { if (live) setState({ phase: 'error' }); });
    return () => { live = false; };
  }, [read]);

  return (
    <div className="flex flex-col gap-4" data-testid="group-permissions" data-phase={state.phase}>
      <p className="ld-meta">{groupName}</p>
      {state.phase === 'loading' && <p className="ld-meta" role="status">{tr("Reading the group's rules on this device")}</p>}
      {state.phase === 'error' && (
        <LdNote icon="alert">{tr("Could not read the group's permissions. Nothing was changed.")}</LdNote>
      )}
      {state.phase === 'ready' && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className="ld-label">{tr('All members can')}</h3>
            <LdCard>
              <LdRow title={tr('Add people')} trailing={<WhoWord who={state.view.addPeople} />} />
              <LdRow
                title={tr('Change the name, the description and the image')}
                subtitle={tr('Ledger Chat cannot change them yet. Other XMTP apps can.')}
                trailing={<WhoWord who={state.view.editInfo} />}
              />
            </LdCard>
          </div>
          {state.view.adminsCanAll && <LdNote icon="check">{tr('Admins can always do all of this.')}</LdNote>}
        </>
      )}
      <LdNote icon="alert">{tr('XMTP enforces these rules in every app. Ledger Chat shows them and does not change them.')}</LdNote>
    </div>
  );
}

export default GroupPermissionsView;
