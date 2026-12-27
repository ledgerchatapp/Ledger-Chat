/** The code two devices show each other (lib/direct/code.ts, docs/protocol/DIRECT_SPEC.md §2). */
import { describe, expect, it } from 'vitest';
import { MAX_PLACES, PREFIX, from45, fromSdp, read, to45, toSdp, write, type Code } from '@/lib/direct/code';

const print = 'ab'.repeat(32);
const code = (o: Partial<Code> = {}): Code => ({ kind: 'offer', id: '0123456789abcdef', ufrag: 'aB+/', pwd: 'x'.repeat(24), print, places: [{ host: '192.168.1.7', port: 50123 }], ...o });
const HOSTS = ['10.0.0.1', '172.20.10.1', '192.168.1.255', '169.254.3.4', '100.64.0.9', 'fd00:0:0:1:2:3:4:5', '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed.local'];

describe('the code', () => {
  it('goes there and back, with every kind of place', () => {
    for (const kind of ['offer', 'answer'] as const) {
      const c = code({ kind, places: HOSTS.slice(0, MAX_PLACES).map((host, i) => ({ host, port: 1 + i * 13106 })) });
      expect(read(write(c))).toEqual(c);
    }
    const hidden = code({ places: [{ host: HOSTS[6], port: 9 }] });
    expect(read(write(hidden))).toEqual(hidden);
  });
  it('is small enough for a bad camera, and only has what a QR code keeps best', () => {
    const s = write(code({ ufrag: 'abcd', places: [{ host: '192.168.1.7', port: 50123 }, { host: HOSTS[6], port: 50124 }] }));
    expect(s.length).toBeLessThan(170);
    expect(s).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
  });
  it('only leads to the same network', () => {
    for (const host of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '192.169.0.1', '127.0.0.1', '0.0.0.0', '255.255.255.255', '2001:4860:4860::8888', '::1', '::ffff:8.8.8.8', 'example.com', 'evil.local', '010.0.0.1', '10.0.0', '']) {
      expect(() => write(code({ places: [{ host, port: 443 }] })), host).toThrow('no network');
    }
    // One written by hand by somebody else is refused when it is read.
    const good = from45(write(code()).slice(PREFIX.length))!, bad = good.slice();
    bad.set([8, 8, 8, 8], bad.length - 6);
    expect(read(PREFIX + to45(good))).not.toBeNull();
    expect(read(PREFIX + to45(bad))).toBeNull();
  });
  it('anything else is refused, and never breaks it', () => {
    const s = write(code());
    for (let i = 0; i < s.length; i++) expect(read(s.slice(0, i))).toBeNull();
    for (const x of [`${s}0`, `${s}000`, s.toLowerCase(), ` ${s}`, 'https://ledgerchat.org', '', null, 7, {}, PREFIX, PREFIX + 'Z'.repeat(5000)]) expect(read(x)).toBeNull();
    let seed = 9;
    const next = () => (seed = (seed * 48271) % 2147483647);
    for (let n = 0; n < 20_000; n++) {
      const b = Uint8Array.from({ length: next() % 140 }, () => next() & 255);
      const t = PREFIX + to45(b), c = read(t);
      if (c) expect(write(c)).toBe(t);
    }
  });
  it('base 45 is the one of RFC 9285', () => {
    const text = (x: string) => new TextEncoder().encode(x);
    expect(to45(text('AB'))).toBe('BB8');
    expect(to45(text('Hello!!'))).toBe('%69 VD92EX0');
    expect(to45(text('base-45'))).toBe('UJCLQE7W581');
    expect(new TextDecoder().decode(from45('QED8WEX0')!)).toBe('ietf!');
    for (const x of ['GGW', ':::', 'A', '::', 'aa']) expect(from45(x)).toBeNull();
  });
});

describe('the descriptions of the browser', () => {
  const SDP = ['v=0', 'o=- 46 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    'a=candidate:1 1 udp 2122260223 fd00:0:0:1:2:3:4:5 50000 typ host generation 0', 'a=candidate:2 1 udp 2122194687 192.168.1.7 50001 typ host generation 0 network-id 1',
    'a=candidate:3 1 tcp 1518280447 192.168.1.7 9 typ host tcptype active', 'a=candidate:4 1 udp 1686052607 88.1.2.3 50001 typ srflx raddr 0.0.0.0 rport 0',
    'a=ice-ufrag:aB+/', `a=ice-pwd:${'x'.repeat(24)}`, 'a=ice-options:trickle', `a=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}`, 'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', ''].join('\r\n');
  it('takes the four things that matter, and the address a router gives first', () => {
    expect(fromSdp('offer', '0123456789abcdef', SDP)).toEqual(code({ places: [{ host: '192.168.1.7', port: 50001 }, { host: 'fd00:0:0:1:2:3:4:5', port: 50000 }] }));
  });
  it('writes one that says the same', () => {
    for (const kind of ['offer', 'answer'] as const) {
      const c = code({ kind, places: [{ host: '192.168.1.7', port: 50001 }, { host: HOSTS[6], port: 2 }] }), sdp = toSdp(c);
      expect(fromSdp(kind, c.id, sdp)).toEqual(c);
      expect(sdp).toContain(`a=setup:${kind === 'offer' ? 'actpass' : 'active'}\r\n`);
      expect(sdp.endsWith('\r\n')).toBe(true);
    }
  });
  it('a browser that describes itself in another way is told so, and not shown a broken code', () => {
    expect(() => write(fromSdp('offer', '0123456789abcdef', SDP.replace('sha-256', 'sha-512')))).toThrow('another way');
  });
});
