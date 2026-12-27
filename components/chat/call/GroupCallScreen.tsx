'use client';
/**
 * Group call (designs 163 on a phone and 172 on a computer), wave 105. Presentational: the call runs
 * in lib/calls/group-call-session.ts and GroupCallHost hands its view here.
 *
 * From the boards: the group's name, how many people and the time, a 2 × 2 mosaic, who speaks with
 * an ink outline and the word («Pablo is speaking»), a microphone that is off as icon and word, and
 * the keys at the bottom. Not from the boards: «Add people» (there is no inviting to a call), the
 * loudspeaker key (a web page cannot choose the phone's loudspeaker), «Share screen» and «People» on
 * a computer (not in group calls yet). The number of people comes from the call, never from the group.
 */
import React, { useEffect, useRef } from 'react';
import { AlertTriangle, ChevronDown, Clock, Lock, Mic, MicOff, PhoneOff, Video, VideoOff, WifiOff } from 'lucide-react';
import s from './GroupCall.module.css';
import { formatCallDuration } from '@/lib/calls/format';
import { tileColumns } from '@/lib/calls/group-call';
import type { GroupCallEnd, GroupCallLink } from '@/lib/calls/group-call-session';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { useT } from '@/lib/i18n/client';

export interface GroupCallTile {
  key: string;
  name: string;
  address: string | null;
  me: boolean;
  stream: MediaStream | null;
  mic: boolean | null;
  cam: boolean | null;
  link: GroupCallLink;
}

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
  !!t.stream && t.cam === true && t.stream.getVideoTracks().some((v) => v.readyState === 'live' && v.enabled);

function Tile({ tile, speaking }: { tile: GroupCallTile; speaking: boolean }) {
  const tr = useT();
  const video = showsVideo(tile);
  return (
    <div className={`${s.tile} ${speaking ? s.speaking : ''} ${video ? s.overVideo : ''}`} data-testid="group-call-tile" data-speaking={speaking ? 'true' : undefined}>
      {video && tile.stream ? <StreamVideo stream={tile.stream} mirror={tile.me} /> : <UserAvatar address={tile.address} size={64} isMe={tile.me} />}
      <span className={s.label}>
        <span className={s.name}>
          {speaking ? tr('{name} · speaking', { name: tile.name }) : tile.name}
        </span>
        {tile.mic === false && (
          <span className="ld-status ld-status--muted"><MicOff size={14} strokeWidth={2} aria-hidden="true" />{tr('Microphone off')}</span>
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
            <div className={s.grid} style={{ gridTemplateColumns: `repeat(${tileColumns(count)}, minmax(0, 1fr))` }}>
              {p.tiles.map((t) => <Tile key={t.key} tile={t} speaking={t.key === p.speakerKey} />)}
            </div>
            <p className={`ld-meta ${s.speakerLine}`}>{speaker ? tr('{name} is speaking', { name: speaker.name }) : '\u00a0'}</p>
            {count === 1 && <p className="ld-meta" style={{ textAlign: 'center', margin: 0 }}>{tr('Only you so far. The others see «Call in progress» in the group and join from there.')}</p>}
            <p className="ld-note"><Lock size={16} strokeWidth={2} aria-hidden="true" />{tr('Through the relay, so nobody in the call sees your IP address. Sound and picture are encrypted between each two devices. Leaving does not end the call for the others.')}</p>
          </div>
          <div className={s.bar} role="toolbar" aria-label={tr('Call controls')}>
            <button type="button" className={`${s.key} ${p.mic ? '' : s.keyOff}`} onClick={p.onMic} disabled={p.micDenied} aria-pressed={!p.mic} aria-label={p.mic ? tr('Mute microphone') : tr('Unmute microphone')}>
              {p.mic ? <Mic size={22} strokeWidth={2} aria-hidden="true" /> : <MicOff size={22} strokeWidth={2} aria-hidden="true" />}
            </button>
            <button type="button" className={`${s.key} ${p.cam ? s.keyOff : ''}`} onClick={p.onCam} aria-pressed={p.cam} aria-label={p.cam ? tr('Turn camera off') : tr('Turn camera on')}>
              {p.cam ? <Video size={22} strokeWidth={2} aria-hidden="true" /> : <VideoOff size={22} strokeWidth={2} aria-hidden="true" />}
            </button>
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
