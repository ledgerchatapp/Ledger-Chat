'use client';
/**
 * The group call of this device (designs 163, 172 and the minimised bar of 168), wave 105. Mounted
 * once by LedgerChatV2, outside the conversation, so the call goes on while you read another chat.
 * It holds one GroupCallSession (lib/calls/group-call-session.ts), hands it the signals heard in its
 * group (lib/calls/group-call-bus.ts), plays the others' sound, and works out who is speaking.
 *
 * Nobody's phone rings: the others see «Call in progress · Join» in the group (GroupCallLine). Whoever has Ledger Chat closed
 * gets one alert when a call begins (lib/push/wake, decision E-05), with the name of the group only if their device may say it.
 */
import { createPortal } from 'react-dom';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import { GroupCallBanner, GroupCallMinBar, GroupCallScreen, stageOf, type AudioOutput, type GroupCallTile } from './GroupCallScreen';
import { GroupCallSession, type GroupCallView } from '@/lib/calls/group-call-session';
import { callAdaptOn } from '@/lib/calls/adapt';
import { recoverMicrophone, watchMuted } from '@/lib/calls/devices';
import type { Want } from '@/lib/calls/group-send';
import { BUDGET, shareOut } from '@/lib/calls/sfu/layers';
import { callSfuOn, cloudParts } from '@/lib/calls/sfu/media';
import { onNetworkChange } from '@/lib/calls/network';
import { wakeAfter } from '@/lib/push/wake/theirs';
import { pickSpeaker, type GroupCallMedia, type Speaker } from '@/lib/calls/group-call';
import { groupCallsVersion, localGroupCall, ongoingGroupCall, onGroupCallSignal, setLocalGroupCall, watchGroupCalls } from '@/lib/calls/group-call-bus';
import { postToGroup, readCallMembers, readRecentCallSignals, relayServersFor, type GroupCallMember } from '@/lib/calls/group-call-client';
import { useT } from '@/lib/i18n/client';

type Client = Parameters<typeof readCallMembers>[0];

export interface GroupCallHostHandle {
  /** Starts a call in this group, or joins the one going on there. */
  start: (groupId: string, media: GroupCallMedia) => void;
  /** Whether this device is in a group call (one call at a time). */
  inCall: () => boolean;
  /** Leaves it: you answered a call from one person. */
  leave: () => void;
}

interface Props {
  client: Client | null;
  /** Your wallet address, for the relay credentials. */
  address: string | null;
  groupNameOf: (groupId: string) => string;
  nameOf: (address: string) => string;
  /** A call between two people is on (LedgerChatV2): one call at a time. */
  isBusy: () => boolean;
  notify: (text: string) => void;
  /** False on another page of the app: the chat is there and not shown (components/chat/surface/ChatKeepAlive.tsx). */
  visible?: boolean;
  onRequestVisible?: () => void;
}

const SPEAKER_EVERY_MS = 250;
/** Inferred, so the type is right with TypeScript 5.5 (not generic) and 5.7+ (Float32Array<ArrayBuffer>). */
const floatBuf = (n: number) => new Float32Array(n);

/**
 * The loudness (RMS, 0 to 1) of each stream's sound, sampled by one AudioContext. `said`: of who says it themselves, in a
 * call through the server; `mine` hands on how loud I am.
 */
function useSpeaker(streams: Record<string, MediaStream | null>, me: string, said: () => Record<string, number>, mine: (level: number) => void): string | null {
  const [speaker, setSpeaker] = useState<Speaker>({ key: null, since: 0 });
  const ids = Object.entries(streams).map(([k, st]) => `${k}=${st?.id ?? ''}:${st?.getAudioTracks().length ?? 0}`).join('|');
  const streamsRef = useRef(streams);
  streamsRef.current = streams;
  const others = useRef({ me, said, mine });
  others.current = { me, said, mine };
  useEffect(() => {
    const AC: typeof AudioContext | undefined = typeof window !== 'undefined'
      ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
    if (!AC) return;
    let ctx: AudioContext;
    try { ctx = new AC(); } catch { return; }
    const meters: Record<string, { node: AnalyserNode; buf: ReturnType<typeof floatBuf> }> = {};
    for (const [k, st] of Object.entries(streamsRef.current)) {
      if (!st || !st.getAudioTracks().length) continue;
      try {
        const node = ctx.createAnalyser();
        node.fftSize = 512;
        ctx.createMediaStreamSource(st).connect(node);
        meters[k] = { node, buf: floatBuf(node.fftSize) };
      } catch { /* a stream without sound yet */ }
    }
    let prev: Speaker = { key: null, since: 0 };
    const t = setInterval(() => {
      const levels: Record<string, number> = {};
      for (const [k, m] of Object.entries(meters)) {
        const track = streamsRef.current[k]?.getAudioTracks()[0];
        if (!track || !track.enabled) continue;
        m.node.getFloatTimeDomainData(m.buf);
        let sum = 0;
        for (let i = 0; i < m.buf.length; i++) sum += m.buf[i] * m.buf[i];
        levels[k] = Math.sqrt(sum / m.buf.length);
      }
      others.current.mine(levels[others.current.me] ?? 0);
      const next = pickSpeaker({ ...levels, ...others.current.said() }, prev, Date.now());
      if (next.key !== prev.key) setSpeaker(next);
      prev = next;
    }, SPEAKER_EVERY_MS);
    return () => { clearInterval(t); void ctx.close().catch(() => {}); };
  }, [ids]);
  return speaker.key;
}

