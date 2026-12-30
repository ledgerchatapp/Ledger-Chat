/**
 * 30 December 2026: two branches were joined by taking out the marks of the conflicts and leaving both sides, with the names of the
 * branches in the middle of the code. Nineteen files, the middleware and a dictionary among them, and main did not build.
 */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/** The lines of the files of the repository that look like what is left of a conflict. */
const left = (): string[] => {
  try {
    return execFileSync('git', ['grep', '-InE', '^(<{7} |>{7} )|^ (main|HEAD|claude/[A-Za-z0-9._-]+)$', '--', '.', ':!*.sh', ':!vendor', ':!archive'], { encoding: 'utf8' }).trim().split('\n');
  } catch (e) { if ((e as { status?: number }).status === 1) return []; throw e; } // 1: nothing found
};

describe('what is left of a conflict', () => {
  it('is in no file', () => { expect(left()).toEqual([]); });
});
