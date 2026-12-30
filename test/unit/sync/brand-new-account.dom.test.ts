// @vitest-environment jsdom
/**
 * An account that was just made is not told of a «New device on your account» (found by five players of the swarm, 30 Dec 2026). The list
 * of contacts is empty when it comes in, so nothing happened then; a minute later, with its first contact, it was taken for a new
 * installation of an old account, and the sheet came up over the box where the person was writing.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bootstrap = vi.fn(async () => {});
vi.mock('@/lib/sync/device-sync-service', () => ({ reportSyncCode: vi.fn(), createDeviceSyncService: () => ({ bootstrap, startHistory: () => () => {}, cover: async () => ({ missing: 0, waiting: 0 }) }) }));
vi.mock('@/lib/events/client', () => ({ userEvents: { on: () => () => {} } }));

import { useOwnDevicesCoverage } from '@/hooks/useOwnDevicesCoverage';
import { __resetDeviceSetupForTests, onDeviceSetup } from '@/lib/sync/device-setup';
import { isOnlyDevice } from '@/lib/xmtp/own-installations';

const account = (devices: number | null) => ({ inboxId: 'me', installationId: 'aa', preferences: { inboxState: async () => { if (devices === null) throw new Error('no network'); return { installations: Array.from({ length: devices }, (_, i) => ({ id: `a${i}` })) }; } } });

async function phases(client: unknown): Promise<string[]> {
  const seen: string[] = [], off = onDeviceSetup((s) => seen.push(s.phase));
  const Hook = () => { useOwnDevicesCoverage(client); return null; };
  const root = createRoot(document.createElement('div'));
  await act(async () => { root.render(React.createElement(Hook)); });
  for (let i = 0; i < 40 && !bootstrap.mock.calls.length; i++) await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  off(); await act(async () => { root.unmount(); });
  return seen;
}

describe('a new installation', () => {
  beforeEach(() => { vi.useFakeTimers(); __resetDeviceSetupForTests(); bootstrap.mockClear(); localStorage.clear(); vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ peers: ['0x1'] }), { status: 200 }))); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('of an account with no other device says nothing, and still opens its chats', async () => {
    expect(await phases(account(1))).toEqual([]);
    expect(bootstrap).toHaveBeenCalledWith(['0x1']);
  });
  it('of an account with another device says so, as before', async () => {
    expect((await phases(account(2)))[0]).toBe('opening');
  });
  it('says so too when it cannot be known', async () => {
    expect(await isOnlyDevice(account(null) as never)).toBe(false);
    expect((await phases(account(null)))[0]).toBe('opening');
  });
});
