'use client';
/**
 * /direct: two devices of the same network, face to face, with no internet and no server (lib/direct, docs/protocol/DIRECT_SPEC.md).
 * It needs nothing of the chat, nor an account: who the other person is, is seen. Nothing is kept: closing it forgets what was said.
 * The service worker keeps this page and its files, so that it opens when there is no network to ask (public/sw.js).
 */
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from 'lucide-react';
import { LdBar, LdButton, LdCard, LdHeader, LdNote, LdWarn } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { canLink, keepDirect } from '@/lib/direct/keep';
import { playRingSound, wakeSound } from '@/lib/utils/sounds';
import { DirectLink, MAX_TEXT, type Call, type DirectView as View } from '@/lib/direct/link';
import { Shown, Sight } from './Sight';

const EMPTY: View = { state: 'new', code: null, messages: [], call: { phase: 'none', video: false, muted: false, camera: false, front: true, theirCamera: false, since: 0, mine: null, voice: null, picture: null } };
type Problem = 'camera' | 'microphone' | 'network' | 'browser' | null;
/** To the console of the browser, for whoever looks into a phone that cannot: without a word of what is said. */
const said = (what: string, e: unknown): string => { const m = `${(e as Error)?.name}: ${(e as Error)?.message}`; console.warn('[Direct]', what, m); return m; };
const stop = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
/** A phone looks with the back camera, like any scanner. A computer has only the one that looks at the person, and at the other computer in front. */
const isPhone = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function DirectScreen() {
  const router = useRouter();
  const link = useRef<DirectLink | null>(null);
  const [made, setMade] = useState(false);
  const view = useSyncExternalStore(
    useCallback((f) => (made ? link.current!.onChange(f) : () => undefined), [made]),
    () => link.current?.view ?? EMPTY, () => EMPTY);
  const [eye, setEye] = useState<MediaStream | null>(null), eyeNow = useRef<MediaStream | null>(null);
  const [back, setBack] = useState(false), [problem, setProblem] = useState<Problem>(null), [busy, setBusy] = useState(false);
  const look = useCallback((s: MediaStream | null) => { if (eyeNow.current !== s) stop(eyeNow.current); eyeNow.current = s; setEye(s); }, []);

  useEffect(() => {
    // Kept while there is a network, for when there is none.
    if (process.env.NODE_ENV === 'production') void keepDirect(true);
    const leave = () => link.current?.close();
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); stop(eyeNow.current); };
  }, []);

  const open = view.state === 'open' || view.state === 'weak' || view.state === 'away';
  // Connected: the camera that looked for the code goes out.
  useEffect(() => { if (open) look(null); }, [open, look]);
  // A phone that goes to sleep cuts the link.
  const awake = made && view.state !== 'left' && view.state !== 'lost';
  useEffect(() => {
    if (!awake || !('wakeLock' in navigator)) return;
    let gone = false, lock: WakeLockSentinel | null = null;
    const take = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }).catch(() => undefined); };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => undefined); };
  }, [awake]);

  const camera = (behind: boolean) => navigator.mediaDevices.getUserMedia({ video: { facingMode: behind ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
  const begin = async () => {
    if (busy) return;
    if (!canLink()) { setProblem('browser'); return; }
    wakeSound();
    setBusy(true); setProblem(null);
    const behind = isPhone();
    try {
      // The camera first: with it on, the browser gives its place on the network and not a hidden name, that many networks do not find.
      let s: MediaStream;
      try { s = await camera(behind); } catch (e) { said('camera', e); setProblem('camera'); return; }
      look(s); setBack(behind);
      link.current ??= new DirectLink();
      setMade(true);
      try { await link.current.begin(); } catch (e) { look(null); setProblem(said('begin', e).includes('no network') ? 'network' : 'browser'); }
    } finally { setBusy(false); }
  };
  const change = async () => {
    // Some phones give only one camera at a time: the one that is on goes out first.
    look(null);
    try { look(await camera(!back)); setBack(!back); } catch { try { look(await camera(back)); } catch { setProblem('camera'); } }
  };
  const media = (run: () => Promise<void> | undefined) => { setProblem(null); void Promise.resolve(run()).catch((e) => { said('call', e); setProblem('microphone'); }); };
  const l = link.current;
  return (
    <DirectView view={view} eye={eye} back={back} problem={problem} busy={busy}
      onBegin={() => void begin()} onChangeCamera={() => void change()} onRead={(t) => { void l?.saw(t).catch((e) => said('read', e)); }}
      onWrite={(t) => l?.write(t) ?? false}
      onBack={() => { l?.close(); look(null); router.push('/chat'); }}
      onRing={(v) => media(() => l?.ring(v))} onAccept={(v) => media(() => l?.accept(v))} onHangUp={() => l?.hangUp()}
      onMute={(m) => l?.mute(m)} onCamera={(on, flip) => media(() => l?.camera(on, flip))} />
  );
}

export interface DirectViewProps {
  view: View; eye: MediaStream | null; back: boolean; problem: Problem; busy: boolean;
  onBegin: () => void; onChangeCamera: () => void; onRead: (text: string) => void; onWrite: (text: string) => boolean; onBack: () => void;
  onRing: (video: boolean) => void; onAccept: (video: boolean) => void; onHangUp: () => void; onMute: (yes: boolean) => void; onCamera: (on: boolean, flip?: boolean) => void;
}
/** The code is on the screen and nothing happens: who waits cannot see the other device, so it is told what has to be there. */
export const LATE_MS = 40_000;
function Late() {
  const tr = useT(), [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), LATE_MS); return () => clearTimeout(t); }, []);
  return <div role="status" data-testid="direct-late">{late ? <LdNote>{tr('Nothing yet? The other device has to be on this same screen, showing its own code, and both on the same Wi-Fi. Point each camera at the code of the other.')}</LdNote> : null}</div>;
}
const COLUMN: React.CSSProperties = { width: '100%', maxWidth: 640, margin: '0 auto', boxSizing: 'border-box' };

