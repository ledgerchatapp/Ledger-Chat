'use client';
/**
 * Test-only: creating a community, asking to join one and managing one, from fixtures (designs 119,
 * 130, 131 and 134; 120, 121, 128 and 143). Mounts the real pieces: CreateCommunitySheet on each of its two steps, Manage › Channels
 * (CommunityManage with a fixture fetch) and the "Request sent" sheet. No network, wallet or XMTP
 * client: nothing can be created from here (the sheet's Create waits for a client that never comes).
 *
 * Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=communities                        step 1 of 2: name, description, who can join (119)
 *   /chat?e2e=communities&view=create-channels   step 2 of 2: the first channel and the welcome (131)
 *   /chat?e2e=communities&view=channels          Manage › Channels with "New channel" (130)
 *   /chat?e2e=communities&view=request-sent      after an invite link that needs approval (134)
 *   /chat?e2e=communities&view=manage            Manage: the rows in groups, your role, a request waiting (120)
 *   /chat?e2e=communities&view=reader            a channel: its name as the title, the pinned bar, posts (124, 127, 145)
 *   /chat?e2e=communities&view=open              an open (public, not encrypted) community; view=open-privacy its privacy row
 *   /chat?e2e=communities&view=members           Manage › Members: sections, search and what each role can do (121, 143)
 *   /chat?e2e=communities&view=member            a member's profile, seen by the owner (128)
 *   /chat?e2e=communities&view=invites           Invitations: community links received in chats (142)
 *   /chat?e2e=communities&view=mute              Mute a community: for how long, mentions (146)
 *   /chat?e2e=communities&view=mute-list         rows of the list: a number, a muted one with a mention, a muted one (146)
 *   /chat?e2e=communities&view=reports           Manage › Reports of the open community, «Open» (123)
 *   /chat?e2e=communities&view=reports-resolved  the same, «Resolved» (141); view=reports-encrypted: an encrypted community
 *   /chat?e2e=communities&view=transfer          Manage › Transfer ownership: the admins who may take it over (139)
 * scripts/ui/screenshots.mjs captures each at 390×844, 412×915 and 1440×900, light and dark.
 */
import React, { useMemo } from 'react';
import { CreateCommunitySheet } from '@/components/communities/CreateCommunitySheet';
import { CommunityManage } from '@/components/communities/CommunityManage';
import { CommunityReader } from '@/components/communities/CommunityReader';
import { JoinRequestSentSheet } from '@/components/communities/JoinRequestSentSheet';
import { MemberSheet } from '@/components/communities/MemberSheet';
import { ReceivedInvitesSheet } from '@/components/communities/ReceivedInvitesSheet';
import { CommunityMuteSheet } from '@/components/communities/CommunityMuteSheet';
import { CommunityReports } from '@/components/communities/CommunityReports';
import { CommunityRow } from '@/components/chat/LedgerCommunitiesTab';
import { setPeerProfile } from '@/lib/chat/peerProfiles';
import { HARNESS_ME } from './chatFixtures';
import { FIXTURE_COMMUNITY, FIXTURE_COMMUNITY_NAME, FIXTURE_MEMBER_ADDRESS, FIXTURE_MEMBERS, FIXTURE_MUTE_ROWS, FIXTURE_RECEIVED_INVITES, archivedFixtureFetch, ARCHIVED_CHANNEL_ID, fixtureFetch, harnessCommunityView, legacyFixtureFetch, LEGACY_FIXTURE_ID, openFixtureFetch, OPEN_FIXTURE_ID, reportsFixtureFetch, rulesFixtureFetch } from './communityFixtures';

const noop = () => undefined;

