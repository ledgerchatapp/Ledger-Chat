/** @vitest-environment jsdom */
/**
 * 1 January 2027, on the operator's iPhone: «New device on your account» came out under the header and the tab bar. Inside a list, Safari
 * keeps whatever opens in the layer of the list. What covers the screen is drawn on the page, wherever it is opened.
 */
import React, { act } from 'react';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { LdSheet } from '@/components/ledger-ds';
import { NewDeviceSheet } from '@/components/chat/list/NewDeviceSheet';
import { StoryViewer } from '@/components/chat/status/StoryViewer';
import { PasskeyLock } from '@/components/chat/lock/PasskeyLock';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
afterEach(() => { document.body.innerHTML = ''; });
const inList = async (what: React.ReactNode) => {
  const list = document.body.appendChild(document.createElement('div'));
  const root = createRoot(list); await act(async () => root.render(what));
  return { list, dialog: () => document.querySelector('[role=dialog]'), end: () => act(async () => root.unmount()) };
};
const read = (p: string) => readFileSync(p, 'utf8');

describe('what covers the screen is not drawn in the list that opens it', () => {
  it('a sheet, the one of a new device and a story are on the page, and leave it when they close', async () => {
    const story = { id: '1', mediaType: 'text', contentUrl: 'hola', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3_600_000).toISOString(), authorAddress: '0x1' };
    const no = () => {}, h = React.createElement;
    for (const what of [
      h(LdSheet, { open: true, title: 'Folders', onClose: no, children: h('p', null, 'x') }),
      h(NewDeviceSheet, { address: '0x1', fixed: { phase: 'ready' } as never }),
      h(StoryViewer, { stories: [story] as never, authorName: 'Ana', isMine: false, sendViewReceipts: false, onClose: no }),
    ]) {
      const s = await inList(what);
      expect(s.dialog(), (what.type as { name?: string }).name).toBeTruthy();
      expect(s.list.contains(s.dialog())).toBe(false);
      await s.end(); expect(s.dialog()).toBeNull();
    }
  });

  it('its layer is over Settings (1000) and the tab bar (60); a story is under the app lock (300000)', () => {
    const z = (css: string, cls: string) => Number(new RegExp(`\\${cls} \\{[^}]*z-index: (\\d+)`).exec(css)![1]);
    const ds = read('app/ledger-ds.css');
    expect(z(ds, '.ld-scrim')).toBeGreaterThan(1000); expect(z(ds, '.ld-sheet')).toBeGreaterThan(z(ds, '.ld-scrim'));
    expect(z(read('components/chat/status/StoryViewer.module.css'), '.root')).toBeLessThan(260_000);
  });

  it('the app lock is on the page too, over every photo, sheet and story that was left open', async () => {
    const s = await inList(React.createElement(PasskeyLock, { on: true, ready: true, after: 0, startLocked: true }));
    const lock = document.querySelector<HTMLElement>('[data-testid=passkey-lock]')!;
    expect(lock).toBeTruthy(); expect(s.list.contains(lock)).toBe(false);
    const over = Number(lock.style.zIndex);
    const open = spawnSync('git', ['grep', '-hoE', 'fixed inset-0 z-\\[[0-9]+\\]', '--', 'components/communities', 'components/chat/conversation', 'components/chat/ui', 'components/chat/article', 'components/chat/status', 'components/gifts'], { encoding: 'utf8' }).stdout;
    const highest = Math.max(...[...open.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
    expect(highest).toBeGreaterThan(200_000); expect(over).toBeGreaterThan(highest);
    await s.end();
  });

  it('no style gives a list a layer of its own on an iPhone', () => {
    const asks = spawnSync('git', ['grep', '-lE', 'overflow-scrolling: ?touch;|WebkitOverflowScrolling:', '--', 'app', 'components'], { encoding: 'utf8' }).stdout.trim();
    expect(asks).toBe('');
  });

  it('what opens inside the list, in its tabs or in a channel, goes through the page', () => {
    for (const f of ['components/chat/list/NewDeviceSheet.tsx', 'components/chat/status/StoryViewer.tsx', 'components/communities/PostBody.tsx']) {
      const src = read(f), loose = [...src.matchAll(/<div className=(?:"[^"]*\bfixed inset-0|"ld-sheet"|\{s\.root\})/g)].length;
      expect((src.match(/<OnPage>/g) ?? []).length, f).toBeGreaterThanOrEqual(Math.min(1, loose));
    }
    expect(read('components/communities/PostBody.tsx').match(/<OnPage>/g)).toHaveLength(2);
  });
});
