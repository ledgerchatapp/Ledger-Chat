/**
 * 18 November 2026: a direct entry (no full-screen guidelines gate), one calm loading mark on
 * every opening screen, and one Profile page with everything from "Profile and devices".
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { untranslated } from '../../helpers/untranslated';

const read = (p: string) => untranslated(fs.readFileSync(p, 'utf8'));

describe('direct entry', () => {
  it('no guidelines gate between sign-in and the chat; they are accepted on the sign-in screen', () => {
    expect(fs.existsSync('components/chat/ChatCommunityGate.tsx')).toBe(false);
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).not.toContain('ChatCommunityGate');
    expect(chat).not.toContain('hasAcceptedEula');
    // The line about them, on every screen of the sign-in (AgreeLine, components/connect/SignInStart.tsx).
    expect(read('components/connect/SignInStart.tsx')).toContain('href="/docs/community-guidelines"');
    expect(read('components/connect/ConnectView.tsx').split('<AgreeLine ').length - 1).toBe(2);
    expect(read('components/connect/SignInStart.tsx')).toContain('<AgreeLine ');
    const page = read('lib/docs/pages/community-guidelines.ts');
    // The compliance text, word for word.
    expect(page).toContain('Zero Tolerance for Objectionable Content');
    expect(page).toContain('your access to Ledger Chat may be permanently revoked');
    expect(page).toContain('Blocked users will not be able to contact you.');
    expect(read('lib/docs/registry.ts')).toContain('communityGuidelines');
  });
});

// 26 Dec 2026: the still list of chats, and no longer the logo, for somebody who is signed in (test/unit/chat/chat-opening.dom.test.ts).
describe('one opening screen', () => {
  it('the PIN check, the chat bundle and the account load all draw the same one', () => {
    const gate = read('components/auth/TuringShieldGate.tsx');
    // The loading branch (before the PIN screen itself, which keeps its own background).
    const loading = gate.slice(gate.indexOf('if (!mounted || (!cleared'), gate.indexOf('FIRST-TIME SETUP OVERLAY'));
    expect(loading).toContain('<ChatOpening />');
    expect(loading).toContain('z-[99999] flex bg-white">');
    expect(loading).not.toContain('linear-gradient');
    // V04 (18 Dec 2026): the chat bundle and the account load draw it through BootWait, which
    // adds a notice and Reload after 12 s.
    expect(read('components/chat/surface/ChatSurface.tsx')).toContain('<BootWait label="Opening Ledger Chat" />');
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('<BootWait label="Loading your account" />');
    expect(read('components/layout/BootWait.tsx')).toContain('<ChatOpening label={label} />');
    expect(read('components/chat/surface/ChatKeepAlive.tsx')).toContain('loading: () => <ChatOpening />,');
    // 1 Jan 2027: the mark of the wait is the drawing itself, in the HTML: no picture to load, and Noche in dark mode.
    expect(read('components/terminal/PadlockLoader.tsx')).toContain('<LedgerChatIcon size={28} />');
    expect(read('app/layout.tsx')).not.toContain('boot-mark');
  });
});

describe('one profile page', () => {
  it('Profile shows the editable card and every group of Profile and devices', () => {
    const s = read('components/chat/LedgerSettingsFull.tsx');
    expect(s).toContain("(activeTab === 'profile' || activeTab === 'account')");
    expect(s).toContain('header={<div className="lg-group rounded-[20px] overflow-hidden divide-y divide-black/[0.05]">{profileCardBody}</div>}');
    expect(s).toContain('{accountGroups}');
    const groups = s.slice(s.indexOf('const accountGroups'), s.indexOf('return (', s.indexOf('const accountGroups')));
    for (const t of ['title="Devices"', 'title="Profile visibility"', 'title="Data and backup"', 'title="Session"', 'label="Linked devices"', 'label="Sign out"']) {
      expect(groups).toContain(t);
    }
    const card = s.slice(s.indexOf('const profileCardBody'), s.indexOf('const accountGroups'));
    for (const t of ['avatarFileRef', 'Add a bio', 'copyAddress', 'balance']) expect(card).toContain(t);
    expect(s).not.toContain("activeTab === 'account' && (");
    expect(read('components/chat/profile/ProfileShare.tsx')).toContain('{children}');
  });
});
