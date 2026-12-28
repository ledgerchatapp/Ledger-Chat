// @vitest-environment jsdom
/**
 * Designs 163 and 172: the group call ends with the chat that holds it. If the chat closes or another
 * account comes in, the microphone goes off: there would be no screen left to turn it off from.
 */
import { readFileSync } from 'node:fs';
import React, { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupCallHost, type GroupCallHostHandle } from '@/components/chat/call/GroupCallHost';
import { localGroupCall, resetGroupCallBus } from '@/lib/calls/group-call-bus';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const posts: string[] = [];
vi.mock('@/lib/calls/group-call-client', () => ({
  postToGroup: () => async (content: string) => { posts.push(content); },
  readCallMembers: async () => null,
  readRecentCallSignals: async () => {},
  relayServersFor: () => async () => [{ urls: 'turn:relay.example:3478', username: 'u', credential: 'c' }],
}));

const ME = `0x${'1'.repeat(40)}`;
const OTHER = `0x${'2'.repeat(40)}`;
const client = { inboxId: 'a'.repeat(64) } as never;
let mic: { kind: string; enabled: boolean; stopped: boolean; stop: () => void };

beforeEach(() => {
  posts.length = 0;
  resetGroupCallBus();
  mic = { kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } };
  const stream = { id: 's', getTracks: () => [mic], getAudioTracks: () => [mic], getVideoTracks: () => [] };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => stream } });
});
afterEach(() => { document.body.innerHTML = ''; });

async function inCall() {
  const ref = createRef<GroupCallHostHandle>();
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const draw = (address: string | null, c: never | null = client, more: object = {}) => act(async () => {
    root.render(React.createElement(GroupCallHost, { ref, client: c, address, groupNameOf: () => 'Estudio Arce', nameOf: (a: string) => a, isBusy: () => false, notify: () => {}, ...more }));
  });
  await draw(ME);
  await act(async () => { ref.current!.start('group-1', 'audio'); });
  expect(ref.current!.inCall()).toBe(true);
  expect(mic.stopped).toBe(false);
  return { ref, root, draw };
}
const left = () => posts.filter((c) => c.includes('"t":"leave"')).length;

describe('a group call and the rest of the app', () => {
  it('on another page it goes on, with a bar to come back by', async () => {
    const { root, draw } = await inCall(); const back = vi.fn();
    await draw(ME, client, { visible: false, onRequestVisible: back });
    expect(mic.stopped).toBe(false); expect(left()).toBe(0); expect(document.querySelectorAll('[data-testid="group-call-minbar"]').length).toBe(1);
    // Out of the chat, which is hidden there.
    const bar = document.querySelector('[data-testid="group-call-minbar"]')!; expect(bar.parentElement).toBe(document.body);
    await act(async () => { bar.querySelector('button')!.click(); }); expect(back).toHaveBeenCalledTimes(1);
    await draw(ME, client, { visible: true }); expect(document.querySelector('[data-testid="group-call-minbar"]')).toBeNull();
    await act(async () => { root.unmount(); });
  });
  it('whoever keeps the chat open, and whoever gives way to another tab, asks about it too', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8'); const lease = chat.slice(chat.indexOf('watchTabLease(() => {'), chat.indexOf('window.location.replace(PAUSED_TAB_PATH)'));
    expect(lease).toContain('groupCallRef.current?.inCall()');
    const keep = readFileSync('components/chat/surface/ChatKeepAlive.tsx', 'utf8'); expect(keep).toContain('const callLive = withOne || inGroup;');
    // Every page asks: not with what closes the sound and reads the signals.
    expect(keep).not.toContain('group-call-bus'); expect(readFileSync('lib/calls/group-call-here.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

describe('a group call and the chat that holds it', () => {
  it('the chat closes: the microphone goes off and the group hears that you left', async () => {
    const { root } = await inCall();
    await act(async () => { root.unmount(); });
    expect(mic.stopped).toBe(true);
    expect(left()).toBe(1);
    expect(localGroupCall()).toBeNull();
  });
  it('another account, or no account: the same', async () => {
    const a = await inCall();
    await a.draw(OTHER);
    expect(mic.stopped).toBe(true);
    expect(left()).toBe(1);
    await act(async () => { a.root.unmount(); });
    posts.length = 0;
    mic.stopped = false;
    const b = await inCall();
    await b.draw(null, null);
    expect(mic.stopped).toBe(true);
    expect(left()).toBe(1);
    await act(async () => { b.root.unmount(); });
  });
  it('the wallet that goes away for a moment does not cut the call; answering one person leaves it', async () => {
    const { ref, root, draw } = await inCall();
    await draw(null);
    await draw(ME.toUpperCase().replace('0X', '0x'));
    expect(mic.stopped).toBe(false);
    await act(async () => { ref.current!.leave(); });
    expect(mic.stopped).toBe(true);
    expect(ref.current!.inCall()).toBe(false);
    await act(async () => { root.unmount(); });
    expect(left()).toBe(1);
  });
});
