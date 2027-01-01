'use client';
/**
 * Test-only: a group chat from fixtures, for designs 106 (group details) and 107 (group
 * conversation on desktop). Mounts the same pieces LedgerChatV2 draws for a group: the
 * conversation header in group mode, the thread with each sender's name, the details column
 * (ChatDetailsPanel, from 1400 px) and the info sheet (ContactInfoPanel, &view=info). No network,
 * wallet or XMTP client: the member list is a fixture in the shape lib/chat/group-roster.ts reads.
 *
 * Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=group             the conversation (and its details column at 1440 × 900)
 *   /chat?e2e=group&view=info   the group's info sheet over it
 *   /chat?e2e=group&view=permissions   design 109, the group's permissions (a fixture policy)
 *   /chat?e2e=group&view=add           design 108, «Add people» from the saved contacts
 *   /chat?e2e=group&view=call          designs 163 and 172, a call of four (fixture tiles, no media)
 *   /chat?e2e=group&view=call-screen   the same call with a screen shared by one of them (a drawn picture)
 *   /chat?e2e=group&view=call-sharing  and with your own screen shared
 *   /chat?e2e=group&view=call-line     «Call in progress · Join» in the group's chat
 * scripts/ui/screenshots.mjs captures both at 390×844, 412×915 and 1440×900, light and dark.
 */
import React, { useMemo, useState } from 'react';
import '@/app/ledger-chat-settings.css';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { canvasStyle, canvasTone, chatThemeStyle } from '@/components/chat/ThemePickerSheet';
import { DEFAULT_CHAT_THEME_ID, canvasKept, chatThemeSeen } from '@/lib/chat/themes';
import { useAppearance } from '@/lib/theme/useAppearance';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { ChatDetailsPanel } from '@/components/chat/ChatDetailsPanel';
import { ContactInfoModal, ContactInfoPanel } from '@/components/chat/ContactInfoPanel';
import { GroupPermissionsView } from '@/components/chat/group/GroupPermissionsView';
import { AddPeopleView } from '@/components/chat/group/AddPeopleView';
import { GroupCallBanner, GroupCallScreen, type GroupCallTile } from '@/components/chat/call/GroupCallScreen';
import { PERMISSION_POLICY as P, type GroupManage } from '@/lib/chat/group-manage';
import { groupMembersLine, rosterFromMembers, type GroupSummary } from '@/lib/chat/group-roster';
import { useT } from '@/lib/i18n/client';
import { useDrawnScreen } from './drawnScreen';
import { FIXTURE_CHATS, FIXTURE_CONTACTS, HARNESS_INBOX_ME, HARNESS_ME } from './chatFixtures';

/** A group id in the shape XMTP gives (32 hex), so every piece takes its group branch. */
export const FIXTURE_GROUP_ID = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
export const FIXTURE_GROUP_NAME = 'Cena de los jueves';

const PEOPLE = [FIXTURE_CHATS[0], FIXTURE_CHATS[2], FIXTURE_CHATS[5]];
const inboxOf = (i: number) => `inbox-harness-group-${i}`;
const nameOf = (a: string) => PEOPLE.find((p) => p.peerAddress === a)?.displayLabel ?? a;

/** The member list as group.members() returns it: you plus three people. */
export const FIXTURE_GROUP_MEMBERS = [
  { inboxId: HARNESS_INBOX_ME, accountIdentifiers: [{ identifier: HARNESS_ME, identifierKind: 'Ethereum' }] },
  ...PEOPLE.map((p, i) => ({ inboxId: inboxOf(i), accountIdentifiers: [{ identifier: p.peerAddress, identifierKind: 'Ethereum' }] })),
];

const ns = (minutesAgo: number) => String(BigInt(Date.now() - minutesAgo * 60_000) * BigInt(1_000_000));
const MESSAGES = [
  { id: 'g1', content: '¿Mismo sitio que la semana pasada?', senderInboxId: inboxOf(1), sentAtNs: ns(18) },
  { id: 'g2', content: 'Por mí sí.', senderInboxId: inboxOf(2), sentAtNs: ns(15) },
  { id: 'g3', content: 'Reservo para 4 a las 21:00.', senderInboxId: HARNESS_INBOX_ME, sentAtNs: ns(10), status: 'read', reactions: { '👍': [inboxOf(0), inboxOf(1), inboxOf(2)] } },
];