/** The screen without what is behind it, so that it can be drawn and tested in each state. */
export function DirectView(p: DirectViewProps) {
  const tr = useT(), { state } = p.view;
  if (p.view.call.phase !== 'none') return <CallScreen {...p} />;
  const joined = state === 'open' || state === 'weak' || state === 'away' || p.view.messages.length > 0;
  if (joined && state !== 'showing' && state !== 'answered') return <Talk {...p} />;
  const apart = !!p.view.apart, pairing = !apart && (state === 'showing' || state === 'answered');
  return (
    <main id="main-content" className="ld-screen" data-testid="direct" style={{ minHeight: '100%', background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column' }}>
      <LdHeader title={tr('Direct link')} onBack={p.onBack} backLabel={tr('Back')} />
      <Trouble problem={p.problem} />
      {/* What is in a list that scrolls keeps its height: held sideways, the first card was squeezed to half a line (1 Jan 2027). */}
      <div className="[&>*]:shrink-0" style={{ ...COLUMN, flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {pairing && p.view.code ? (
          <>
            <p className="ld-body" role="status" data-testid="direct-step" style={{ textAlign: 'center', fontWeight: 600 }}>
              {state === 'answered' ? tr('Code read. Now let the other device read this one.') : tr('Point this camera at the code on the other screen.')}
            </p>
            <Late key={state} />
            {/* Side by side where there is room: two computers face to face see each other's code whole. */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center', alignItems: 'flex-start' }}>
              <div style={{ flex: '1 1 270px', maxWidth: 340 }}><Shown code={p.view.code} /></div>
              <div style={{ flex: '1 1 270px', maxWidth: 340 }}>
                <Sight camera={p.eye} mirrored={!p.back} onRead={p.onRead} />
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}><LdButton variant="text" onClick={p.onChangeCamera}>{tr('Change camera')}</LdButton></div>
              </div>
            </div>
            {p.back ? null : <LdNote>{tr('Two computers: put them face to face. Each one reads the other by itself.')}</LdNote>}
          </>
        ) : (
          <>
            {apart ? (
              <LdCard padded>
                <h2 className="ld-title" role="alert" data-testid="direct-apart">{tr('They are not on the same Wi-Fi')}</h2>
                <p className="ld-body" style={{ marginTop: 10 }}>{tr('Both codes were read, but the two devices do not reach each other. Put both on the same Wi-Fi, even one with no internet, and read the codes again.')}</p>
                <p className="ld-meta" style={{ marginTop: 10 }}>{tr('If they already are, that Wi-Fi keeps its devices apart, as in many hotels and offices. Try another one.')}</p>
              </LdCard>
            ) : null}
            {state === 'left' ? <LdNote>{tr('The other person left.')}</LdNote> : state === 'lost' ? <LdNote>{tr('The link was cut')}</LdNote> : null}
            <LdCard padded>
              <h2 className="ld-display">{tr('Talk with no internet')}</h2>
              <p className="ld-body" style={{ marginTop: 10 }}>{tr('Messages, voice and video with somebody next to you, from one device to the other. On an iPhone, an Android phone or a computer.')}</p>
              <p className="ld-meta" style={{ marginTop: 10 }}>{tr('It is encrypted between the two devices, no server takes part, and nothing is kept when you close it.')}</p>
            </LdCard>
            <LdNote>{tr('Both have to be on the same Wi-Fi, even one with no internet, or one on the hotspot of the other. Then both open this page.')}</LdNote>
            <LdNote>{tr('Open this page once with internet and it will open without it.')}</LdNote>
          </>
        )}
      </div>
      {pairing ? null : <LdBar primary={<LdButton onClick={p.onBegin} disabled={p.busy} data-testid="direct-begin">{p.busy ? tr('Opening the camera…') : apart ? tr('Connect again') : tr('Connect two devices')}</LdButton>} help={tr('It asks for the camera, to read the code of the other device.')} />}
    </main>
  );
}

function Trouble({ problem }: { problem: Problem }) {
  const tr = useT();
  if (!problem) return null;
  const words = problem === 'camera' ? tr('Without the camera the other code cannot be read. Allow it in the settings of the browser and try again.')
    : problem === 'microphone' ? tr('The microphone or the camera could not be used. Allow them in the settings of the browser and try again.')
      : problem === 'network' ? tr('This device is not on a local network. Join a Wi-Fi, even one with no internet, and try again.')
        : tr('This browser cannot do it. Try Safari, Chrome or Edge.');
  return <div role="alert" style={{ ...COLUMN, padding: '12px 16px 0' }}><LdWarn>{words}</LdWarn></div>;
}

function IconButton({ label, onClick, children, disabled, tone }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; tone?: 'danger' | 'lit' | 'plain' }) {
  const call: React.CSSProperties = tone ? { width: 60, height: 60, borderRadius: 30, border: 0, display: 'grid', placeItems: 'center', cursor: 'pointer', background: tone === 'danger' ? 'var(--ld-danger)' : tone === 'lit' ? 'var(--ld-lit)' : 'var(--ld-surface)', color: tone === 'danger' ? 'white' : tone === 'lit' ? 'var(--ld-on-lit)' : 'var(--ld-ink)' } : { opacity: disabled ? 0.4 : 1 };
  return <button type="button" className={tone ? undefined : 'ld-icon-btn'} aria-label={label} title={label} onClick={onClick} disabled={disabled} style={call}>{children}</button>;
}

function Talk(p: DirectViewProps) {
  const tr = useT(), { state, messages } = p.view, open = state === 'open';
  const [text, setText] = useState(''), end = useRef<HTMLDivElement>(null), last = messages[messages.length - 1]?.id;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [last]);
  const send = () => { if (p.onWrite(text)) setText(''); };
  const gone = state === 'lost' || state === 'left';
  return (
    <main id="main-content" className="ld-screen" data-testid="direct-talk" style={{ height: '100%', background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column' }}>
      <LdHeader title={tr('Direct link')} onBack={p.onBack} backLabel={tr('Back')}
        subtitle={open ? tr('Connected, with no server') : state === 'weak' ? tr('Weak signal. Get closer.') : state === 'away' ? tr('Waiting for the other device') : state === 'lost' ? tr('The link was cut') : tr('The other person left.')}
        right={<div style={{ display: 'flex' }}>
          <IconButton label={tr('Voice call')} onClick={() => p.onRing(false)} disabled={!open}><Phone size={20} aria-hidden /></IconButton>
          <IconButton label={tr('Video call')} onClick={() => p.onRing(true)} disabled={!open}><Video size={20} aria-hidden /></IconButton>
        </div>} />
      <Trouble problem={p.problem} />
      <div role="log" aria-label={tr('Messages')} style={{ ...COLUMN, flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {p.view.other ? <LdNote>{tr('This is another device, or the same one with its page opened again. What was said before is not shown to it, so it was deleted here.')}</LdNote> : null}
        {messages.length === 0 ? <LdNote>{tr('You are connected. What you write goes straight to the other device, and is forgotten when you close this.')}</LdNote> : null}
        {messages.map((m) => (
          <div key={`${m.mine}${m.id}`} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '84%', background: m.mine ? 'var(--ld-ink)' : 'var(--ld-surface)', color: m.mine ? 'var(--ld-on-ink)' : 'var(--ld-ink)', border: m.mine ? 0 : '1px solid var(--ld-line)', borderRadius: 16, padding: '9px 13px' }}>
            <p style={{ margin: 0, fontSize: 16, lineHeight: '22px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</p>
            <p style={{ margin: '3px 0 0', fontSize: 12, lineHeight: '16px', opacity: 0.8 }}>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{m.mine ? ` · ${m.arrived ? tr('Delivered') : tr('Not delivered yet')}` : ''}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {gone || state === 'away' ? <LdBar primary={<LdButton onClick={p.onBegin} disabled={p.busy} data-testid="direct-again">{tr('Connect again')}</LdButton>} help={state === 'away' ? tr('It comes back by itself when both have this page open on the same Wi-Fi. If it does not, read the codes again.') : tr('What you wrote is still here, and goes when you connect with the same device.')} /> : (
        <div className="ld-bar">
          <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={MAX_TEXT} enterKeyHint="send" aria-label={tr('Message')} placeholder={tr('Message')} data-testid="direct-text"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              style={{ flex: 1, minHeight: 48, maxHeight: 140, resize: 'none', fontSize: 16, lineHeight: '22px', padding: '12px 14px', borderRadius: 'var(--ld-radius-control)', border: '1px solid var(--ld-control-line)', background: 'var(--ld-surface)', color: 'var(--ld-ink)', fontFamily: 'inherit' }} />
            <button type="submit" className="ld-btn ld-btn--primary" disabled={!text.trim()} style={{ width: 'auto', paddingInline: 18 }}>{tr('Send')}</button>
          </form>
        </div>
      )}
    </main>
  );
}

/** Puts a stream in a player. The picture is always mute: the voice has its own (lib/direct/link.ts, Call). */
function Play({ stream, kind, style }: { stream: MediaStream | null; kind: 'mine' | 'theirs' | 'voice'; style?: React.CSSProperties }) {
  const el = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  useEffect(() => { const e = el.current; if (e && e.srcObject !== stream) { e.srcObject = stream; if (stream) void e.play().catch(() => undefined); } }, [stream]);
  if (kind === 'voice') return <audio ref={el} autoPlay />;
  return <video ref={el} autoPlay playsInline muted aria-hidden style={style} data-testid={`direct-${kind}`} />;
}

function useClock(since: number): string {
  const [, tick] = useState(0);
  useEffect(() => { if (!since) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [since]);
  const s = since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Rings and vibrates while somebody calls: the phone may be on the table. Vibration follows the setting of the chat. */
function useRing(called: boolean): void {
  useEffect(() => {
    if (!called) return;
    let quiet = () => {};
    playRingSound((stop) => { quiet = stop; });
    let shakes = true;
    try { shakes = Number(localStorage.getItem('ledger_haptics') ?? '1') > 0; } catch { /* as if it had never been changed */ }
    const shake = () => { try { navigator.vibrate?.([400, 200, 400]); } catch { /* it rings */ } };
    if (shakes) shake();
    const t = shakes ? setInterval(shake, 3_500) : undefined;
    return () => { quiet(); clearInterval(t); try { if (shakes) navigator.vibrate?.(0); } catch { /* nothing to stop */ } };
  }, [called]);
}

function CallScreen(p: DirectViewProps) {
  const tr = useT(), c: Call = p.view.call, clock = useClock(c.since), on = c.phase === 'on';
  useRing(c.phase === 'called');
  const words = c.phase === 'calling' ? tr('Calling…') : c.phase === 'called' ? (c.video ? tr('Video call from the other device') : tr('Call from the other device')) : p.view.state === 'weak' ? tr('Weak signal. Get closer.') : clock;
  const picture = on && c.theirCamera && !!c.picture;
  return (
    <main id="main-content" className="ld-screen" data-testid="direct-call" data-phase={c.phase} style={{ position: 'relative', height: '100%', minHeight: 420, background: 'var(--ld-canvas)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* It stays in place while their camera is off: Safari asks for a touch again to play a new one. */}
      <Play stream={c.picture} kind="theirs" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: 'var(--ld-ink)', visibility: picture ? 'visible' : 'hidden' }} />
      <Play stream={c.voice} kind="voice" />
      <div style={{ position: 'relative', flex: 1, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: picture ? 'flex-start' : 'center', gap: 8 }}>
        <p role="status" className="ld-title" style={{ padding: '6px 14px', borderRadius: 18, background: 'var(--ld-surface)', color: 'var(--ld-ink)', fontVariantNumeric: 'tabular-nums' }}>{words}</p>
        {on && !c.theirCamera && c.video ? <p className="ld-meta">{tr('Their camera is off')}</p> : null}
      </div>
      {c.camera ? <Play stream={c.mine} kind="mine" style={{ position: 'absolute', right: 16, top: 16, width: 'min(30%, 190px)', aspectRatio: '3 / 4', objectFit: 'cover', borderRadius: 'var(--ld-radius-card)', border: '2px solid var(--ld-surface)', transform: c.front ? 'scaleX(-1)' : undefined }} /> : null}
      <Trouble problem={p.problem} />
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', gap: 14, padding: '20px 16px calc(24px + var(--hl-safe-b))' }}>
        {c.phase === 'called' ? (
          <>
            <IconButton tone="danger" label={tr('Decline')} onClick={p.onHangUp}><PhoneOff size={24} aria-hidden /></IconButton>
            {c.video ? <IconButton tone="plain" label={tr('Answer with voice only')} onClick={() => p.onAccept(false)}><Phone size={24} aria-hidden /></IconButton> : null}
            <IconButton tone="lit" label={tr('Answer')} onClick={() => p.onAccept(c.video)}>{c.video ? <Video size={24} aria-hidden /> : <Phone size={24} aria-hidden />}</IconButton>
          </>
        ) : (
          <>
            <IconButton tone="plain" label={c.muted ? tr('Turn the microphone on') : tr('Mute')} onClick={() => p.onMute(!c.muted)}>{c.muted ? <MicOff size={24} aria-hidden /> : <Mic size={24} aria-hidden />}</IconButton>
            {on ? <IconButton tone="plain" label={c.camera ? tr('Turn the camera off') : tr('Turn the camera on')} onClick={() => p.onCamera(!c.camera)}>{c.camera ? <Video size={24} aria-hidden /> : <VideoOff size={24} aria-hidden />}</IconButton> : null}
            {on && c.camera ? <IconButton tone="plain" label={tr('Change camera')} onClick={() => p.onCamera(true, true)}><SwitchCamera size={24} aria-hidden /></IconButton> : null}
            <IconButton tone="danger" label={tr('Hang up')} onClick={p.onHangUp}><PhoneOff size={24} aria-hidden /></IconButton>
          </>
        )}
      </div>
    </main>
  );
}
