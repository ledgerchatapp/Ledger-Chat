/**
 * Wave 98 (27 Dec 2026): three «Solo diseño» boards with their decision of 16-12-2026
 * (docs/plan/DECISIONES_2026-12-16.md), and 219's form A (docs/plan/DECISIONES_2026-12-27.md).
 *
 * - 207 Privacy: who can write to you (the shield), what others see, what our server sees, with no IP
 *   retention period because none is published; and «Cookie policy» (219, form A: no notice).
 * - 181 Slow relay: a weak call that goes through the relay says so as an icon and a word, no figures.
 * - 138 Legacy community: read-only as an icon and a word, nothing deleted, no deletion date.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const row = (n: string, f = 'docs/design/INTEGRATION_MAP.md') => read(f).split('\n').find((l) => l.startsWith(`| ${n} |`)) ?? '';

const KEYS = [
  'What others see',
  'The text of your messages, your files and what is said in calls. The exception is a message that goes through our server when XMTP is unavailable: the chat marks it.',
  'Your username, when you are online and your IP address, to limit abuse.',
  'Retention periods are not published yet.',
  'See the full list',
  'Cookie policy',
  'Read-only',
  'The call goes through the relay and the connection is slow: the sound may cut out.',
  'Slow relay',
];

describe('207 privacy and 219 cookie policy', () => {
  const src = code('components/chat/LedgerSettingsFull.tsx');
  const tab = src.slice(src.indexOf("activeTab === 'privacy' &&"), src.indexOf("activeTab === 'notifications' &&"));

  it('the order of the board: the shield, what others see, what our server sees', () => {
    const shield = tab.indexOf('<HumanVerificationCenter');
    const others = tab.indexOf('tr("What others see")');
    const server = tab.indexOf('tr("What our server sees")');
    expect(shield).toBeGreaterThan(-1);
    expect(others).toBeGreaterThan(shield);
    expect(server).toBeGreaterThan(others);
    // Read receipts and typing moved to «What others see»: once each, inside that group.
    const othersGroup = tab.slice(others, server);
    for (const k of ['Last seen and online', 'Read receipts', 'Typing indicators']) {
      expect(othersGroup, k).toContain(`tr("${k}")`);
      expect(tab.split(`label={tr("${k}")}`).length - 1, k).toBe(1);
    }
  });

  it('what the server sees is said with an icon and a word, and the period is not invented', () => {
    const server = tab.slice(tab.indexOf('tr("What our server sees")'));
    expect(server).toContain('ld-status ld-status--ok');
    expect(server).toContain('tr("It cannot read")');
    expect(server).toContain('ld-status ld-status--muted');
    expect(server).toContain('tr("It can see")');
    expect(server).toContain('tr("Retention periods are not published yet.")');
    expect(server).toContain("setModal('server_sees')");
    expect(tab).not.toMatch(/\[PLAZO\]|days|d[ií]as/);
  });

  it('each server sentence has its row in lib/privacy/server-sees.ts', async () => {
    const { SERVER_CANNOT_READ, SERVER_CAN_READ } = await import('@/lib/privacy/server-sees');
    const cannot = SERVER_CANNOT_READ.map((r) => r.label);
    expect(cannot).toEqual(expect.arrayContaining(['Message text', 'Files, photos and voice notes', 'Calls']));
    // The path through our server, closed on 29 October 2026, is the exception, and the summary says so.
    expect(SERVER_CANNOT_READ[0].note).toMatch(/through our server/);
    const can = SERVER_CAN_READ.map((r) => r.label);
    expect(can).toEqual(expect.arrayContaining(['Your username', 'When you are online', 'Your IP address']));
  });

  it('219, form A: no cookie notice is drawn, and the policy is a row away', () => {
    expect(tab).toContain('tr("Cookie policy")');
    expect(tab).toContain("window.open('/docs/cookies', '_blank', 'noopener')");
    const layout = read('app/layout.tsx') + read('components/layout/AppShell.tsx');
    expect(layout).not.toMatch(/CookieBanner|CookieNotice|useCookieConsent/);
  });

  it('not from the board: no «only your contacts» or «only verified people» filter', () => {
    expect(tab).not.toMatch(/Only your contacts|Only verified people/);
  });
});

describe('181 slow relay', () => {
  it('a weak call through the relay says «Slow relay», with its icon, and no figures', async () => {
    const { AudioCallStage } = await import('@/components/chat/call/CallScreens');
    const html = renderToStaticMarkup(React.createElement(AudioCallStage, { peerName: 'Sara Ruiz', connected: true, startedAt: Date.now() - 83_000, poorConnection: true, relayed: true }));
    expect(html).toContain('Slow relay');
    expect(html).toContain('The call goes through the relay and the connection is slow: the sound may cut out.');
    expect(html).toContain('data-testid="call-weak-note"');
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).not.toMatch(/\d+\s?ms\b/);
  });

  it('a direct weak call, or a good one through the relay, keeps what 176 says', async () => {
    const { AudioCallStage } = await import('@/components/chat/call/CallScreens');
    const direct = renderToStaticMarkup(React.createElement(AudioCallStage, { peerName: 'Sara Ruiz', connected: true, poorConnection: true }));
    expect(direct).toContain('Low quality');
    expect(direct).toContain('Weak connection: the sound may cut out.');
    expect(direct).not.toContain('Slow relay');
    const good = renderToStaticMarkup(React.createElement(AudioCallStage, { peerName: 'Sara Ruiz', connected: true, relayed: true }));
    expect(good).toContain('Connected');
    expect(good).not.toContain('Slow relay');
    expect(good).not.toContain('call-weak-note');
  });

  it('the chat passes the real route, and the harness shows it', () => {
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain("relayed={callRoute.kind === 'relay'}");
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toMatch(/case 'call-relay-slow':[\s\S]{0,300}poorConnection relayed/);
    expect(read('scripts/ui/screenshots.mjs')).toContain("'call-relay-slow'");
  });
});

describe('138 legacy community', () => {
  const src = code('components/communities/CommunityReader.tsx');
  const notice = src.slice(src.indexOf('data-testid="legacy-read-only"'), src.indexOf('<form', src.indexOf('data-testid="legacy-read-only"')));

  it('read-only as an icon and a word, and ld buttons instead of legacy colours', () => {
    expect(notice).toContain('ld-status ld-status--muted');
    expect(notice).toContain('<Lock size={16} aria-hidden="true" />{tr("Read-only")}');
    expect(notice).toContain('ld-btn ld-btn--primary');
    expect(notice).not.toMatch(/#141900|#292e17|hover:/);
  });

  it('nothing is deleted: no deletion date, no export the code does not have', () => {
    expect(notice).not.toMatch(/delet|borr|export/i);
    expect(read('lib/communities/legacy.ts')).toContain('Nothing is deleted or moved.');
  });

  it('the harness has a legacy community you own', () => {
    expect(read('components/chat/e2e/communityFixtures.ts')).toMatch(/'rules', 'legacy'(, '[a-z-]+')*\] as const;/);
    expect(read('components/chat/e2e/CommunitiesHarness.tsx')).toContain("view === 'legacy'");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-community-legacy', '/chat?e2e=communities&view=legacy']");
  });
});

describe('wave 98: texts and the map', () => {
  it('every new text is in the four languages', () => {
    for (const [l, d] of dicts) for (const k of KEYS) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('the three rows are Integrado, and say what was left out', () => {
    for (const n of ['138', '181', '207']) expect(row(n), n).toMatch(/Ola 98[\s\S]*\| Integrado \|$/);
    expect(row('181')).toContain('sin cifras');
    expect(row('207')).toContain('[PLAZO]');
  });
});
