// @vitest-environment jsdom
/** Signing out on 30 December said «sign in again with the same wallet», and nobody said that it opens the chat until the 31st. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { SignOutWords } from '@/components/chat/settings/SignOutWords';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ME = `0x${'a'.repeat(40)}`, BEFORE = '2026-12-30T10:00:00Z', AFTER = '2027-01-01T10:00:00Z', AGAIN = 'sign in again with the same wallet', LAST = 'Entering without verifying ends on 31 December', OVER = 'Entering without verifying has ended.';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });

it.each([
  ['with a wallet, before the date: until when, and what to do', BEFORE, false, '', [true, true, false, true]],
  ['with a wallet, after it: no longer promised', AFTER, false, '', [false, false, true, true]],
  ['after it, when the server does not answer: not promised either', AFTER, null, '', [false, false, true, false]],
  ['verified: as always', AFTER, true, '', [true, false, false, false]],
  ['with a passkey: as always', BEFORE, false, ME, [true, false, false, false]],
])('%s', async (_, at, verified, passkey, says) => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(at));
  if (passkey) localStorage.setItem('hl.g8.passkey-session', passkey);
  vi.stubGlobal('fetch', async () => { if (verified === null) throw new Error('offline'); return new Response(JSON.stringify({ verified })); });
  const box = document.createElement('div'), root = createRoot(box);
  await act(async () => { root.render(React.createElement(SignOutWords, { address: ME })); });
  expect([...[AGAIN, LAST, OVER].map((x) => box.textContent!.includes(x)), !!box.querySelector('a')]).toEqual(says);
  await act(async () => root.unmount());
});
