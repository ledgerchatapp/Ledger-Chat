/**
 * lib/calls/sdp.ts: the description of the other side, used again on a connection that already runs
 * (26 Dec 2026). For lib/calls/packets.ts and lib/calls/repath.ts, which change one thing and must not change
 * anything else.
 *
 * The other side's first description can name more than was agreed: codecs and extensions we did not take, or
 * a direction we did not accept. Given back as it is, it would switch them on for one side only, and the other
 * would get pictures it cannot open. So only what both descriptions have in common is left.
 */

/** Changes a description section by section: what comes before the first `m=` is the first one. */
export function sections(sdp: string, change: (lines: string[], index: number) => string[]): string {
  const parts: string[][] = [[]];
  for (const l of sdp.split(/\r?\n/)) { if (!l) continue; if (l.startsWith('m=')) parts.push([]); parts[parts.length - 1].push(l); }
  return parts.flatMap((p, i) => change(p, i - 1)).join('\r\n') + '\r\n';
}

const read = (sdp: string): string[][] => { const all: string[][] = []; sections(sdp, (l, i) => { if (i >= 0) all.push(l); return l; }); return all; };
const payloads = (lines: string[] | undefined): Set<string> => new Set((lines?.[0] ?? '').split(' ').slice(3));
const extensions = (lines: string[] | undefined): Set<string> => new Set((lines ?? []).filter((l) => l.startsWith('a=extmap:')).map((l) => l.replace(/^a=extmap:(\d+)(\/\w+)? (\S+).*$/, '$1 $3')));

const WAY = /^a=(sendrecv|sendonly|recvonly|inactive)$/;
const wayOf = (lines: string[] | undefined): string => (lines ?? []).map((l) => WAY.exec(l)?.[1]).find(Boolean) ?? 'sendrecv';
/** The direction of an answer: what they want, within what is offered to them. */
export function answerWay(offered: string, wanted: string): string {
  const send = /^(sendrecv|recvonly)$/.test(offered) && /^(sendrecv|sendonly)$/.test(wanted);
  const receive = /^(sendrecv|sendonly)$/.test(offered) && /^(sendrecv|recvonly)$/.test(wanted);
  return send ? (receive ? 'sendrecv' : 'sendonly') : receive ? 'recvonly' : 'inactive';
}

/**
 * In a call without pictures, the browser is not asked to measure the network with every packet (transport-cc).
 *
 * It uses that to decide how large a picture can be, and on a road that loses packets it sends more of them, with
 * nothing inside, to find out how much fits: read with two people, 50 packets of voice a second became 60 to 95. The
 * voice has its size already, and lib/calls/adapt.ts changes it with what the other side says that it lost.
 */
export function withoutProbes(sdp: string): string {
  if (/^m=video /m.test(sdp)) return sdp;
  return sections(sdp, (lines) => (lines[0].startsWith('m=audio ') ? lines.filter((l) => !/^a=rtcp-fb:\d+ transport-cc\s*$/.test(l) && !/^a=extmap:\d+(\/\w+)? \S*transport-wide-cc/.test(l)) : lines));
}

/** Our part in the DTLS handshake of a running connection, or null if neither description says. */
export function dtlsRole(ours: string, theirs: string): 'active' | 'passive' | null {
  const of = (sdp: string) => /^a=setup:(active|passive)\s*$/m.exec(sdp)?.[1] as 'active' | 'passive' | undefined;
  const mine = of(ours); if (mine) return mine;
  const other = of(theirs); return other ? (other === 'active' ? 'passive' : 'active') : null;
}

/**
 * True when the other side knows every section of this offer. A camera that was turned on while they dialled a call of
 * voice has one of its own that nobody agreed on: such an offer cannot be answered with what they said, and trying
 * leaves the connection half way (26 Dec 2026, found by scripts/ui/call-storm.mjs).
 */
export function answerable(offer: string, theirs: string): boolean {
  const kinds = (sdp: string) => read(sdp).map((l) => l[0].slice(0, l[0].indexOf(' '))).join(' ');
  return kinds(offer) === kinds(theirs);
}

/**
 * `theirs` with only what `ours` has too, without its candidates, to be set again `as` an answer or an offer.
 * `to`: the offer that this answers.
 */
export function agreedOnly(theirs: string, ours: string, o: { as: 'answer'; to: string } | { as: 'offer' }): string {
  const own = read(ours); const asked = o.as === 'answer' ? read(o.to) : [];
  const role = dtlsRole(ours, theirs);
  return sections(theirs, (lines, i) => {
    const ext = extensions(own[i]); const media = /^m=(audio|video) /.test(lines[0]) && !!own[i];
    const named = lines[0].split(' ').slice(3); const both = named.filter((x) => payloads(own[i]).has(x));
    const kept = new Set(both.length ? both : named); // nothing in common: the section was not taken, and stays as it is
    const out: string[] = [];
    for (const l of lines) {
      if (/^a=(candidate|end-of-candidates)/.test(l)) continue;
      if (l.startsWith('a=setup:')) { out.push(o.as === 'offer' || !role ? 'a=setup:actpass' : `a=setup:${role === 'active' ? 'passive' : 'active'}`); continue; }
      if (media) {
        if (l.startsWith('m=')) { out.push([...l.split(' ').slice(0, 3), ...kept].join(' ')); continue; }
        const pt = /^a=(?:rtpmap|fmtp|rtcp-fb):(\d+) /.exec(l)?.[1];
        if (pt && !kept.has(pt)) continue;
        const e = /^a=extmap:(\d+)(?:\/\w+)? (\S+)/.exec(l);
        if (e && !ext.has(`${e[1]} ${e[2]}`)) continue;
        if (o.as === 'answer' && WAY.test(l)) { out.push(`a=${answerWay(wayOf(asked[i]), WAY.exec(l)![1])}`); continue; }
      }
      out.push(l);
    }
    return out;
  });
}