export default function CommunitiesHarness() {
  const view = useMemo(() => harnessCommunityView(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null), []);
  return (
    // A fixed height, so Manage's own scroller works as it does inside the app's pane.
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden" style={{ background: 'var(--ld-canvas)' }} data-harness-ready="true" data-harness-view={view}>
      {(view === 'channels' || view === 'manage' || view === 'members' || view === 'transfer') && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={FIXTURE_COMMUNITY.id} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={fixtureFetch} initialView={view === 'manage' ? 'rows' : view} onOpenChannel={noop} />
        </div>
      )}
      {view === 'reader' && (
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={FIXTURE_COMMUNITY.id} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={fixtureFetch} />
        </div>
      )}
      {view === 'open' && (
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={openFixtureFetch} />
        </div>
      )}
      {view === 'legacy' && (
        // Design 138: a read-only community from before 24 November 2026, owned by you.
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={LEGACY_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={legacyFixtureFetch} />
        </div>
      )}
      {view === 'archived' && (
        // Design 144: an archived channel, read; no box to write, and why.
        <div className="h-[100dvh] flex flex-col">
          <CommunityReader communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onManage={noop} fetchImpl={archivedFixtureFetch} initialChannelId={ARCHIVED_CHANNEL_ID} />
        </div>
      )}
      {view === 'archived-manage' && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={archivedFixtureFetch} initialView="channels" onOpenChannel={noop} />
        </div>
      )}
      {view === 'open-privacy' && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={openFixtureFetch} initialView="privacy" onOpenChannel={noop} />
        </div>
      )}
      {view === 'rules' && (
        // Design 135: Manage › Rules of the open community, read by its owner (the editor shows too).
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={rulesFixtureFetch} initialView="rules" onOpenChannel={noop} />
        </div>
      )}
      {view === 'reports' && (
        // Designs 123 and 141: Manage › Reports of the open community, read by its owner.
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 flex flex-col">
          <CommunityManage communityId={OPEN_FIXTURE_ID} myAddress={HARNESS_ME} onBack={noop} onGone={noop} fetchImpl={reportsFixtureFetch(false)} initialView="reports" onOpenChannel={noop} />
        </div>
      )}
      {(view === 'reports-resolved' || view === 'reports-encrypted') && (
        <div className="mx-auto w-full max-w-[720px] flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4">
          <CommunityReports
            base={`/api/chat/communities/${view === 'reports-encrypted' ? FIXTURE_COMMUNITY.id : OPEN_FIXTURE_ID}`}
            f={reportsFixtureFetch(view === 'reports-encrypted')}
            headers={{}}
            mls={view === 'reports-encrypted'}
            onChanged={async () => undefined}
            initialTab={view === 'reports-resolved' ? 'resolved' : 'open'}
          />
        </div>
      )}
      {view === 'member' && (
        <MemberSheet
          people={{ communityId: FIXTURE_COMMUNITY.id, ownerAddress: HARNESS_ME, members: FIXTURE_MEMBERS }}
          address={FIXTURE_MEMBER_ADDRESS}
          me={HARNESS_ME}
          communityName={FIXTURE_COMMUNITY_NAME}
          onClose={noop}
          onMessage={noop}
          onPay={noop}
        />
      )}
      {(view === 'create' || view === 'create-channels') && (
        <CreateCommunitySheet
          getClient={() => null}
          onClose={noop}
          onOpen={noop}
          initialStep={view === 'create' ? 'basics' : 'channels'}
          initialName={FIXTURE_COMMUNITY_NAME}
        />
      )}
      {view === 'request-sent' && <JoinRequestSentSheet name={FIXTURE_COMMUNITY_NAME} onClose={noop} />}
      {view === 'invites' && <InvitesView />}
      {view === 'mute' && <CommunityMuteSheet open communityName={FIXTURE_COMMUNITY_NAME} onMute={noop} onClose={noop} />}
      {view === 'mute-list' && (
        <ul className="ld-card" style={{ margin: '12px 16px' }}>
          {FIXTURE_MUTE_ROWS.map((r) => <CommunityRow key={r.c.id} c={r.c} mute={r.mute} badge={r.badge} onOpen={noop} onMute={noop} onUnmute={noop} />)}
        </ul>
      )}
    </div>
  );
}

function InvitesView() {
  const invites = useMemo(() => FIXTURE_RECEIVED_INVITES.map(({ code, from, at, name }) => {
    setPeerProfile(from, { displayName: name });
    return { code, from, at };
  }), []);
  return <ReceivedInvitesSheet open myAddress={HARNESS_ME} invites={invites} onRemove={noop} onClose={noop} />;
}
