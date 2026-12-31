'use client';
/**
 * Group call (designs 163 on a phone and 172 on a computer), wave 105. Presentational: the call runs
 * in lib/calls/group-call-session.ts and GroupCallHost hands its view here.
 *
 * From the boards: the group's name, how many people and the time, a 2 × 2 mosaic, who speaks with
 * an ink outline and the word («Pablo is speaking»), a microphone that is off as icon and word, and
 * the keys at the bottom. Not from the boards: «Add people» (there is no inviting to a call), the
 * loudspeaker key (a web page cannot choose the phone's loudspeaker) and «People» on a computer. The number
 * of people comes from the call, never from the group.
 *
 * A shared screen (27 Dec 2026) goes above, whole and as large as it fits, with the people in a row under it. The
 * key to share is there only where the browser can capture a screen: computers, and iPhone and iPad since iOS 27.
 * Your own is not drawn: a picture of a picture of itself says nothing.
 */
import React, { useEffect, useRef } from 'react';
import { AlertTriangle, ChevronDown, Clock, Lock, Maximize2, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff, Volume2, WifiOff } from 'lucide-react';
import s from './GroupCall.module.css';
import { formatCallDuration } from '@/lib/calls/format';
import { tileColumns } from '@/lib/calls/group-call';
import type { GroupCallEnd, GroupCallLink } from '@/lib/calls/group-call-session';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { useT } from '@/lib/i18n/client';
import { useTileSizes } from './useTileSizes';

export interface GroupCallTile {
  key: string;
  name: string;
  address: string | null;
  me: boolean;
  stream: MediaStream | null;
  mic: boolean | null;
  cam: boolean | null;
  link: GroupCallLink;
  /** What they send is their screen, since `screenAt`. */
  screen?: boolean;
  screenAt?: number;
  /** Their picture is stopped by a weak connection; the camera is on. */
  held?: boolean;
  /** Through the server the screen comes apart from the camera, and both go on at once. Undefined one with one. */
  screenStream?: MediaStream | null;
}
const screenOf = (t: GroupCallTile) => (t.screenStream === undefined ? t.stream : t.screenStream);

/** The shared screen to show large: the last one that began. Never your own. `soon`: also one whose picture is still to be asked for. */
export const stageOf = (tiles: readonly GroupCallTile[], soon = false): GroupCallTile | null =>
  tiles.filter((t) => t.screen && !t.me && (screenOf(t) || (soon && t.screenStream === null))).sort((a, b) => (b.screenAt ?? 0) - (a.screenAt ?? 0))[0] ?? null;

export interface AudioOutput { id: string; label: string }

export interface GroupCallScreenProps {
  groupName: string;
  /** Seconds since this device joined. */
  elapsed: number;
  tiles: GroupCallTile[];
  speakerKey: string | null;
  mic: boolean;
  cam: boolean;
  micDenied: boolean;
  camDenied: boolean;
  end?: GroupCallEnd | null;
  /** You share your screen now. */
  sharing?: boolean;
  micLost?: boolean;
  /** Where the sound comes out, only where a page can choose it and there is more than one. */
  outputs?: AudioOutput[];
  output?: string;
  onOutput?: (id: string) => void;
  /** Through the server, and how large each person is drawn, for it. */
  cloud?: boolean;
  /** That server is ours, and not Cloudflare's. */
  ours?: boolean;
  onSizes?: (lines: Record<string, number>) => void;
  /** Absent where this browser cannot capture the screen. */
  onScreen?: () => void;
  onMic: () => void;
  onCam: () => void;
  onLeave: () => void;
  onMinimize: () => void;
  onClose: () => void;
}

/** A video element for a stream; muted always: the sound plays once, from GroupCallHost. */
function StreamVideo({ stream, mirror }: { stream: MediaStream; mirror: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) v.srcObject = stream;
  }, [stream]);
  return <video ref={ref} className={`${s.video} ${mirror ? s.mirror : ''}`} autoPlay playsInline muted aria-hidden="true" />;
}