type SinkAudio = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
/** Only computers let a page choose where the sound goes; on a phone the system does, also to a Bluetooth headset. */
const canPickOutput = () => typeof HTMLMediaElement !== 'undefined' && typeof (HTMLMediaElement.prototype as SinkAudio).setSinkId === 'function';

/** Where the sound can go now. Read again when a headset comes or goes; if the chosen one goes, back to the usual. */
function useOutputs(on: boolean): { outputs: AudioOutput[]; output: string; choose: (id: string) => void } {
  const tr = useT();
  const [outputs, setOutputs] = useState<AudioOutput[]>([]);
  const [output, choose] = useState('default');
  useEffect(() => {
    const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!on || !canPickOutput() || !media?.enumerateDevices) return;
    let gone = false;
    const read = async () => {
      try {
        const list = (await media.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId);
        if (gone) return;
        setOutputs(list.map((d, i) => ({ id: d.deviceId, label: d.label || `${tr('Audio output')} ${i + 1}` })));
        choose((id) => (id === 'default' || list.some((d) => d.deviceId === id) ? id : 'default'));
      } catch { /* no list: the usual output stays */ }
    };
    void read();
    media.addEventListener?.('devicechange', read);
    return () => { gone = true; media.removeEventListener?.('devicechange', read); };
  }, [on, tr]);
  return { outputs, output, choose };
}

/** Whether somebody is looking at the page. With it hidden nobody has to send their picture. */
const watchSeen = (f: () => void) => { document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); };
const useSeen = (): boolean => useSyncExternalStore(watchSeen, () => document.visibilityState !== 'hidden', () => true);

/** What to say when the screen could not be shared; null when the person closed the picker, which needs no words. */
export function screenShareSays(e: unknown): string | null {
  const { name = '', message = '' } = (e ?? {}) as { name?: string; message?: string };
  if (name === 'NotAllowedError' && /system/i.test(message)) return 'Your computer is not letting this browser share the screen. On a Mac: System Settings, Privacy & Security, Screen & System Audio Recording, then turn on your browser and reopen it.';
  if (name === 'NotAllowedError' || name === 'AbortError') return null;
  if (name === 'NotReadableError') return 'The screen could not be captured. Close other apps that are recording the screen, then try again.';
  if (name === 'InvalidAccessError' || name === 'InvalidStateError') return 'Tap Share screen again: the browser needs it to come straight from a tap.';
  return 'Could not share your screen. Please try again.';
}

