/**
 * 30 December 2026: two branches were joined by taking out the marks of the conflicts and leaving both sides, with the names of the
 * branches in the middle of the code. Nineteen files, the middleware and a dictionary among them, and main did not build.
 *
 * 31 December: twice more, after #1056 and #1073. This test already said so, but at the end of the queue of the unit tests, and both were
 * merged before. It asks scripts/ops/merge-leftovers.mjs now, which the quick job runs in a second and which also sees a name stuck to
 * the end of a line of code. The lines below are those of that day.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leftovers } from '@/scripts/ops/merge-leftovers.mjs';

describe('what a conflict leaves behind', () => {
  it('finds what broke main, and the marks of git', () => {
    const summary = [
      "import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';", ' claude/s2-sin-terceros', "import { selfHost } from '@/lib/site/self-host';",
      "import { verifierState } from '@/lib/personhood/verifier-check'; main", '  const zkp = zkpassport();', ' main', '<<<<<<< HEAD', '=======', '>>>>>>> origin/main', '||||||| 1a2b3c4',
    ].join('\n');
    expect(leftovers(summary, 'summary.ts').map(([n]) => n)).toEqual([2, 4, 6, 7, 9, 10]);
    expect(leftovers('## Title\n claude/pin-llamadas-limpieza\ntext\n main\r\n', 'CHANGELOG.md').map(([n]) => n)).toEqual([2, 4]);
    expect(leftovers('- Not tried on real phones yet. main', 'CHANGELOG.md')).toHaveLength(1);
  });

  it('leaves alone what is only like it', () => {
    const fine: [string, string][] = [
      ['a.ts', "const branch = 'main';\n// the branch is main\nexport default main;\n  main\nfunction main() {}\nawait main();\nconst x = '=======';"],
      ['a.yml', 'branches:\n  - main\n  run: git merge-base --is-ancestor "$COMMIT" origin/main'], ['a.md', 'It is in `main`.\nWe push to (staging) main\nclaude/agents is a folder of theirs\n======='],
      ['a.sh', 'git checkout -q -- "$F" main'], ['a.css', '.a > main { color: red }'],
    ];
    for (const [file, text] of fine) expect(leftovers(text, file), file).toEqual([]);
  });

  it('there is none now, and the quick job of each pull request asks', () => {
    const r = spawnSync('node', ['scripts/ops/merge-leftovers.mjs'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const job = readFileSync('.github/workflows/security.yml', 'utf8').split('name: Secrets and personal names')[1];
    expect(job.indexOf('node scripts/ops/merge-leftovers.mjs')).toBeGreaterThan(0);
  });
});