/** A picture only when that device says its camera is on: a receiver track exists even with no camera. */
const showsVideo = (t: GroupCallTile) =>
  !!t.stream && t.cam === true && (!t.screen || t.screenStream !== undefined) && t.stream.getVideoTracks().some((v) => v.readyState === 'live' && v.enabled);

function Tile({ tile, speaking, small, hold }: { tile: GroupCallTile; speaking: boolean; small?: boolean; hold?: (el: HTMLElement | null) => void }) {
  const tr = useT();
  const video = showsVideo(tile);
  return (
    <div ref={hold} className={`${s.tile} ${speaking ? s.speaking : ''} ${video ? s.overVideo : ''}`} data-testid="group-call-tile" data-speaking={speaking ? 'true' : undefined}>
      {video && tile.stream ? <StreamVideo stream={tile.stream} mirror={tile.me} /> : <UserAvatar address={tile.address} size={small ? 44 : 64} isMe={tile.me} />}
      <span className={s.label}>
        <span className={s.name}>
          {speaking ? tr('{name} · speaking', { name: tile.name }) : tile.name}
        </span>
        {tile.mic === false && (
          <span className="ld-status ld-status--muted"><MicOff size={14} strokeWidth={2} aria-hidden="true" />{tr('Microphone off')}</span>
        )}
        {tile.screen && (
          <span className="ld-status ld-status--muted"><MonitorUp size={14} strokeWidth={2} aria-hidden="true" />{tr('Sharing their screen')}</span>
        )}
        {tile.held && (
          <span className="ld-status ld-status--muted"><VideoOff size={14} strokeWidth={2} aria-hidden="true" />{tr('Video paused: weak connection')}</span>
        )}
        {!tile.me && tile.link === 'connecting' && (
          <span className="ld-status ld-status--muted"><Clock size={14} strokeWidth={2} aria-hidden="true" />{tr('Connecting')}</span>
        )}
        {!tile.me && tile.link === 'lost' && (
          <span className="ld-status ld-status--warn"><WifiOff size={14} strokeWidth={2} aria-hidden="true" />{tr('Connection lost')}</span>
        )}
      </span>
    </div>
  );
}

/** iPhone has no full screen for a page, only for a video: there the system's own player opens, with its zoom. */
type PhoneVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
export function openLarge(v: PhoneVideo | null): void {
  if (!v) return;
  if (typeof v.requestFullscreen === 'function') void v.requestFullscreen().catch(() => v.webkitEnterFullscreen?.());
  else v.webkitEnterFullscreen?.();
}

/** The screen somebody shares: whole, never cut. */
function Stage({ tile }: { tile: GroupCallTile }) {
  const tr = useT();
  const shown = screenOf(tile);
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== shown) v.srcObject = shown;
  }, [shown]);
  return (
    <section className={s.stage} data-testid="group-call-stage" aria-label={tr('{value} is sharing their screen', { value: tile.name })}>
      <video ref={ref} className={s.stageVideo} autoPlay playsInline muted aria-hidden="true" />
      <div className={s.stageBar}>
        <p className="ld-meta"><MonitorUp size={16} strokeWidth={2} aria-hidden="true" />{tr('{value} is sharing their screen', { value: tile.name })}</p>
        <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" onClick={() => openLarge(ref.current)}>
          <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />{tr('Full screen')}
        </button>
      </div>
    </section>
  );
}

const END_TEXT: Record<Exclude<GroupCallEnd, 'left'>, string> = {
  'no-relay': 'Group calls go through the relay, and none is available right now. Nothing was sent. Try again later.',
  'other-device': 'You continued this call on another of your devices.',
  removed: 'You are no longer in this group, so you left its call.',
};

