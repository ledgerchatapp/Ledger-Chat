/**
 * The check of the message database is the real one (26 Dec 2026). A branch made only to look into Safari's engine
 * was merged by mistake: for a night the check ran two diagnostic scripts, in one browser, and was green.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const text = readFileSync('.github/workflows/message-db.yml', 'utf8');

describe('the check of the message database', () => {
  it('runs every bench, in Chromium and in the engine of Safari', () => {
    for (const bench of ['rollback-browser', 'cut-writes', 'two-windows', 'refused-start', 'new-device', 'history-migration', 'every-message']) {
      // Some go through once-more.mjs, which runs them again only when the browser itself went down (#989), and fails when they fail.
      expect(text).toMatch(new RegExp(`run: node (?:scripts/xmtp/lab/once-more\\.mjs )?scripts/xmtp/${bench}\\.mjs`));
      expect(existsSync(`scripts/xmtp/${bench}.mjs`), bench).toBe(true);
    }
    expect(text).toMatch(/browser: chromium/);
    expect(text).toMatch(/browser: webkit/);
  });
  it('calls no script that is not here', () => {
    for (const [, file] of text.matchAll(/node (scripts\/[\w./-]+\.mjs)/g)) expect(existsSync(file), file).toBe(true);
  });
  it('no scratch script is kept: their names begin with "_"', () => {
    const kept = execFileSync('git', ['ls-files', 'scripts'], { encoding: 'utf8' }).split('\n').filter((f) => /(^|\/)_[^/]*\.m?[jt]s$/.test(f) && existsSync(f));
    expect(kept).toEqual([]);
  });
});
