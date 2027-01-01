import { describe, expect, it } from 'vitest';
import { wireConfig } from '@/lib/wire/config';
import wireLogKey from '../../../scripts/wire-log-key.js';

const KEY = 'ab'.repeat(32);
const on = { NEXT_PUBLIC_WIRE: 'on', NEXT_PUBLIC_WIRE_URL: 'wss://wire.ledgerchat.org/' };

describe('the key of the log of accounts, when the app is built', () => {
  it('is not asked for while the chat is on the network of before', () => {
    expect(wireLogKey({})).toBe('');
    expect(wireLogKey({ NEXT_PUBLIC_WIRE_LOG_KEY: 'anything' })).toBe('');
  });
  it('ledgerchat.org is not built without it, nor with half of one', () => {
    expect(() => wireLogKey(on)).toThrow(/NEXT_PUBLIC_WIRE_LOG_KEY is empty/);
    for (const bad of ['ab', KEY.slice(1), `${KEY}0`, 'zz'.repeat(32), `0x${KEY}`]) expect(() => wireLogKey({ ...on, NEXT_PUBLIC_WIRE_LOG_KEY: bad }), bad).toThrow(/64 hexadecimal/);
    expect(wireLogKey({ ...on, NEXT_PUBLIC_WIRE_LOG_KEY: ` ${KEY.toUpperCase()}\n` })).toBe(KEY);
  });
  it('a test copy and a server of one\'s own can go without it, but not with a bad one', () => {
    for (const where of [{ LEDGER_TEST_COPY: 'https://copy.example.app' }, { LEDGER_SELF_HOST: 'https://chat.example.org' }]) {
      expect(wireLogKey({ ...on, ...where })).toBe('');
      expect(() => wireLogKey({ ...on, ...where, NEXT_PUBLIC_WIRE_LOG_KEY: 'ab' })).toThrow();
    }
  });
  it('goes on to the engine as it is', () => {
    const url = on.NEXT_PUBLIC_WIRE_URL;
    expect(wireConfig({ on: 'on', url, log: KEY })).toEqual({ url, log: KEY });
    expect(wireConfig({ on: 'on', url, log: '' })).toEqual({ url, log: null });
    expect(wireConfig({ on: '', url, log: KEY })).toBeNull();
  });
});