const noop = () => undefined;

/**
 * Designs 108 and 109 without XMTP or our server: a fixture policy in the shape group.permissions()
 * returns (every member adds people and changes the details), you as a plain member, and «Add
 * people» that answers yes for everyone and adds nobody for real.
 */
const FIXTURE_PERMISSIONS = {
  policyType: 0,
  policySet: {
    addMemberPolicy: P.Allow, removeMemberPolicy: P.Admin, addAdminPolicy: P.SuperAdmin, removeAdminPolicy: P.SuperAdmin,
    updateGroupNamePolicy: P.Allow, updateGroupDescriptionPolicy: P.Allow, updateGroupImageUrlSquarePolicy: P.Allow, updateMessageDisappearingPolicy: P.Admin,
  },
};
const readFixturePermissions = () => Promise.resolve({ permissions: FIXTURE_PERMISSIONS, admin: false, superAdmin: false });
export const FIXTURE_GROUP_MANAGE: GroupManage = {
  contacts: FIXTURE_CONTACTS,
  readPermissions: readFixturePermissions,
  checkInvite: () => Promise.resolve('allowed'),
  addMember: () => Promise.resolve(),
  readMembers: () => Promise.resolve(PEOPLE.map((p) => p.peerAddress)),
};

/** Designs 163 and 172 without media: three people and you, the first one speaking, one muted. */
const callTiles = (you: string): GroupCallTile[] => [
  ...PEOPLE.map((p, i) => ({ key: `${inboxOf(i)}:00000000000${i}`, name: p.displayLabel, address: p.peerAddress, me: false, stream: null, mic: i === 1 ? false : true, cam: false, link: 'connected' as const })),
  { key: `${HARNESS_INBOX_ME}:00000000000f`, name: you, address: HARNESS_ME, me: true, stream: null, mic: true, cam: false, link: 'connected' as const },
];

