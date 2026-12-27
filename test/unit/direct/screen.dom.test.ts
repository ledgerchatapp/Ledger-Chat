// @vitest-environment jsdom
/** /direct in each state (components/direct/DirectScreen.tsx), and what the other device says (lib/direct/link.ts). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { DirectView, type DirectViewProps } from '@/components/direct/DirectScreen';
import { MAX_TEXT, readWire, type Call, type DirectView as View } from '@/lib/direct/link';
import { write } from '@/lib/direct/code';

const quiet: Call = { phase: 'none', video: false, muted: false, camera: false, front: true, theirCamera: false, since: 0, mine: null, voice: null, picture: null };
const CODE = write({ kind: 'offer', id: '0123456789abcdef', ufrag: 'abcd', pwd: 'x'.repeat(24), print: 'ab'.repeat(32), places: [{ host: '192.168.1.7', port: 5 }] });
let root: Root, box: HTMLElement;
const props = (view: Partial<View>, o: Partial<DirectViewProps> = {}): DirectViewProps => ({
  view: { state: 'new', code: null, messages: [], call: quiet, ...view }, eye: null, back: true, problem: null, busy: false,
  onBegin: vi.fn(), onChangeCamera: vi.fn(), onRead: vi.fn(), onWrite: vi.fn(() => true), onBack: vi.fn(), onRing: vi.fn(), onAccept: vi.fn(), onHangUp: vi.fn(), onMute: vi.fn(), onCamera: vi.fn(), ...o,
});
const show = (p: DirectViewProps) => { act(() => root.render(React.createElement(DirectView, p))); return p; };
const button = (name: string) => [...box.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = vi.fn();
  box = document.body.appendChild(document.createElement('div')); root = createRoot(box);
});
afterEach(() => { act(() => root.unmount()); box.remove(); });

describe('the screen', () => {
  it('begins with one button, and says what it needs', () => {
    const p = show(props({}));
    expect(box.textContent).toContain('same Wi-Fi');
    act(() => button('Connect two devices').click());
    expect(p.onBegin).toHaveBeenCalledOnce();
  });
  it('shows the code and says whose turn it is', () => {
    show(props({ state: 'showing', code: CODE }));
    expect(box.querySelector('[data-testid="direct-code"]')!.getAttribute('data-code')).toBe(CODE);
    expect(box.querySelector('[data-testid="direct-step"]')!.textContent).toMatch(/Point this camera/);
    show(props({ state: 'answered', code: CODE }));
    expect(box.querySelector('[data-testid="direct-step"]')!.textContent).toMatch(/let the other device read/);
  });
  it('a cut link keeps what was written and offers to connect again', () => {
    const p = show(props({ state: 'lost', messages: [{ id: '0'.repeat(16), mine: true, text: 'wait for me', at: 0, arrived: false }] }));
    expect(box.textContent).toContain('wait for me');
    expect(box.textContent).toContain('Not delivered yet');
    expect(button('Voice call').disabled).toBe(true);
    act(() => button('Connect again').click());
    expect(p.onBegin).toHaveBeenCalledOnce();
  });
  it('says what is wrong in words', () => {
    for (const [problem, words] of [['camera', /camera/], ['network', /local network/], ['browser', /browser/], ['microphone', /microphone/]] as const) { show(props({}, { problem })); expect(box.querySelector('[role="alert"]')!.textContent).toMatch(words); }
  });
  it('a video call can be answered with the voice only', () => {
    const p = show(props({ state: 'open', call: { ...quiet, phase: 'called', video: true } }));
    act(() => button('Answer with voice only').click());
    expect(p.onAccept).toHaveBeenLastCalledWith(false);
    act(() => button('Answer').click());
    expect(p.onAccept).toHaveBeenLastCalledWith(true);
    act(() => button('Decline').click());
    expect(p.onHangUp).toHaveBeenCalledOnce();
  });
  it('every button has a name', () => {
    for (const phase of ['calling', 'called', 'on'] as const) { show(props({ state: 'open', call: { ...quiet, phase, video: true, camera: true } })); for (const b of box.querySelectorAll('button')) expect((b.getAttribute('aria-label') ?? b.textContent ?? '').trim()).not.toBe(''); }
  });
});

describe('what the other device says', () => {
  const id = 'a'.repeat(16);
  it('is taken only in its own shapes', () => {
    expect(readWire(JSON.stringify({ t: 'm', id, text: 'hi', at: 1, extra: 1 }))).toEqual({ t: 'm', id, text: 'hi', at: 1 });
    expect(readWire('{"t":"ring","video":"yes"}')).toEqual({ t: 'ring', video: false });
    for (const x of [null, 5, new ArrayBuffer(4), '', '{', 'null', '[]', '{"t":"x"}', '{"t":"a","id":"1"}', JSON.stringify({ t: 'm', id, text: '  ', at: 1 }), JSON.stringify({ t: 'm', id, text: 'x'.repeat(MAX_TEXT + 1), at: 1 }), JSON.stringify({ t: 'm', id, text: 'x' }), '{"t":"sdp","type":"rollback","sdp":""}', ' '.repeat(100_001)]) expect(readWire(x)).toBeNull();
  });
});
