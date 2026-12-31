// @vitest-environment jsdom
/**
 * What a call says and does (30 Dec 2026, notes of the lab): its card in the chat leads back to it, what is read
 * aloud is in the reader's language, and Back closes the panel or makes the call small instead of leaving the chat.
 */
import fs from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CallWindow } from '@/components/activities/CallWindow';
import { Island } from '@/components/activities/Island';
import { present } from '@/components/activities/presentations';
import { CallLogBubble } from '@/components/chat/MessageBubble';
import { ExpressionPicker } from '@/components/chat/ExpressionPicker';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { useCallMedia } from '@/lib/activities/call-media';
import { notifyMessage } from '@/lib/activities/hooks';
import { resetActivities, useActivities } from '@/lib/activities/store';
import type { AnyActivity, CallPhase } from '@/lib/activities/types';
import { toDisplayName } from '@/lib/activities/values';
import { encodeCallEntry, type CallStatus } from '@/lib/chat/callLog';
import { readDictionary } from '@/lib/i18n/fragments';
import { setActiveLanguage } from '@/lib/i18n/runtime';

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
const PEER = '0x' + 'b5'.repeat(20);
let host: HTMLElement; let root: Root;
const draw = (el: React.ReactElement) => act(async () => root.render(el));
beforeEach(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove();
  useCallMedia.getState().clear(); resetActivities(); setActiveLanguage('en', {});
});

describe('the card of a call in the chat', () => {
  const openStage = vi.fn();
  const card = (status: CallStatus, chat = `dm-${PEER}`) => draw(React.createElement(CallLogBubble, { isMe: false, chat, content: encodeCallEntry({ id: 'o', callerIsMe: false, kind: 'audio', status, startedAtMs: Date.now() }) }));
  const open = () => host.querySelector<HTMLButtonElement>('[data-testid="call-log-open"]');
  const inCall = () => useCallMedia.getState().register({ remote: null, local: null, peer: PEER, controls: { end: () => {}, toggleMic: () => {}, openStage } });

  it('leads back to the call of this device, and says so', async () => {
    inCall(); await card('ongoing');
    expect(host.textContent).toContain('Open the full call');
    await act(async () => open()!.click());
    expect(openStage).toHaveBeenCalledTimes(1);
  });
  it('not from another chat, nor from a call that is over or is on another device', async () => {
    await card('ongoing'); expect(open()).toBeNull();
    inCall();
    await card('ongoing', 'dm-0xother'); expect(open()).toBeNull();
    await card('missed'); expect(open()).toBeNull();
  });
});

describe('what is read aloud', () => {
  const NOW = 1_800_000_000_000;
  const call = (phase: CallPhase, media = 'video') => ({ id: 'call', kind: 'call', startedAt: NOW, attributes: { peer: toDisplayName('Sara'), media }, state: { phase, micMuted: true, cameraOff: false, remoteVideo: false, connectedAt: phase === 'active' || phase === 'reconnecting' ? NOW - 61_000 : undefined, endedAfter: 61 } }) as unknown as AnyActivity;
  const ENGLISH = /\b(call|calling|connect\w*|incoming|ended|muted|open|show|after|with|from|keys|island)\b/i;

  it('is in the reader\'s language in every phase of a call', () => {
    for (const l of ['es', 'de', 'ru', 'zh'] as const) {
      setActiveLanguage(l, readDictionary(l));
      for (const phase of ['incoming', 'outgoing', 'connecting', 'active', 'reconnecting', 'ended'] as CallPhase[]) for (const media of ['audio', 'video']) {
        const v = present(call(phase, media), { now: NOW, controls: null, toWindow: () => {}, dismiss: () => {} });
        expect(`${v.spoken} ${v.announce}`, `${l} ${phase}`).not.toMatch(ENGLISH);
        expect(v.announce).toContain('Sara');
      }
    }
    setActiveLanguage('es', readDictionary('es'));
    expect(present(call('active'), { now: NOW, controls: null, toWindow: () => {}, dismiss: () => {} }).spoken).toBe('Llamada con Sara, 1 minuto 1 segundo, silenciado. Abrir los controles de la llamada');
  });
  it('the small window and the second notice of the island too; keys are named only where there is a keyboard', async () => {
    setActiveLanguage('es', readDictionary('es'));
    const c = call('active');
    useActivities.getState().start('call', c.attributes as never, c.state as never, { id: 'call' });
    useActivities.getState().setPresentation('window');
    const said = async () => {
      await draw(React.createElement(CallWindow, { announce: () => {} }));
      await act(() => new Promise<void>((done) => { requestAnimationFrame(() => done()); })); // the window waits for the size of the screen
      return host.querySelector('[role="group"]')!.getAttribute('aria-label')!;
    };
    expect(await said()).toMatch(/^Llamada con Sara, .*silenciado\.$/);
    const media = vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: q.includes('fine'), media: q, addEventListener() {}, removeEventListener() {} }) as never);
    await draw(React.createElement('i'));
    expect(await said()).toMatch(/silenciado\. Las flechas mueven la ventana, /);
    media.mockRestore();
    useActivities.getState().setPresentation('island');
    notifyMessage('Leo');
    await draw(React.createElement(Island, { quiet: false, callOnly: false }));
    const names = [...host.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')!);
    expect(names.some((x) => x.endsWith('. Mostrar')), names.join(' | ')).toBe(true);
    expect(names.join(' ')).not.toMatch(ENGLISH);
  });
});

describe('Back', () => {
  it('with the emoji panel open closes the panel and stays in the chat', async () => {
    const leave = vi.fn(); const close = vi.fn();
    const Chat = () => { useBackLayer(true, leave); return null; };
    const none = () => {};
    await draw(React.createElement(React.Fragment, null, React.createElement(Chat), React.createElement(ExpressionPicker, { onEmoji: none, onSend: none, onClose: close })));
    await act(async () => { const gone = new Promise((r) => window.addEventListener('popstate', r, { once: true })); window.history.back(); await gone; });
    expect(close).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
  });
  it('in a call makes it small; and the chat writes down what it sees of its call before the network does', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/useBackLayer\(callState !== 'idle' && callState !== 'ringing' && !isCallMinimized && surfaceVisible, \(\) => \{ setCallMoreOpen\(false\); setIsCallMinimized\(true\); \}, compactLayout\);/);
    const send = chat.slice(chat.indexOf('const executeSend = async'), chat.indexOf('executeSendRef.current = executeSend;'));
    expect(send.indexOf('noteCallRef.current(peerAtSend, finalContent, true)')).toBeGreaterThan(-1);
    expect(send.indexOf('noteCallRef.current(peerAtSend, finalContent, true)')).toBeLessThan(send.indexOf('await sendMessage(client, peerAtSend'));
    expect(chat).toContain("if (isCallerRef.current) noteCallRef.current(callPeerAddrRef.current, callAnswerText({ peerId: 'here', callId: callIdRef.current }), false);");
    expect(chat).toContain('noteCallRef.current(peerAddr, callEndText(kind, callIdRef.current), false);');
  });
});
