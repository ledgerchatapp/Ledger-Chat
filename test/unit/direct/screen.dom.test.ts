// @vitest-environment jsdom
/** /direct in each state (components/direct/DirectScreen.tsx), and what the other device says (lib/direct/link.ts). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { DirectView, LATE_MS, type DirectViewProps } from '@/components/direct/DirectScreen';
import { MAX_TEXT, readWire, sameDevice, type Call, type DirectView as View } from '@/lib/direct/link';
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
  it('with the code out and nobody there, it says after a while what the other device has to have', () => {
    vi.useFakeTimers();
    try {
      const late = () => box.querySelector('[data-testid="direct-late"]')!.textContent;
      show(props({ state: 'showing', code: CODE })); act(() => { vi.advanceTimersByTime(LATE_MS - 1); }); expect(late()).toBe('');
      act(() => { vi.advanceTimersByTime(1); }); expect(late()).toContain('same Wi-Fi');
      show(props({ state: 'answered', code: CODE })); expect(late()).toBe(''); // one step further: the wait begins again
    } finally { vi.useRealTimers(); }
  });
  it('the button says at once that the camera is opening', () => { show(props({}, { busy: true })); expect(button('Opening the camera…').disabled).toBe(true); });
  it('a cut link keeps what was written and offers to connect again', () => {
    const p = show(props({ state: 'lost', messages: [{ id: '0'.repeat(16), mine: true, text: 'wait for me', at: 0, arrived: false }] }));
    expect(box.textContent).toContain('wait for me');
    expect(box.textContent).toContain('Not delivered yet');
    expect(button('Voice call').disabled).toBe(true);
    act(() => button('Connect again').click());
    expect(p.onBegin).toHaveBeenCalledOnce();
  });
  it('a device that does not answer is waited for, and the codes can be read again', () => {
    const p = show(props({ state: 'away', messages: [{ id: '0'.repeat(16), mine: true, text: 'wait for me', at: 0, arrived: false }] }));
    expect(box.textContent).toContain('Waiting for the other device'); expect(box.textContent).toContain('comes back by itself'); expect(box.textContent).toContain('wait for me');
    expect(button('Voice call').disabled).toBe(true);
    act(() => button('Connect again').click()); expect(p.onBegin).toHaveBeenCalledOnce();
    show(props({ state: 'open' })); expect(box.textContent).not.toContain('Connect again'); expect(button('Voice call').disabled).toBe(false);
  });
  it('says that it is another device, where what was said before was deleted', () => {
    show(props({ state: 'open', other: true })); expect(box.textContent).toContain('This is another device');
    show(props({ state: 'open', other: false })); expect(box.textContent).not.toContain('This is another device');
  });
  it('rings and vibrates while they call, and is quiet from the answer on', () => {
    vi.useFakeTimers();
    const starts = vi.fn(), shake = vi.fn(() => true), param = () => ({ setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
    vi.stubGlobal('AudioContext', class { state = 'running'; currentTime = 0; destination = {}; resume = async () => undefined; createGain = () => ({ gain: param(), connect: vi.fn() }); createOscillator = () => ({ type: '', frequency: param(), connect: vi.fn(), start: starts, stop: vi.fn() }); });
    Object.defineProperty(navigator, 'vibrate', { value: shake, configurable: true });
    show(props({ state: 'open', call: { ...quiet, phase: 'called', video: false } }));
    expect(starts).toHaveBeenCalled(); expect(shake).toHaveBeenCalledWith([400, 200, 400]);
    const once = starts.mock.calls.length; vi.advanceTimersByTime(3600); expect(starts.mock.calls.length).toBeGreaterThan(once);
    show(props({ state: 'open', call: { ...quiet, phase: 'on', video: false } }));
    const then = starts.mock.calls.length; expect(shake).toHaveBeenLastCalledWith(0); vi.advanceTimersByTime(20_000); expect(starts.mock.calls.length).toBe(then);
    Reflect.deleteProperty(navigator, 'vibrate'); vi.unstubAllGlobals(); vi.useRealTimers();
  });
  it('two devices of different networks are told so, with a way to try again', () => {
    const p = show(props({ state: 'showing', code: CODE, apart: true }));
    expect(box.querySelector('[data-testid="direct-apart"]')!.textContent).toBe('They are not on the same Wi-Fi'); expect(box.textContent).toContain('even one with no internet');
    expect(box.querySelector('[data-testid="direct-code"]')).toBeNull();
    act(() => button('Connect again').click()); expect(p.onBegin).toHaveBeenCalledOnce();
    show(props({ state: 'showing', code: CODE, apart: false })); expect(box.querySelector('[data-testid="direct-code"]')).not.toBeNull();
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

describe('a description that comes by the link', () => {
  const print = 'ab'.repeat(32), line = (p: string) => `a=fingerprint:sha-256 ${p.match(/../g)!.join(':').toUpperCase()}`;
  it('is only taken from the device whose code was read', () => {
    expect(sameDevice(`v=0\r\n${line(print)}\r\n`, print)).toContain('a=fingerprint');
    expect(sameDevice(`v=0\r\n${line('cd'.repeat(32))}\r\n`, print)).toBeNull();
    // One good key does not let another in, and none at all is not one.
    expect(sameDevice(`v=0\r\n${line(print)}\r\nm=audio 9\r\n${line('cd'.repeat(32))}\r\n`, print)).toBeNull();
    expect(sameDevice(`v=0\r\na=fingerprint:sha-1 ${print}\r\n`, print)).toBeNull();
    expect(sameDevice('v=0\r\n', print)).toBeNull(); expect(sameDevice(`v=0\r\n${line(print)}\r\n`, '')).toBeNull();
  });
  it('sends this device nowhere', () => {
    const s = sameDevice(`v=0\r\n${line(print)}\r\na=candidate:1 1 udp 1 8.8.8.8 53 typ host\r\na=remote-candidates:1 8.8.8.8 53\r\na=mid:0\r\n`, print)!;
    expect(s).not.toContain('8.8.8.8'); expect(s).toContain('a=mid:0');
  });
});
