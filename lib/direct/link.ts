/**
 * lib/direct/link.ts: a link between two devices of the same network, with no server and no internet (docs/protocol/DIRECT_SPEC.md):
 * messages, voice and video. It works in any browser with WebRTC, on an iPhone and on a computer too, where a web page cannot use
 * Bluetooth to reach another web page.
 *
 * Both devices do the same thing: they show a code and look for the other one's. Whoever reads an offer first shows an answer, and
 * whoever reads the answer to its own offer opens the link. If both answered at once, the offer with the higher number stays.
 * Each code has the fingerprint of the key of its device, and WebRTC refuses any other: so who is at the other end is the device
 * whose screen was read, and nobody in between.
 */
import { fromSdp, read, toSdp, write, type Kind } from './code';

/** `away`: nothing has been heard from the other device for some 20 seconds. It comes back by itself when it is there again. */
export type LinkState = 'new' | 'showing' | 'answered' | 'open' | 'weak' | 'away' | 'lost' | 'left';
export type Seen = 'not-ours' | 'mine' | 'other' | 'same' | 'answered' | 'opening';
export interface DirectMessage { id: string; mine: boolean; text: string; at: number; arrived: boolean }
export type CallPhase = 'none' | 'calling' | 'called' | 'on';
export interface Call { phase: CallPhase; video: boolean; muted: boolean; camera: boolean; front: boolean; theirCamera: boolean; since: number; mine: MediaStream | null;
  /** Apart: a player with a picture that has not come yet would keep the voice waiting too. */
  voice: MediaStream | null; picture: MediaStream | null }
/**
 * `apart`: both codes were read and nothing is heard from the other device. Nearly always they are not on the same Wi-Fi: a phone on its
 * mobile data often has a private address too, so its code is as good as any, and until 28 Dec 2026 the screen went on asking for the code.
 * `other`: the messages there were are gone, because who is at the other end now is not who they were with. */
export interface DirectView { state: LinkState; code: string | null; messages: DirectMessage[]; call: Call; other?: boolean; apart?: boolean }

export const MAX_TEXT = 4000;
const GATHER_MS = 3000, KEPT = 500;
/** What is listened to in ten seconds, at most. Nobody writes that much: the rest is a program. */
const HEARD_MAX = 400, HEARD_MS = 10_000;
/** On the same Wi-Fi they hear each other in some two seconds, with the slowest that has been measured. */
const UNHEARD_MS = 8_000;
const QUIET: Call = { phase: 'none', video: false, muted: false, camera: false, front: true, theirCamera: false, since: 0, mine: null, voice: null, picture: null };
const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');

type Wire =
  | { t: 'm'; id: string; text: string; at: number } | { t: 'a'; id: string } | { t: 'bye' }
  | { t: 'ring'; video: boolean } | { t: 'take' } | { t: 'end' } | { t: 'cam'; on: boolean }
  | { t: 'sdp'; type: 'offer' | 'answer'; sdp: string };

/** What the other side says is taken only in the shapes above. */
export function readWire(data: unknown): Wire | null {
  if (typeof data !== 'string' || data.length > 100_000) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(data) as Record<string, unknown>; } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  const id = typeof m.id === 'string' && /^[0-9a-f]{16}$/.test(m.id) ? m.id : null;
  switch (m.t) {
    case 'm': return id && typeof m.text === 'string' && m.text.trim() && m.text.length <= MAX_TEXT && typeof m.at === 'number' && Number.isFinite(m.at) ? { t: 'm', id, text: m.text, at: m.at } : null;
    case 'a': return id ? { t: 'a', id } : null;
    case 'ring': return { t: 'ring', video: m.video === true };
    case 'cam': return { t: 'cam', on: m.on === true };
    case 'take': case 'end': case 'bye': return { t: m.t };
    case 'sdp': return (m.type === 'offer' || m.type === 'answer') && typeof m.sdp === 'string' ? { t: 'sdp', type: m.type, sdp: m.sdp } : null;
    default: return null;
  }
}

