/**
 * Where calls are set up, looked at before the build (next.config.js). A server written badly used to be passed over in silence, and
 * the people of that organisation went to another one (lib/calls/media.ts, peerServerOptions).
 */
module.exports = function signalHost(env) {
  const host = (env.NEXT_PUBLIC_PEERJS_HOST || '').trim();
  if (host && !/^[a-z0-9.-]+$/i.test(host)) throw new Error(`NEXT_PUBLIC_PEERJS_HOST is a name, such as relay.example.org, without https:// nor a path: ${host}`);
  if (host || env.NEXT_PUBLIC_LEDGER_RELAY !== '1') return;
  const some = (env.NEXT_PUBLIC_LEDGER_RELAYS || '').split(',').some((u) => /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(u.trim()));
  if (!some) throw new Error('NEXT_PUBLIC_LEDGER_RELAY is on, and NEXT_PUBLIC_LEDGER_RELAYS has no address such as https://relay.example.org');
};
