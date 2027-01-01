/**
 * The key of the log of accounts that goes into the app (lib/wire/config.ts), looked at when it is built and not when somebody opens it.
 *
 * With our own messages on, a build for ledgerchat.org without it would leave everybody trusting what the message server says of each
 * person's devices, and nobody would notice: so it is not built. A test copy and a server of one's own can go without it.
 */
module.exports = function wireLogKey(env) {
  if (env.NEXT_PUBLIC_WIRE !== 'on') return '';
  const key = (env.NEXT_PUBLIC_WIRE_LOG_KEY || '').trim();
  if (key && !/^[0-9a-f]{64}$/i.test(key)) throw new Error('NEXT_PUBLIC_WIRE_LOG_KEY has to be the 64 hexadecimal digits of log.public.hex (scripts/wire/new-log-key.mjs in Ledger-Chat-Wire).');
  if (!key && !env.LEDGER_TEST_COPY && !env.LEDGER_SELF_HOST) throw new Error('NEXT_PUBLIC_WIRE is on and NEXT_PUBLIC_WIRE_LOG_KEY is empty: the app would believe whatever the message server says of anybody\'s devices (docs/wire/DIA_DEL_PASO.md).');
  return key.toLowerCase();
};
