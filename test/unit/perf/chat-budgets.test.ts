/** The limits of the real chat (perf/chat-budgets.json) are of things that are measured, for the two people who measure them, and never over what a person puts up with. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const { most } = JSON.parse(readFileSync('perf/chat-budgets.json', 'utf8')) as { most: Record<string, Record<string, number>> };
const script = readFileSync('scripts/perf/chat-speed.mjs', 'utf8').replace(/\\'/g, "'");

it('each limit is of something that chat-speed.mjs measures, and the two people have the same', () => {
  expect(Object.keys(most)).toEqual(['computer', 'phone']);
  expect(Object.keys(most.phone)).toEqual(Object.keys(most.computer));
  for (const what of Object.keys(most.phone)) expect(script, what).toContain(what);
  expect([...script.matchAll(/(?:into\(|it\[)'((?:[^'\n]|'(?=s ))+)'/g)].length).toBe(Object.keys(most.phone).length);
});
it('nothing that a person notices has a limit where it would be noticed: a letter in 100 ms, one\'s own message in 200', () => {
  for (const who of Object.values(most)) { expect(who['from the key to the letter, ms']).toBeLessThan(100); expect(who["from «send» to one's own bubble, ms"]).toBeLessThan(200); }
});
it('the workflow runs it on what draws the chat', () => {
  const yml = readFileSync('.github/workflows/chat-speed.yml', 'utf8');
  expect(yml).toContain("SPEED: '1'"); expect(yml).toContain("- 'components/terminal/**'"); expect(yml).toContain("- 'perf/chat-budgets.json'");
});
