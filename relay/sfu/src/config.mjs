/** What the server of the group calls is told, from its environment. A mistake stops it, and says which. */
import os from 'node:os';

const own = () => Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal)?.address ?? '127.0.0.1';
const whole = (name, v, least, most) => { const n = Number(v); if (!Number.isInteger(n) || n < least || n > most) throw new Error(`${name}: from ${least} to ${most}, not ${v}`); return n; };

export function config(env = process.env) {
  const token = (env.SFU_TOKEN ?? '').trim();
  if (token.length < 32) throw new Error('SFU_TOKEN: at least 32 characters, the same as CALL_SFU_TOKEN in the app. For instance: openssl rand -hex 32');
  const [host, port] = (env.SFU_LISTEN || '0.0.0.0:8090').split(/:(?=\d+$)/);
  const announce = (env.SFU_ANNOUNCE ?? '').trim();
  if (announce && !/^[A-Za-z0-9.:-]{2,253}$/.test(announce)) throw new Error(`SFU_ANNOUNCE has to be an address, such as 203.0.113.7, not ${announce}`);
  const workers = env.SFU_WORKERS === 'auto' ? Math.max(1, os.availableParallelism()) : whole('SFU_WORKERS', env.SFU_WORKERS || 1, 1, 64);
  return {
    token, host, port: whole('SFU_LISTEN', port ?? 8090, 0, 65_535),
    /** Where the sound and the pictures come in and go out: one port for each worker, over UDP and over TCP. */
    mediaIp: (env.SFU_MEDIA_IP ?? '').trim() || own(), mediaPort: whole('SFU_MEDIA_PORT', env.SFU_MEDIA_PORT || 40_000, 1_024, 65_000),
    /** The address that this machine has for the others, if that port is open. Without it they come in through the relay of the calls (coturn). */
    announce: announce || null, workers,
    maxSessions: whole('SFU_MAX_SESSIONS', env.SFU_MAX_SESSIONS || 4_000, 2, 1_000_000),
    /** Of one connection, in what it receives. Fifty people with voice, camera and screen are 150. */
    maxTracks: whole('SFU_MAX_TRACKS', env.SFU_MAX_TRACKS || 400, 1, 10_000),
  };
}