export default function GroupHarness() {
  const appearance = useAppearance(), THEME = chatThemeSeen(DEFAULT_CHAT_THEME_ID, appearance);
  const tr = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const view = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null;
  const info = view === 'info';
  const drawn = useDrawnScreen(view === 'call-screen');
  const group = useMemo<GroupSummary>(() => {
    const roster = rosterFromMembers(FIXTURE_GROUP_MEMBERS, HARNESS_INBOX_ME);
    return { roster, membersLine: groupMembersLine(roster, nameOf, tr), manage: FIXTURE_GROUP_MANAGE };
  }, [tr]);
  const senderOf = (inbox: string) => {
    const i = PEOPLE.findIndex((_, k) => inboxOf(k) === inbox);
    return i >= 0 ? PEOPLE[i] : null;
  };
  return (
    <div data-chat-page="true" className="relative flex flex-col w-full h-full flex-1 min-h-0 overflow-hidden bg-white" style={{ height: '100%', minHeight: '100%', flex: '1 1 0%' }}>
      <div className="flex flex-row flex-1 min-h-0 w-full h-full overflow-hidden" data-harness-ready="true" data-harness="group">
        <div className="relative flex flex-col flex-1 min-h-0 min-w-0">
          <ConversationHeader
            displayName={FIXTURE_GROUP_NAME}
            avatar={<UserAvatar address={FIXTURE_GROUP_ID} size={42} />}
            verified={false}
            online={false}
            typing={false}
            idle={group.membersLine}
            disappearing={false}
            secret={false}
            verifiedE2E={false}
            pay={null}
            menuOpen={menuOpen}
            menu={null}
            onBack={noop}
            onOpenContactInfo={noop}
            onVerify={noop}
            onVoiceCall={noop}
            onVideoCall={noop}
            onToggleMenu={() => setMenuOpen((v) => !v)}
            group
          />
          {view === 'call-line' && <GroupCallBanner count={3} inIt={false} onJoin={noop} />}
          <div data-chat-theme={THEME.id} data-tone={canvasKept(THEME, appearance)} className="ledger-chat-container flex-1 overflow-hidden flex flex-col min-h-0 relative lg-recessed" data-wallpaper-tone={canvasTone(THEME, null)} style={{ ...chatThemeStyle(THEME), ...canvasStyle(THEME, null) }}>
            <div className="flex-1 overflow-y-auto px-3 md:px-8 py-4 flex flex-col justify-end gap-1.5" role="log" aria-label={tr("Messages")}>
              {MESSAGES.map((m) => {
                const isMe = m.senderInboxId === HARNESS_INBOX_ME;
                const who = isMe ? null : senderOf(m.senderInboxId);
                return (
                  <MessageBubble
                    key={m.id}
                    msg={m}
                    isMe={isMe}
                    showDate={false}
                    dateStr=""
                    isSecretChat={false}
                    fontFamily="inherit"
                    fontSizePx={15}
                    clientInboxId={HARNESS_INBOX_ME}
                    onReply={noop}
                    onReact={noop}
                    onContextMenu={noop}
                    onOpenLightbox={noop}
                    formatMessagePreview={(c: string) => c}
                    senderLabel={who?.displayLabel}
                    senderAddress={isMe ? HARNESS_ME : who?.peerAddress}
                  />
                );
              })}
            </div>
          </div>
        </div>
        <ChatDetailsPanel
          peerAddress={FIXTURE_GROUP_ID}
          peerName={FIXTURE_GROUP_NAME}
          client={null}
          messages={[]}
          myAddress={HARNESS_ME}
          isMuted={false}
          onCall={noop}
          onPay={noop}
          onToggleMute={noop}
          onBlock={noop}
          onClearChat={noop}
          group={group}
        />
      </div>
      {info && (
        <ContactInfoPanel
          peerAddress={FIXTURE_GROUP_ID}
          peerName={FIXTURE_GROUP_NAME}
          myAddress={HARNESS_ME}
          messages={[]}
          onClose={noop}
          onVoiceCall={noop}
          onVideoCall={noop}
          onSearch={noop}
          onBlock={noop}
          onClearChat={noop}
          group={group}
        />
      )}
      {view === 'permissions' && (
        <ContactInfoModal title={tr('Permissions')} onClose={noop}>
          <GroupPermissionsView groupName={FIXTURE_GROUP_NAME} read={readFixturePermissions} />
        </ContactInfoModal>
      )}
      {(view === 'call-screen' || view === 'call-sharing') && (() => {
        const tiles = callTiles(tr('You')).map((t, i) => (i === 0 && drawn ? { ...t, cam: true, screen: true, screenAt: 1, stream: drawn } : i === 2 ? { ...t, held: true } : t));
        return (
          <GroupCallScreen groupName={FIXTURE_GROUP_NAME} elapsed={1930} tiles={tiles} speakerKey={tiles[0].key} mic cam={false} micDenied={false} camDenied={false}
            sharing={view === 'call-sharing'} onScreen={noop} outputs={[{ id: 'default', label: 'Altavoces del ordenador' }, { id: 'bt', label: 'Auriculares Bluetooth' }]} output="bt" onOutput={noop}
            onMic={noop} onCam={noop} onLeave={noop} onMinimize={noop} onClose={noop} />
        );
      })()}
      {view === 'call' && (() => {
        const tiles = callTiles(tr('You'));
        return (
          <GroupCallScreen groupName={FIXTURE_GROUP_NAME} elapsed={1930} tiles={tiles} speakerKey={tiles[0].key} mic cam={false} micDenied={false} camDenied={false}
            onMic={noop} onCam={noop} onLeave={noop} onMinimize={noop} onClose={noop} />
        );
      })()}
      {view === 'add' && (
        <ContactInfoModal title={tr('Add people')} onClose={noop}>
          <AddPeopleView groupName={FIXTURE_GROUP_NAME} roster={group.roster} self={HARNESS_ME} manage={FIXTURE_GROUP_MANAGE} verifiedName={() => null} onClose={noop} />
        </ContactInfoModal>
      )}
    </div>
  );
}