/**
 * A description that arrives by the link, for a call. It can only be of the same device, and it takes this one nowhere: the call goes by
 * the connection there already is, so the places it names are not needed. Null: it is not that.
 */
export function sameDevice(sdp: string, print: string): string | null {
  const prints = [...sdp.matchAll(/^a=fingerprint:(.*)$/gim)].map((m) => m[1].trim().toLowerCase());
  const ours = `sha-256 ${print.match(/../g)?.join(':')}`;
  if (!prints.length || prints.some((p) => p !== ours)) return null;
  return sdp.split(/\r?\n/).filter((l) => !/^a=(?:candidate|remote-candidates|end-of-candidates)\b/i.test(l)).join('\r\n');
}

interface End { pc: RTCPeerConnection; line: RTCDataChannel }

export class DirectLink {
  view: DirectView = { state: 'new', code: null, messages: [], call: QUIET };
  private readonly listeners = new Set<() => void>();
  private certificate: RTCCertificate | null = null;
  private offer: (End & { id: string }) | null = null;
  private answer: (End & { id: string; print: string }) | null = null;
  private live: End | null = null;
  /** The one that made the offer: only that one changes the connection later, so the two never do it at once. */
  private first = false;
  private lanes: { audio: RTCRtpTransceiver; video: RTCRtpTransceiver } | null = null;
  private work: Promise<unknown> = Promise.resolve();
  private over = false;
  /** Whose key is at the other end now, and whose the messages on the screen are. */
  private theirs = '';
  private withWhom = '';
  private heardNow = 0;
  private heardSince = 0;
  private unheard: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly media: (c: MediaStreamConstraints) => Promise<MediaStream> = (c) => navigator.mediaDevices.getUserMedia(c)) {}

  onChange(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private set(v: Partial<DirectView>): void { this.view = { ...this.view, ...v }; for (const f of [...this.listeners]) f(); }
  private setCall(c: Partial<Call>): void { this.set({ call: { ...this.view.call, ...c } }); }
  /** One thing at a time: a camera reads the same code many times in a second. */
  private turn<T>(run: () => Promise<T>): Promise<T> { const r = this.work.then(run, run); this.work = r.catch(() => undefined); return r; }

  // ── opening ────────────────────────────────────────────────────────────────

  /** The code to show. With the camera already on, the browser says where it is on the network; without it, it gives a hidden name. */
  begin(): Promise<void> {
    return this.turn(async () => {
      this.drop();
      this.over = false;
      // One key for as long as the page is open: that is how the same device is recognised, in its offer, in its answer and the next time.
      this.certificate ??= await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' } as EcKeyGenParams);
      const id = newId(), end = this.make();
      this.offer = { ...end, id };
      await end.pc.setLocalDescription(await end.pc.createOffer());
      this.set({ state: 'showing', apart: false, code: await this.describe('offer', id, end.pc) });
    });
  }
  private make(): End {
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle', ...(this.certificate ? { certificates: [this.certificate] } : {}) });
    const line = pc.createDataChannel('direct', { negotiated: true, id: 0 });
    const end = { pc, line };
    line.onopen = () => this.opened(end);
    line.onmessage = (e) => { if (this.live === end) this.heard(e.data); };
    line.onclose = () => { if (this.live === end) this.ended('lost'); };
    pc.onconnectionstatechange = () => {
      if (this.live !== end) return;
      if (pc.connectionState === 'connected' && (this.view.state === 'weak' || this.view.state === 'away')) this.back();
      else if (pc.connectionState === 'disconnected' && this.view.state === 'open') this.set({ state: 'weak' });
      // Not the end: a phone that was locked, or somebody who went out of reach and comes back, picks it up where it was. Closing it
      // here was throwing that away (28 Dec 2026). The call does end: nobody waits for it in front of a still picture.
      else if (pc.connectionState === 'failed' && !this.over) { this.stopCall(); this.set({ state: 'away' }); }
    };
    return end;
  }
  private async describe(kind: Kind, id: string, pc: RTCPeerConnection): Promise<string> {
    if (pc.iceGatheringState !== 'complete') await new Promise<void>((done) => {
      const t = setTimeout(done, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
    return write(fromSdp(kind, id, pc.localDescription?.sdp ?? ''));
  }

  /** Something the camera read. It may change the code to show, or open the link. */
  saw(text: string): Promise<Seen> {
    return this.turn(async () => {
      const c = read(text);
      if (!c) return 'not-ours';
      if (this.live || !this.offer) return 'same';
      if (c.kind === 'offer') {
        if (c.id === this.offer.id) return 'mine';
        if (this.answer?.id === c.id) return 'same';
        const end = this.make();
        try {
          await end.pc.setRemoteDescription({ type: 'offer', sdp: toSdp(c) });
          await end.pc.setLocalDescription(await end.pc.createAnswer());
          const code = await this.describe('answer', c.id, end.pc);
          // They started again: the answer to the old code is of no use.
          this.answer?.pc.close();
          this.answer = { ...end, id: c.id, print: c.print };
          this.set({ state: 'answered', code });
        } catch (e) { end.pc.close(); throw e; }
        return 'answered';
      }
      if (c.id !== this.offer.id) return 'other';
      // Both read each other and both answered: the higher number stays, and the other device decides the same.
      if (this.answer && this.answer.print === c.print && this.offer.id < this.answer.id) return 'same';
      if (this.offer.pc.signalingState !== 'have-local-offer') return 'same';
      this.theirs = c.print;
      await this.offer.pc.setRemoteDescription({ type: 'answer', sdp: toSdp(c) });
      clearTimeout(this.unheard);
      this.unheard = setTimeout(() => { if (!this.live && !this.over) this.set({ apart: true }); }, UNHEARD_MS);
      return 'opening';
    });
  }

  private opened(end: End): void {
    if (this.live || this.over) return;
    this.live = end;
    clearTimeout(this.unheard);
    this.first = this.offer?.pc === end.pc;
    if (this.answer?.pc === end.pc) this.theirs = this.answer.print;
    if (this.offer && this.offer.pc !== end.pc) this.offer.pc.close();
    if (this.answer && this.answer.pc !== end.pc) this.answer.pc.close();
    this.offer = null; this.answer = null;
    // Another device: what was said with the first one is not for this one to read, nor what was left to say to them.
    const other = this.withWhom !== this.theirs;
    this.set(other ? { messages: [], other: this.view.messages.length > 0 } : { other: false });
    this.withWhom = this.theirs;
    this.set({ state: 'open', code: null, apart: false });
    // Written while there was no link.
    for (const m of this.view.messages) if (m.mine && !m.arrived) this.say({ t: 'm', id: m.id, text: m.text, at: m.at });
  }

  private back(): void {
    this.set({ state: 'open' });
    // Here the call ended when the signal did, and there it may be going on.
    if (this.view.call.phase === 'none') this.say({ t: 'end' });
  }

  // ── messages ───────────────────────────────────────────────────────────────

  private say(m: Wire): boolean {
    if (this.live?.line.readyState !== 'open') return false;
    try { this.live.line.send(JSON.stringify(m)); return true; } catch { return false; }
  }
  /** Kept on the screen until it arrives. When the link is opened again it goes by itself. */
  write(text: string): boolean {
    const t = text.trim();
    if (!t || t.length > MAX_TEXT) return false;
    const m: DirectMessage = { id: newId(), mine: true, text: t, at: Date.now(), arrived: false };
    this.set({ messages: [...this.view.messages, m].slice(-KEPT) });
    this.say({ t: 'm', id: m.id, text: m.text, at: m.at });
    return true;
  }
  private heard(data: unknown): void {
    if (Date.now() - this.heardSince > HEARD_MS) { this.heardSince = Date.now(); this.heardNow = 0; }
    if (++this.heardNow > HEARD_MAX) return;
    const m = readWire(data);
    if (!m) return;
    if (m.t === 'm') {
      this.say({ t: 'a', id: m.id });
      // The order is the one they arrive in, and the hour is this device's: the other clock may be wrong.
      if (!this.view.messages.some((x) => x.id === m.id && !x.mine)) this.set({ messages: [...this.view.messages, { id: m.id, mine: false, text: m.text, at: Date.now(), arrived: true }].slice(-KEPT) });
    } else if (m.t === 'a') this.set({ messages: this.view.messages.map((x) => (x.id === m.id && x.mine ? { ...x, arrived: true } : x)) });
    else if (m.t === 'bye') this.ended('left');
    else if (m.t === 'ring') this.rung(m.video);
    else if (m.t === 'take') { if (this.view.call.phase === 'calling') void this.connect(); }
    else if (m.t === 'end') this.stopCall();
    else if (m.t === 'cam') { if (this.view.call.phase !== 'none') this.setCall({ theirCamera: m.on }); }
    else void this.turn(() => this.agree(m)).catch(() => this.hangUp());
  }

  // ── calls ──────────────────────────────────────────────────────────────────

  private open(video: boolean, front = true): Promise<MediaStream> {
    return this.media({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: front ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } : false });
  }
  private front = true;

  /** Calls. The microphone and the camera are asked for now, and nothing of them leaves until the other person says yes. */
  async ring(video: boolean): Promise<void> {
    if (this.view.call.phase !== 'none' || this.view.state !== 'open') return;
    this.setCall({ ...QUIET, phase: 'calling', video, camera: video });
    try { await this.take_(video); } catch (e) { this.stopCall(); throw e; }
    // Hung up, or called by them, while the browser was asking.
    if ((this.view.call.phase as CallPhase) === 'calling' && !this.say({ t: 'ring', video })) this.stopCall();
  }
  private async take_(video: boolean): Promise<void> {
    this.front = true;
    const mine = await this.open(video);
    if (this.view.call.phase === 'none') { mine.getTracks().forEach((t) => t.stop()); return; }
    this.setCall({ mine, camera: mine.getVideoTracks().length > 0 });
  }
  private rung(video: boolean): void {
    const c = this.view.call;
    // Both called at once: that is a yes from both.
    if (c.phase === 'calling' && c.mine) { this.say({ t: 'take' }); void this.connect(); return; }
    if (c.phase === 'none') this.setCall({ ...QUIET, phase: 'called', video, theirCamera: video });
  }
  /** Says yes. `video` false answers a video call with the voice only. */
  async accept(video = this.view.call.video): Promise<void> {
    if (this.view.call.phase !== 'called') return;
    try { await this.take_(video); } catch (e) { this.hangUp(); throw e; }
    if ((this.view.call.phase as CallPhase) !== 'called') return;
    this.say({ t: 'take' });
    await this.connect();
  }
  private async connect(): Promise<void> {
    if (!this.live || this.view.call.phase === 'on') return;
    const mine = this.view.call.mine;
    this.setCall({ phase: 'on', since: Date.now(), theirCamera: this.view.call.video });
    this.say({ t: 'cam', on: this.view.call.camera });
    await this.turn(async () => {
      const pc = this.live?.pc;
      if (!pc || this.view.call.phase !== 'on') return;
      if (this.lanes) { await this.lend(mine); this.receive(); return; }
      if (!this.first) return; // the other one makes the lanes, and this one fills them in agree()
      const add = (kind: 'audio' | 'video') => pc.addTransceiver(kind, { direction: 'sendrecv' });
      this.lanes = { audio: add('audio'), video: add('video') };
      await this.lend(mine);
      await pc.setLocalDescription(await pc.createOffer());
      this.say({ t: 'sdp', type: 'offer', sdp: pc.localDescription!.sdp });
    }).catch(() => this.hangUp());
  }
  private async agree(m: { type: 'offer' | 'answer'; sdp: string }): Promise<void> {
    const pc = this.live?.pc;
    if (!pc || (m.type === 'offer') === this.first) return;
    const sdp = sameDevice(m.sdp, this.theirs);
    if (!sdp) throw new Error('direct: another device');
    await pc.setRemoteDescription({ type: m.type, sdp });
    if (m.type === 'offer') {
      const lane = (kind: string) => pc.getTransceivers().find((t) => t.receiver.track.kind === kind);
      const audio = lane('audio'), video = lane('video');
      if (!audio || !video) throw new Error('direct: not a call');
      audio.direction = 'sendrecv'; video.direction = 'sendrecv';
      this.lanes = { audio, video };
      await this.lend(this.view.call.phase === 'on' ? this.view.call.mine : null);
      await pc.setLocalDescription(await pc.createAnswer());
      this.say({ t: 'sdp', type: 'answer', sdp: pc.localDescription!.sdp });
    }
    this.receive();
  }
  private receive(): void { if (this.lanes && this.view.call.phase === 'on') this.setCall({ voice: new MediaStream([this.lanes.audio.receiver.track]), picture: new MediaStream([this.lanes.video.receiver.track]) }); }
  /** Puts this device's voice and picture in the lanes, or takes them out: the connection does not change for it. */
  private async lend(s: MediaStream | null): Promise<void> {
    if (!this.lanes) return;
    await this.lanes.audio.sender.replaceTrack(s?.getAudioTracks()[0] ?? null);
    await this.lanes.video.sender.replaceTrack(s?.getVideoTracks()[0] ?? null);
  }

  mute(yes: boolean): void { this.view.call.mine?.getAudioTracks().forEach((t) => { t.enabled = !yes; }); this.setCall({ muted: yes }); }
  /** Turns the camera on or off, or changes from the front one to the back one. Off is off: its light goes out. */
  async camera(on: boolean, flip = false): Promise<void> {
    const { mine, phase } = this.view.call;
    if (!mine || phase === 'none') return;
    if (flip) this.front = !this.front;
    for (const t of mine.getVideoTracks()) { t.stop(); mine.removeTrack(t); }
    let track: MediaStreamTrack | null = null;
    if (on) {
      const s = await this.media({ video: { facingMode: this.front ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      track = s.getVideoTracks()[0] ?? null;
      if (this.view.call.mine !== mine) { track?.stop(); return; }
      if (track) mine.addTrack(track);
    }
    await this.lanes?.video.sender.replaceTrack(track);
    this.setCall({ mine: new MediaStream(mine.getTracks()), camera: !!track, front: this.front });
    this.say({ t: 'cam', on: !!track });
  }
  hangUp(): void { if (this.view.call.phase === 'none') return; this.say({ t: 'end' }); this.stopCall(); }
  private stopCall(): void {
    this.view.call.mine?.getTracks().forEach((t) => t.stop());
    void this.turn(() => (this.view.call.phase === 'on' ? Promise.resolve() : this.lend(null))).catch(() => undefined);
    this.set({ call: QUIET });
  }

  // ── the end ────────────────────────────────────────────────────────────────

  private ended(how: 'lost' | 'left'): void {
    if (this.over) return;
    this.over = true;
    this.stopCall();
    this.drop();
    this.set({ state: how, code: null });
  }
  private drop(): void {
    clearTimeout(this.unheard);
    for (const e of [this.offer, this.answer, this.live]) e?.pc.close();
    this.offer = null; this.answer = null; this.live = null; this.lanes = null; this.first = false;
  }
  /** Leaves, and says so. What was written is forgotten with the object: nothing is kept on the device. */
  close(): void {
    const said = this.say({ t: 'bye' });
    this.over = true;
    this.stopCall();
    const rest = [this.offer, this.answer, this.live];
    this.offer = null; this.answer = null; this.live = null; this.lanes = null;
    // A moment for the last word to leave.
    if (said) setTimeout(() => rest.forEach((e) => e?.pc.close()), 200); else rest.forEach((e) => e?.pc.close());
    this.set({ state: 'left', code: null });
  }
}
