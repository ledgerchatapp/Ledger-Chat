/**
 * lib/wire/import/only-reads.ts: what the old engine may ask its network for during the last collection (./collect.worker.ts).
 *
 * It is opened to receive and nothing else. The SDK has no switch for that: with every conversation that it puts up to date it also sends
 * what was waiting, adds devices to groups and leaves new keys, and its start is where a new device is registered. So the rule is not asked
 * of the engine: every request of that worker goes through here, and what is not a question on this list does not leave the browser.
 */

/** The questions of libxmtp 1.6.6 that change nothing. What is not here does not leave, also what nobody knew of. */
export const READS: ReadonlySet<string> = new Set([
  'GetInboxIds', 'GetIdentityUpdates', 'VerifySmartContractWalletSignatures',
  'FetchKeyPackages', 'QueryGroupMessages', 'GetNewestGroupMessage', 'QueryWelcomeMessages', 'BatchQueryCommitLog',
]);
/**
 * What it sends by the way while it puts a conversation up to date. It is told that it went, and it goes nowhere: told no, it tries again for
 * ten seconds and gives the conversation for lost, although all its messages came. It forgets it with the worker (./in-memory.ts), and what
 * was waiting goes on waiting where it was.
 */
export const KEPT_HERE: ReadonlySet<string> = new Set(['SendGroupMessages', 'SendWelcomeMessages', 'UploadKeyPackage', 'PublishCommitLog', 'BatchPublishCommitLog']);

const HEADERS = { 'content-type': 'application/grpc-web+proto' };
const TRAILER = new TextEncoder().encode('grpc-status:0\r\n');
/** An empty answer and "all well", in gRPC-Web. */
const yes = () => new Response(new Uint8Array([0, 0, 0, 0, 0, 0x80, 0, 0, 0, TRAILER.length, ...TRAILER]), { status: 200, headers: HEADERS });
/** 7 is PERMISSION_DENIED. Registering a device, or changing who is who, is never told that it went. */
const no = () => new Response(null, { status: 200, headers: { ...HEADERS, 'grpc-status': '7', 'grpc-message': 'only reads' } });

/** Does this answer say "all well"? In gRPC-Web that is in a header, or at the end of the body, after everything else. */
function good(r: Response, body: Uint8Array): boolean {
  const status = r.headers.get('grpc-status');
  if (!r.ok || status !== null) return r.ok && status === '0';
  for (let at = 0; at + 5 <= body.length;) {
    const length = new DataView(body.buffer, body.byteOffset + at + 1, 4).getUint32(0);
    if (body[at]! & 0x80) return /(^|\n)grpc-status: *0\r?(\n|$)/i.test(new TextDecoder().decode(body.subarray(at + 5, at + 5 + length)));
    at += 5 + length;
  }
  return false;
}

export interface Told {
  /** The name of each thing that was not let through: a word of the protocol, never what was in it. */
  stopped: (what: string) => void;
  /** A question that had no answer, or a bad one. The old engine does not say so. */
  unanswered: () => void;
}
/** A `fetch` that lets through the questions to `host`, and the files of this same site (the engine itself). */
export function onlyReads(real: typeof fetch, host: string, here: string, told: Told): typeof fetch {
  const old = new URL(host).origin, own = new URL(here).origin;
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), here);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const what = url.pathname.split('/').pop() ?? '';
    if (method === 'GET' && url.origin === own) return real(input, init);
    if (method === 'POST' && url.origin === old && READS.has(what)) {
      try {
        const r = await real(input, init), body = new Uint8Array(await r.arrayBuffer());
        if (!good(r, body)) told.unanswered();
        return new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
      } catch (e) { told.unanswered(); throw e; }
    }
    told.stopped(url.origin === old ? what.replace(/[^A-Za-z]/g, '').slice(0, 40) : 'elsewhere');
    return method === 'POST' && url.origin === old && KEPT_HERE.has(what) ? yes() : no();
  };
}
