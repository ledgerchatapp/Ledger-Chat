/**
 * What we owe in the code can only go down (29 Dec 2026). Each figure is what there is today; when you take some away, lower it here.
 * Raising one needs a reason that a reviewer would accept.
 *
 * It matters because a cast hides mistakes: the 154 `prisma as any` removed that day covered four routes that asked for tables and
 * columns that do not exist, and a profile that lost its settings the first time it was saved.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const CODE = ['app', 'components', 'lib', 'hooks', 'context', 'config', 'types', 'middleware.ts'].flatMap((d) => (d.endsWith('.ts') ? [d] : [`${d}/**/*.ts`, `${d}/**/*.tsx`]));
/** How many times the code says it, the comments included. git grep leaves with 1 when it finds none. */
const count = (what: string) => {
  try { return execFileSync('git', ['grep', '-o', '-h', '-E', what, '--', ...CODE.map((c) => `:(glob)${c}`)], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').length; } catch { return 0; }
};

describe('what we owe in the code only goes down', () => {
  it.each([
    ['prisma as any', 7], // lib/queues/bullmq.ts: subscriptions are not sold, and the owner decides whether Stripe stays
    ['\\bas any\\b', 678],
    ['@ts-nocheck', 0],
    ['@ts-ignore', 1],
    ['eslint-disable', 73],
  ])('%s: at most %i', (what, most) => {
    expect(count(what as string)).toBeLessThanOrEqual(most as number);
  });

  it('the largest file does not grow: what is new goes in a file of its own', () => {
    expect(readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8').trimEnd().split('\n').length).toBeLessThanOrEqual(13_900);
  });

  it('a build with a type or a lint error does not finish', () => {
    const c = readFileSync('next.config.js', 'utf8');
    // The checks are left out of the build in one case only…
    expect(c.match(/ignore(BuildErrors|DuringBuilds): [^}]+/g)?.map((x) => x.split(': ')[1].trim())).toEqual(Array(2).fill("process.env.BUILD_CHECKS === 'apart'"));
    // …and whoever asks for it runs them in the same step.
    const asks = execFileSync('git', ['grep', '-h', 'BUILD_CHECKS=.', '--', ':!test', ':!docs', ':!*.md', ':!next.config.js'], { encoding: 'utf8' }).trim().split('\n');
    expect(asks).toEqual(['ENV BUILD_CHECKS=apart']);
    expect(readFileSync('Dockerfile', 'utf8')).toContain('ENV BUILD_CHECKS=apart\nRUN npx next build && npx tsc --noEmit && npx next lint\n');
  });

  it('a profile saved for the first time without a username keeps its settings', () => {
    // User.chatName takes no null. With one, the whole save failed and only the public part was kept.
    expect(readFileSync('prisma/schema.prisma', 'utf8')).toMatch(/chatName\s+String\s+@default/);
    expect(readFileSync('app/api/user/profile/route.ts', 'utf8')).not.toMatch(/chatName: chatName \|\| null/);
  });
});
