/**
 * Leaving a group says what happens (29 Dec 2026). The button called a method that SDK 5 does not have, removed the chat from the
 * list and said that its messages would stop, while the person was still a member.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { canAskToLeave, leaveOrTell, leaveWords } from '@/lib/chat/leave-group';
import { readDictionary } from '@/lib/i18n/fragments';

const sdk5 = {};
const ours = { ownEngine: true };

describe('leaving a group', () => {
  it('SDK 5 has no way to leave. If this fails, a new version has one: use it in lib/chat/leave-group.ts', () => {
    const types = readFileSync('node_modules/@xmtp/browser-sdk/dist/index.d.ts', 'utf8');
    expect(types).toMatch(/removeMembersByIdentifiers/); // it is the right file
    expect(types).not.toMatch(/\b(requestRemoval|leaveGroup|leave)\s*[(:]/);
  });
  it('where nobody can be asked, it says that the person stays in the group, and does not call it leaving', async () => {
    const ask = vi.fn(async () => {});
    for (const client of [sdk5, null, undefined]) {
      expect(canAskToLeave(client)).toBe(false);
      expect(leaveWords(client).text).toContain('you stay in the group');
      expect(leaveWords(client).confirm).toBe('Delete chat');
      expect(await leaveOrTell(client, ask)).toBe(true);
    }
    expect(ask).not.toHaveBeenCalled();
  });
  it('with our engine the others are asked, and the chat stays in the list if that was not possible', async () => {
    const ask = vi.fn(async () => {});
    expect(await leaveOrTell(ours, ask)).toBe(true);
    expect(ask).toHaveBeenCalledOnce();
    expect(leaveWords(ours).confirm).toBe('Leave group');
    expect(await leaveOrTell(ours, async () => { throw new Error('the owner of a channel does not leave it'); })).toBe(false);
  });
  it('the chat uses it, and nothing calls a method that is not there', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain('leaveOrTell(xc, () => leaveGroup(xc!, c.peer))');
    for (const f of ['components/terminal/LedgerChatV2.tsx', 'components/chat/LedgerCommunitiesTab.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/\b(g|group)\?\.leave\b/);
    }
  });
  it('in every language', () => {
    for (const lang of ['es', 'de', 'ru', 'zh'] as const) {
      const words = readDictionary(lang);
      for (const c of [sdk5, ours]) expect(words[leaveWords(c).text], lang).toBeTruthy();
    }
  });
});
