/** The chat asks the browser to keep the messages (lib/storage/keep.ts), and never opens Firefox's question by itself. */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { askToKeep, isKept } from '@/lib/storage/keep';

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0';
const browser = (userAgent: string, already: boolean, answer: boolean | Error) => {
  const persist = vi.fn(async () => { if (answer instanceof Error) throw answer; return answer; });
  return { nav: { userAgent, storage: { persisted: async () => already, persist } }, persist };
};

describe('asking the browser to keep the chats', () => {
  it('asks when it has not agreed yet, and gives its answer', async () => {
    const yes = browser(SAFARI, false, true), no = browser(SAFARI, false, false);
    expect(await askToKeep(false, yes.nav)).toBe('kept');
    expect(await askToKeep(false, no.nav)).toBe('may-clear');
    expect(yes.persist).toHaveBeenCalledTimes(1);
  });
  it('does not ask again once it has agreed', async () => {
    const b = browser(SAFARI, true, true);
    expect(await askToKeep(false, b.nav)).toBe('kept');
    expect(b.persist).not.toHaveBeenCalled();
  });
  it('in Firefox, only when the person presses the button', async () => {
    const b = browser(FIREFOX, false, true);
    expect(await askToKeep(false, b.nav)).toBe('may-clear');
    expect(b.persist).not.toHaveBeenCalled();
    expect(await askToKeep(true, b.nav)).toBe('kept');
  });
  it('says nothing it does not know, and never throws', async () => {
    expect(await isKept({ userAgent: SAFARI })).toBe('unknown');
    expect(await askToKeep(true, { userAgent: SAFARI })).toBe('unknown');
    expect(await askToKeep(false, browser(SAFARI, false, new Error('blocked')).nav)).toBe('may-clear');
  });
  it('every chat that opens asks, on today’s network and on ours', () => {
    const client = fs.readFileSync('lib/xmtp/client.ts', 'utf8');
    const began = client.slice(client.indexOf('function began('), client.indexOf('function began(') + 1200);
    expect(began).toContain('askToKeep()');
    expect(client.match(/\bbegan\(address, /g)!.length).toBeGreaterThanOrEqual(2);
  });
});
