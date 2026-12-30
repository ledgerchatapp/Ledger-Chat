/** Landing: no numbered counters; the technical facts Aztec Labs would check are stated, with limits. */
import fs from 'node:fs';
import * as C from '@/lib/landing/content';

describe('technical honesty', () => {
  const text = JSON.stringify([C.STACK, C.FAQ]);
  it('names SIWE, MLS, the PXE, notes and nullifiers, Fee Juice and peer binding', () => {
    for (const t of ['Sign-In with Ethereum', 'MLS (RFC 9420)', 'PXE', 'nullifier', 'Fee Juice', 'controls that Aztec address']) expect(text).toContain(t);
  });
  it('states the current limits in one place', () => {
    const lim = C.FAQ.find((f) => f.q === 'What are the current limits?');
    expect(lim?.a).toMatch(/account that pays a fee is public/);
    expect(lim?.a).toMatch(/no external audit/);
    expect(lim?.a).toMatch(/not end-to-end encrypted/);
  });
  it('docs: Status is server-stored and not end-to-end encrypted', () => {
    expect(fs.readFileSync('lib/docs/pages/guide.ts', 'utf8')).toMatch(/Status is stored on our server and is not end-to-end encrypted/);
  });
});

/**
 * 28 December 2026: the pages still told of a way through our server for messages that no route accepts any more, of voice rooms that
 * were never built and of files of 20 MB, and said that group calls do not exist, two days after they did. What a page says of
 * the app is checked here against the code that makes it true or false.
 */
describe('the documentation tells what the code does today', () => {
  // The changelog, the dated notes and the legal pages (OD-8, changed with counsel) keep what they said.
  const pages = fs.readdirSync('lib/docs/pages').filter((f) => !['changelog.ts', 'company.ts', 'legal.ts'].includes(f));
  const all = pages.map((f) => fs.readFileSync(`lib/docs/pages/${f}`, 'utf8')).join('\n') + fs.readFileSync('components/docs/v2/Figures.tsx', 'utf8');
  it('our server takes no message, and no page says that one can go through it', () => {
    for (const r of ['app/api/chat/direct/route.ts', 'app/api/chat/queue/route.ts']) {
      const post = fs.readFileSync(r, 'utf8').split(/export (?:async )?(?:function|const) POST/)[1];
      expect(post, r).toMatch(/410/);
      expect(post, r).not.toMatch(/\.create\(|\.createMany\(|\.zadd\(/);
    }
    expect(all).not.toMatch(/fallback (?:path|relay|message|delivery)/i);
    expect(all).toMatch(/That path is closed/);
  });
  it('no voice rooms, no limit of 20 MB for a file, and calls in private groups', async () => {
    expect(all).not.toMatch(/voice rooms?/i);
    expect(all).not.toMatch(/files (?:can be )?up to 20 MB/i);
    expect(all).not.toMatch(/group calls are not (?:available|built|offered)/i);
    const { MAX_LARGE_FILE_BYTES } = await import('@/lib/chat/large-file');
    expect(MAX_LARGE_FILE_BYTES).toBe(32 * 1024 ** 3); // «up to 32 GB»
    expect(all).toMatch(/up to 32 GB/);
    expect(fs.existsSync('components/chat/call/GroupCallHost.tsx')).toBe(true);
  });
  it('the timer of a chat counts from when a message is read, and that is what is said', () => {
    // The operator's decision of 30 Dec 2026 (lib/chat/burn.ts; what it does is in test/unit/chat/burn.test.ts). Until that day it counted from when it was sent.
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).not.toMatch(/burnAtNs = [^;]*\* 1000/); // one rule, in one place
    expect(chat).toContain('Each message disappears 15 seconds after it is read.');
    for (const f of ['components/terminal/LedgerChatV2.tsx', 'components/chat/BurnTimerSheet.tsx', 'components/landing/site/Phones.tsx', 'lib/landing/chapters.ts', 'lib/landing/capabilities.ts', 'lib/docs/pages/guide.ts'])
      expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/(?:disappear|vanish|auto-delete|goes)[^'"]{0,30} after (?:they are|it is|being) sent/);
  });
});
