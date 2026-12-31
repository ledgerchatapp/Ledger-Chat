// @vitest-environment jsdom
/**
 * Ledger Relay carries call set-up when it is switched on (lib/calls/media.ts, peerServerOptions):
 * PeerJS connects to the organisation's relay at /peerjs/peerjs instead of the public cloud.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, for next.config.js
import signalHost from '../../../scripts/signal-host.js';
import { FALLBACK_ICE, peerServerOptions, stunServers } from '@/lib/calls/media';

const OURS = { host: 'relay.ledgerchat.org', port: 443, path: '/peerjs/', key: 'peerjs', secure: true };

describe('call signalling through Ledger Relay', () => {
  it('uses the first organisation relay when the relay is switched on', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org, https://b.example.org' }))
      .toEqual({ host: 'relay.example.org', port: 443, path: '/peerjs/', key: 'peerjs', secure: true });
  });

  it('uses our own relay, and never the public cloud, when the relay is off or not https', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org' })).toEqual(OURS);
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'http://relay.example.org' })).toEqual(OURS);
    expect(peerServerOptions({ NEXT_PUBLIC_LEDGER_RELAY: '1' })).toEqual(OURS);
  });

  it('a PeerServer set explicitly still wins', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_PEERJS_HOST: 'peer.ledgerchat.org', NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org' }))
      .toEqual({ host: 'peer.ledgerchat.org', port: 443, path: '/', secure: true });
  });
});

describe('a call never goes out to the public PeerJS cloud', () => {
  /** What the library itself takes the options for. It goes to its own cloud when it is given no host. */
  it('PeerJS is given a server of ours whatever the variables say, and it uses that one', async () => {
    const { Peer, util } = await import('peerjs');
    const cloud = util.CLOUD_HOST;
    expect(cloud).toMatch(/peerjs\.com$/);
    const bare = new Peer('x', {}); expect(bare.options.host).toBe(cloud); bare.destroy(); // the control: this is what must not happen
    for (const env of [{}, { NEXT_PUBLIC_PEERJS_HOST: '' }, { NEXT_PUBLIC_PEERJS_HOST: '  ' }, { NEXT_PUBLIC_PEERJS_HOST: 'evil.example/x?' }, { NEXT_PUBLIC_PEERJS_HOST: 'https://relay.example.org' },
      { NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'nonsense' }, { NEXT_PUBLIC_PEERJS_HOST: 'p.example', NEXT_PUBLIC_PEERJS_PORT: 'x' }, { NEXT_PUBLIC_SELF_HOST: 'https://chat.example.org' }]) {
      const o = peerServerOptions(env), peer = new Peer('x', { ...o });
      expect(o.host, JSON.stringify(env)).toMatch(/^[a-z0-9.-]+$/i);
      expect(peer.options.host, JSON.stringify(env)).toBe(o.host);
      expect(peer.options.host).not.toBe(cloud);
      expect(peer.options.secure).toBe(true);
      peer.destroy();
    }
  });
  it('on somebody else\'s server, with nothing set, it is that server', () => {
    expect(peerServerOptions({ NEXT_PUBLIC_SELF_HOST: 'https://chat.example.org' })).toEqual({ ...OURS, host: 'chat.example.org' });
  });
  it('the chat gives it those options as they are, with no other way out when the relay does not answer', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const made = chat.match(/new Peer\(/g) ?? [];
    expect(made).toHaveLength(1);
    expect(chat.slice(chat.indexOf('new Peer('), chat.indexOf('new Peer(') + 700)).toContain('...peerServerOptions(),');
    expect(chat).not.toMatch(/pickPeerServer|relayIsBack/);
  });
});

describe('while the relay does not answer', () => {
  it('the other phone is not made to ring: the offer goes out only from a connection that the server let in', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const guard = chat.indexOf('if (!reached?.open) {'), offer = chat.indexOf('executeSend(callOfferText(');
    expect(guard).toBeGreaterThan(0);
    expect(offer).toBeGreaterThan(guard);
    const between = chat.slice(guard, offer);
    expect(between).toMatch(/^[^}]*Calling is reconnecting\. Try again in a moment\.[\s\S]{0,300}?performEndCallRef\.current\(\);\s*return;/);
    expect(chat.match(/executeSend\(callOfferText\(/g)).toHaveLength(1);
  });
  it('a server named badly stops the build, instead of sending its people to ours', () => {
    for (const env of [{}, { NEXT_PUBLIC_PEERJS_HOST: ' relay.example.org ' }, { NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS: 'https://relay.example.org' }, { NEXT_PUBLIC_LEDGER_RELAYS: 'nonsense' }]) expect(() => signalHost(env), JSON.stringify(env)).not.toThrow();
    for (const NEXT_PUBLIC_PEERJS_HOST of ['https://relay.example.org', 'relay.example.org/peerjs', 'relay.example.org:443', 'evil.example/x?']) expect(() => signalHost({ NEXT_PUBLIC_PEERJS_HOST }), NEXT_PUBLIC_PEERJS_HOST).toThrow(/NEXT_PUBLIC_PEERJS_HOST/);
    for (const NEXT_PUBLIC_LEDGER_RELAYS of ['http://relay.example.org', 'relay.example.org', '']) expect(() => signalHost({ NEXT_PUBLIC_LEDGER_RELAY: '1', NEXT_PUBLIC_LEDGER_RELAYS }), NEXT_PUBLIC_LEDGER_RELAYS).toThrow(/NEXT_PUBLIC_LEDGER_RELAYS/);
    expect(readFileSync('next.config.js', 'utf8')).toContain("require('./scripts/signal-host.js')(process.env);");
  });
});

describe('the server that tells a device its own address', () => {
  it('is ours when the build names it, and never Google\'s', () => {
    expect(stunServers({ NEXT_PUBLIC_STUN_URLS: 'stun:turn.ledgerchat.org:3478, stuns:b.example:5349' })).toEqual(['stun:turn.ledgerchat.org:3478', 'stuns:b.example:5349']);
    expect(stunServers({ NEXT_PUBLIC_SELF_HOST: 'https://chat.example.org', NEXT_PUBLIC_STUN_URLS: 'stun:other.example:1' })).toEqual(['stun:chat.example.org:3478']);
    for (const NEXT_PUBLIC_STUN_URLS of [undefined, '', 'turn:x.example', 'https://x.example', 'stun:x.example/../y']) expect(stunServers({ NEXT_PUBLIC_STUN_URLS })).toEqual(['stun:stun.cloudflare.com:3478']);
    expect(JSON.stringify(FALLBACK_ICE)).not.toMatch(/google/);
  });
});