/** The others' sound: one audio element each, playing whether the screen is open or minimised. */
function RemoteAudio({ stream, output }: { stream: MediaStream; output: string }) {
  const ref = useRef<SinkAudio | null>(null);
  useEffect(() => { void ref.current?.setSinkId?.(output === 'default' ? '' : output).catch(() => {}); }, [output, stream]);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    if (a.srcObject !== stream) a.srcObject = stream;
    void a.play?.().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

export const GroupCallHost = forwardRef<GroupCallHostHandle, Props>(function GroupCallHost(p, ref) {
  const tr = useT();
  const session = useRef<GroupCallSession | null>(null);
  /** The group of the call, set when it starts: its signals are heard from that moment. */
  const callGroup = useRef<string | null>(null);
  const [view, setView] = useState<GroupCallView | null>(null);
  const [minimised, setMinimised] = useState(false);
  const [members, setMembers] = useState<GroupCallMember[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const props = useRef(p);
  props.current = p;
  /** The person is on another page of the app: the call goes on, and its bar is all there is of it. */
  const away = p.visible === false;

  const close = useCallback(() => {
    session.current = null;
    callGroup.current = null;
    setView(null);
    setMinimised(false);
    setLocalGroupCall(null);
  }, []);

  useImperativeHandle(ref, () => ({
    start(groupId, media) {
      const { client, address } = props.current;
      const live = session.current;
      if (live && !live.ended) {
        if (view?.groupId === groupId.toLowerCase()) setMinimised(false);
        else props.current.notify(tr('You are already in a call.'));
        return;
      }
      if (props.current.isBusy()) { props.current.notify(tr('You are already in a call.')); return; }
      if (!client || !address || !(client as { inboxId?: string }).inboxId) return;
      const gid = groupId.toLowerCase();
      const going = ongoingGroupCall(gid);
      const s = new GroupCallSession({
        groupId: gid,
        selfInbox: String((client as { inboxId?: string }).inboxId),
        post: postToGroup(client, gid),
        readMembers: async () => {
          const list = await readCallMembers(client, gid);
          if (list) setMembers(list);
          return list ? list.map((m) => m.inbox) : null;
        },
        iceServers: relayServersFor(address),
        getMedia: (c) => navigator.mediaDevices.getUserMedia(c),
        // The plainest request every browser takes; Safari refuses some shapes of it.
        getScreen: typeof navigator.mediaDevices?.getDisplayMedia === 'function' ? () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }) : undefined,
        recoverMic: (o) => recoverMicrophone({ media: navigator.mediaDevices, noiseSuppression: () => true, ...o }),
        watchMic: watchMuted,
        adapt: callAdaptOn(address),
        cloud: callSfuOn(address) ? cloudParts : undefined,
        makeConnection: (config) => new RTCPeerConnection(config),
        onChange: (v) => { if (session.current === s) setView(v); },
      }, media, going?.call);
      session.current = s;
      callGroup.current = gid;
      setMinimised(false);
      setLocalGroupCall(gid);
      void readCallMembers(client, gid).then((list) => { if (list) setMembers(list); });
      void Promise.resolve(s.start()).then(() => { if (!going && !s.ended) void wakeAfter(client as { inboxId?: string }, gid, null, true); }).catch(() => undefined);
    },
    inCall: () => !!session.current && !session.current.ended,
    leave: () => { void session.current?.leave(); },
  }), [tr, view?.groupId]);

  // The chat closed, or this account went out of it: the call ends here. Without this the microphone
  // would go on, with no screen left to turn it off.
  const account = useRef(p.address);
  useEffect(() => {
    const before = account.current;
    if (p.address) account.current = p.address;
    const another = !!p.address && !!before && before.toLowerCase() !== p.address.toLowerCase();
    if (another || (!p.address && !p.client)) void session.current?.leave();
  }, [p.address, p.client]);
  useEffect(() => () => {
    void session.current?.leave();
    session.current = null;
    callGroup.current = null;
    setLocalGroupCall(null);
  }, []);

  // The signals of this call's group, live.
  useEffect(() => onGroupCallSignal((gid, sig) => {
    const s = session.current;
    if (s && !s.ended && callGroup.current === gid) s.hear(sig);
  }), []);

  // Leaving on purpose ends here; any other end stays on screen until it is read.
  useEffect(() => { if (view?.phase === 'ended' && view.end === 'left') close(); }, [view?.phase, view?.end, close]);

  // The clock while in a call; this device's network coming back; the page going away.
  const inCall = view?.phase === 'in';
  // Ended while on another page: nothing is left there to read or to close.
  useEffect(() => { if (away && view?.phase === 'ended') close(); }, [away, view?.phase, close]);
  useEffect(() => {
    if (!inCall) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    const online = () => { void session.current?.rejoin(); };
    const goes = () => { void session.current?.leave(); };
    const stopWatching = onNetworkChange(() => session.current?.moved());
    window.addEventListener('online', online);
    window.addEventListener('pagehide', goes);
    return () => { clearInterval(t); stopWatching(); window.removeEventListener('online', online); window.removeEventListener('pagehide', goes); };
  }, [inCall]);

  const streams: Record<string, MediaStream | null> = {};
  if (view) {
    streams[view.me.key] = view.me.mic ? view.me.stream : null;
    for (const peer of view.peers) if (peer.level === undefined) streams[peer.key] = peer.stream;
  }
  const speakerKey = useSpeaker(inCall ? streams : {}, view?.me.key ?? '', () => session.current?.levels ?? {}, (n) => session.current?.loud(n));
  const { outputs, output, choose } = useOutputs(!!inCall);

  // What this screen shows of each person, so that nobody sends more: nothing while it is closed or hidden, and small
  // under a shared screen. Through the server, each one in the size they are drawn (useTileSizes).
  const seen = useSeen();
  const looking = seen && !minimised && !away;
  const onStage = view ? stageOf(view.peers.map((x) => ({ ...x, name: '', address: null, me: false })), true)?.key ?? null : null;
  const peerKeys = view?.peers.map((x) => (x.level === undefined ? x.key : `${x.key}!`)).join(' ') ?? '';
  const [sizes, setSizes] = useState<Record<string, number>>({});
  useEffect(() => {
    const wants: Record<string, Want> = {}; const through: string[] = [];
    for (const k of peerKeys.split(' ')) if (k.endsWith('!')) through.push(k.slice(0, -1)); else if (k) wants[k] = !looking ? 'none' : !onStage || k === onStage ? 'big' : 'small';
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    // Not measured yet: small, which arrives at once, and right after in its size.
    const share = shareOut(through.map((key) => ({ key, lines: looking ? sizes[key] ?? 1 : 0, speaking: key === speakerKey })), phone ? BUDGET.phone : BUDGET.computer);
    session.current?.look({ ...wants, ...share }, looking && onStage ? { [onStage]: 'big' } : {});
  }, [looking, onStage, peerKeys, sizes, speakerKey]);

  if (!view) return null;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  const share = () => {
    void session.current?.setScreen(!view.me.screen).then((e) => {
      const words = e ? screenShareSays(e) : null;
      if (words) props.current.notify(tr(words));
    });
  };
  const addressOf = (inbox: string) => members.find((m) => m.inbox === inbox)?.address ?? null;
  const tiles: GroupCallTile[] = [
    ...view.peers.map((peer) => {
      const address = addressOf(peer.inbox);
      return { key: peer.key, name: address ? p.nameOf(address) : tr('Member'), address, me: false, stream: peer.stream, mic: peer.mic, cam: peer.cam, link: peer.link, screen: peer.screen, screenAt: peer.screenAt, held: peer.held, screenStream: peer.screenStream };
    }),
    { key: view.me.key, name: tr('You'), address: p.address, me: true, stream: view.me.stream, mic: view.me.mic, cam: view.me.cam, link: 'connected' as const },
  ];
  const elapsed = Math.max(0, Math.floor((now - view.joinedAt) / 1000));
  const groupName = p.groupNameOf(view.groupId);
  const s = session.current;
  return (
    <>
      {view.peers.map((peer) => { const sound = peer.sound === undefined ? peer.stream : peer.sound; return sound ? <RemoteAudio key={`${peer.key}:${sound.id}`} stream={sound} output={output} /> : null; })}
      {away ? (
        inCall && typeof document !== 'undefined' ? createPortal(<GroupCallMinBar groupName={groupName} elapsed={elapsed} onOpen={() => { setMinimised(false); p.onRequestVisible?.(); }} />, document.body) : null
      ) : minimised && inCall ? (
        <GroupCallMinBar groupName={groupName} elapsed={elapsed} onOpen={() => setMinimised(false)} />
      ) : (
        <GroupCallScreen
          groupName={groupName}
          elapsed={elapsed}
          tiles={tiles}
          speakerKey={speakerKey}
          mic={view.me.mic}
          cam={view.me.cam}
          micDenied={view.me.micDenied}
          camDenied={view.me.camDenied}
          end={view.phase === 'ended' ? view.end : null}
          sharing={view.me.screen}
          micLost={view.me.micLost}
          outputs={outputs}
          output={output}
          onOutput={choose}
          cloud={view.cloud}
          ours={view.ours}
          onSizes={view.cloud ? setSizes : undefined}
          onScreen={canShare ? share : undefined}
          onMic={() => s?.setMic(!view.me.mic)}
          onCam={() => { void s?.setCam(!view.me.cam); }}
          onLeave={() => { void s?.leave(); }}
          onMinimize={() => setMinimised(true)}
          onClose={close}
        />
      )}
    </>
  );
});

/**
 * In a group's chat: «Call in progress · Join» while a call is going on there, from the signals
 * heard live and, when the chat opens, from the last few minutes of its posts on this device.
 */
export function GroupCallLine({ client, groupId, busy, onJoin }: { client: Client | null; groupId: string; busy?: boolean; onJoin: () => void }) {
  useSyncExternalStore(watchGroupCalls, groupCallsVersion, groupCallsVersion);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (client) void readRecentCallSignals(client, groupId);
    const t = setInterval(() => setTick((n) => n + 1), 30_000); // a call nobody beats for goes away
    return () => clearInterval(t);
  }, [client, groupId]);
  const going = ongoingGroupCall(groupId);
  const inIt = localGroupCall() === groupId.toLowerCase();
  if (!going && !inIt) return null;
  return <GroupCallBanner count={going?.people.length ?? 1} inIt={inIt} busy={busy} onJoin={onJoin} />;
}