export function GroupCallScreen(p: GroupCallScreenProps) {
  const tr = useT();
  const count = p.tiles.length;
  const speaker = p.tiles.find((t) => t.key === p.speakerKey) ?? null;
  const ended = p.end && p.end !== 'left' ? p.end : null;
  const stage = stageOf(p.tiles);
  const outputs = p.outputs ?? [];
  const hold = useTileSizes(p.onSizes);
  return (
    <div className={s.screen} role="dialog" aria-modal="true" aria-label={tr('Group call')} data-testid="group-call-screen">
      <header className={`ld-header ${s.head}`}>
        <button type="button" className="ld-icon-btn" onClick={ended ? p.onClose : p.onMinimize} aria-label={tr('Back to the chat')}>
          <ChevronDown size={22} strokeWidth={2} aria-hidden="true" />
        </button>
        <div className={s.headText}>
          <h1 className="ld-title">
            {p.groupName}
            <span className={s.wide}> · {tr('group call')}</span>
          </h1>
          {!ended && (
            <p className="ld-meta">
              {count === 1 ? tr('1 person') : tr('{count} people', { count })} · {formatCallDuration(p.elapsed)}
            </p>
          )}
        </div>
      </header>

      {ended ? (
        <div className={s.body}>
          <div className={s.ended}>
            <p className="ld-warn" role="alert"><AlertTriangle size={18} strokeWidth={2} aria-hidden="true" />{tr(END_TEXT[ended])}</p>
            <button type="button" className="ld-btn ld-btn--primary" onClick={p.onClose}>{tr('Back to the chat')}</button>
          </div>
        </div>
      ) : (
        <>
          <div className={s.body}>
            {p.micDenied && (
              <p className="ld-warn" role="status"><MicOff size={18} strokeWidth={2} aria-hidden="true" />{tr('The microphone is not allowed. You hear the others; they do not hear you.')}</p>
            )}
            {!p.micDenied && p.camDenied && (
              <p className="ld-note" role="status"><VideoOff size={16} strokeWidth={2} aria-hidden="true" />{tr('The camera is not allowed. You are in with sound only.')}</p>
            )}
            {!p.micDenied && p.micLost && (
              <p className="ld-warn" role="alert"><MicOff size={18} strokeWidth={2} aria-hidden="true" />{tr('Your microphone stopped and the others do not hear you. It comes back by itself when it can be used again.')}</p>
            )}
            {p.sharing && (
              <div className={`ld-card ${s.sharing}`} role="status" data-testid="group-call-sharing">
                <span className="ld-row__icon"><MonitorUp size={18} strokeWidth={2} aria-hidden="true" /></span>
                <div className={s.bannerText}>
                  <p className="ld-body">{tr('You are sharing your screen')}</p>
                  <p className="ld-meta">{p.cloud ? tr('Everybody in the call sees what is on it, also notifications.') : tr('Everybody in the call sees what is on it, also notifications. It goes instead of your camera.')}</p>
                </div>
                <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" onClick={p.onScreen}>{tr('Stop sharing')}</button>
              </div>
            )}
            {stage && <Stage tile={stage} />}
            <div className={`${s.grid} ${stage ? s.row : ''}`} style={stage ? undefined : ({ '--across': tileColumns(count), '--across-phone': Math.min(3, tileColumns(count)) } as React.CSSProperties)}>
              {p.tiles.map((t) => <Tile key={t.key} tile={t} speaking={t.key === p.speakerKey} small={!!stage} hold={p.onSizes && !t.me ? hold(t.key) : undefined} />)}
            </div>
            <p className={`ld-meta ${s.speakerLine}`}>{speaker ? tr('{name} is speaking', { name: speaker.name }) : '\u00a0'}</p>
            {count === 1 && <p className="ld-meta" style={{ textAlign: 'center', margin: 0 }}>{tr('Only you so far. The others see «Call in progress» in the group and join from there.')}</p>}
            {outputs.length > 1 && p.onOutput && (
              <label className={s.output}>
                <Volume2 size={18} strokeWidth={2} aria-hidden="true" />
                <span className="ld-meta">{tr('Audio output')}</span>
                <select value={p.output ?? outputs[0].id} onChange={(e) => p.onOutput?.(e.target.value)}>
                  {outputs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            )}
            <p className="ld-note"><Lock size={16} strokeWidth={2} aria-hidden="true" />{p.cloud && p.ours ? tr('Through a server of this app, so nobody in the call sees your IP address. Your app encrypts sound and picture before they leave, and only the apps in this call can open them. Leaving does not end the call for the others.') : p.cloud ? tr('Through Cloudflare, so nobody in the call sees your IP address. Your app encrypts sound and picture before they leave, and only the apps in this call can open them. Leaving does not end the call for the others.') : tr('Through the relay, so nobody in the call sees your IP address. Sound and picture are encrypted between each two devices. Leaving does not end the call for the others.')}</p>
          </div>
          <div className={s.bar} role="toolbar" aria-label={tr('Call controls')}>
            <button type="button" className={`${s.key} ${p.mic ? '' : s.keyOff}`} onClick={p.onMic} disabled={p.micDenied} aria-pressed={!p.mic} aria-label={p.mic ? tr('Mute microphone') : tr('Unmute microphone')}>
              {p.mic ? <Mic size={22} strokeWidth={2} aria-hidden="true" /> : <MicOff size={22} strokeWidth={2} aria-hidden="true" />}
            </button>
            <button type="button" className={`${s.key} ${p.cam ? s.keyOff : ''}`} onClick={p.onCam} aria-pressed={p.cam} aria-label={p.cam ? tr('Turn camera off') : tr('Turn camera on')}>
              {p.cam ? <Video size={22} strokeWidth={2} aria-hidden="true" /> : <VideoOff size={22} strokeWidth={2} aria-hidden="true" />}
            </button>
            {p.onScreen && (
              <button type="button" className={`${s.key} ${p.sharing ? s.keyOff : ''}`} onClick={p.onScreen} aria-pressed={!!p.sharing} aria-label={p.sharing ? tr('Stop sharing') : tr('Share screen')}>
                <MonitorUp size={22} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            <button type="button" className={`${s.key} ${s.hang}`} onClick={p.onLeave} aria-label={tr('Leave the call')}>
              <PhoneOff size={22} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Design 168 for a group: the call minimised, over the app, with «Back». */
export function GroupCallMinBar({ groupName, elapsed, onOpen }: { groupName: string; elapsed: number; onOpen: () => void }) {
  const tr = useT();
  return (
    <div className={s.minbar} role="status" data-testid="group-call-minbar">
      <span className="ld-meta">{tr('Group call · {name} · {time}', { name: groupName, time: formatCallDuration(elapsed) })}</span>
      <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" onClick={onOpen}>{tr('Back')}</button>
    </div>
  );
}

/** In the group's chat: a call is going on, and you can join it. Nobody's phone rings. */
export function GroupCallBanner({ count, inIt, busy, onJoin }: { count: number; inIt: boolean; busy?: boolean; onJoin: () => void }) {
  const tr = useT();
  return (
    <div className={`ld-card ${s.banner}`} role="status" data-testid="group-call-banner">
      <span className="ld-row__icon"><Video size={18} strokeWidth={2} aria-hidden="true" /></span>
      <div className={s.bannerText}>
        <p className="ld-body">{inIt ? tr('You are in this call') : tr('Call in progress')}</p>
        <p className="ld-meta">{count === 1 ? tr('1 person') : tr('{count} people', { count })}</p>
      </div>
      <button type="button" className="ld-btn ld-btn--secondary ld-btn--compact" onClick={onJoin} disabled={!!busy && !inIt}>
        {inIt ? tr('Back') : tr('Join')}
      </button>
    </div>
  );
}
