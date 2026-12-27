/** The agent keeps its connection with the same code as the app: its copy is made from it, and has to be made again when it changes. */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wireAccount } from '@/lib/wire/account';
import { NAMES, script } from '../../../scripts/wire/agent.mjs';
import { accountOf } from '../../../packages/ledgerchat-agent/src/wire/transport.js';

describe('our own network in the agent', () => {
  it.each(NAMES)('%s.js is the one of lib/wire (node scripts/wire/agent.mjs)', async (name) => {
    expect(fs.readFileSync(`packages/ledgerchat-agent/src/wire/${name}.js`, 'utf8').replace(/\r\n/g, '\n')).toBe(await script(name));
  });
  it('counts accounts as the app does', () => {
    const a = `0x${'Ab'.repeat(20)}`;
    expect(accountOf(a)).toBe(wireAccount(a));
  });
});
