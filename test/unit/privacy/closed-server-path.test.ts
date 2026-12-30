/**
 * Until 29 October 2026 a message that XMTP could not carry went through our server, and we could read it. That path is closed, and three
 * screens went on saying that it was open: the app accused itself of reading what it does not read (found by the swarm, 30 Dec 2026,
 * docs/plan/PROMPT_ENJAMBRE.md). What the screens say is tried against what the server does.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readDictionary } from '@/lib/i18n/fragments';
import { SERVER_CANNOT_READ } from '@/lib/privacy/server-sees';

const OPEN = /(can|may) go through our server|delivered by our server fallback/i;
const PAST = SERVER_CANNOT_READ.find((r) => r.label === 'Message text')!.note!;
const screens = execFileSync('git', ['ls-files', 'components', 'lib', 'app'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(tsx?|json)$/.test(f) && existsSync(f) && !f.startsWith('lib/docs/pages/legal') && !f.startsWith('lib/i18n/docs/'));

describe('the way of a message through our server', () => {
  it('is closed: nothing in the app writes those rows', () => {
    const writes = screens.filter((f) => /\b(directMessage|pendingChatMessage)\.create/.test(readFileSync(f, 'utf8')));
    expect(writes).toEqual([]);
  });
  it('is not told as open on any screen, in the code or in a dictionary', () => {
    expect(screens.filter((f) => OPEN.test(readFileSync(f, 'utf8')))).toEqual([]);
    expect(Object.keys(readDictionary('es')).filter((k) => OPEN.test(k))).toEqual([]);
  });
  it('is told as past, with the same words, where a person asks who can read them', () => {
    for (const f of ['components/chat/LedgerSettingsFull.tsx', 'components/chat/EncryptionInfoSheet.tsx']) expect(readFileSync(f, 'utf8'), f).toContain(PAST);
  });
});
