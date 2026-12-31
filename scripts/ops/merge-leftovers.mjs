#!/usr/bin/env node
/**
 * What a conflict leaves behind when it is put right by hand (31 Dec 2026).
 *
 * On 31 December main did not build twice, after #1056 and after #1073. Both conflicts were resolved on GitHub's page: the marks went and
 * the names of the two branches stayed in the code, on a line of their own or stuck to the end of one. The build says so after eleven
 * minutes in the queue, and test/unit/ops/merge-leftovers.test.ts later still; this says so in a second, with nothing installed.
 *
 *   node scripts/ops/merge-leftovers.mjs            every file of the repository
 *   node scripts/ops/merge-leftovers.mjs <commit>   the files of that commit, to try it on the past
 */
import { spawnSync } from 'node:child_process';

const MARK = /^(?:<{7}|>{7}|\|{7})(?: |$)/;
/** A branch of ours alone on its line, with the space that GitHub's marks have before it. */
const BRANCH = /^ ?(?:claude|wip|feat|feature|fix|chore|dependabot)\/[\w./-]+$/;
/** `import … from 'x'; main` and a lone ` main`. In a list of YAML it is `- main`, which is neither. */
const MAIN = /(?:[;{}()[\],>'"`*.] (?:origin\/)?main$)|^ (?:(?:origin\/)?main|HEAD)$/;
const ALONE = /^ (?:(?:origin\/)?main|HEAD)$|\. main$/;
/** Words may end in "main", and so may an order to git. There it counts only when it is alone, or after the end of a sentence
 * (the changelog of #1084, put right on GitHub's page). */
const LOOSE = /\.(?:md|txt|sh|ya?ml|toml)$|(?:^|\/)[^.]+$/;

/** The leftovers of a text: `[line number, text]`. */
export function leftovers(text, file = '') {
  const found = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    if (MARK.test(line) || BRANCH.test(line) || (LOOSE.test(file) ? ALONE : MAIN).test(line)) found.push([i + 1, line.trim().slice(0, 120)]);
  });
  return found;
}

/** Not ours, or put away; and these two write the marks on purpose. */
const NOT = [':!archive', ':!vendor', ':!scripts/ops/merge-leftovers.mjs', ':!test/unit/ops/merge-leftovers.test.ts'];

if (process.argv[1]?.endsWith('merge-leftovers.mjs')) {
  const commit = process.argv[2];
  if (commit && !/^[\w./-]+$/.test(commit)) { console.error('That is not a commit.'); process.exit(2); }
  // git finds the lines that could be one, and each is looked at again here.
  const ask = ['grep', '-nIE', '^(<<<<<<<|>>>>>>>|[|]{7})|^ ?[a-z]+/[A-Za-z0-9._/-]+$|(^| )(origin/)?main$|^ HEAD$', ...(commit ? [commit] : []), '--', '.', ...NOT];
  const r = spawnSync('git', ask, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && r.status !== 1) { console.error(r.stderr || 'git did not answer'); process.exit(2); }
  const bad = r.stdout.split('\n').filter(Boolean).flatMap((l) => {
    const [, file, n, line] = /^(.*?):(\d+):(.*)$/.exec(commit ? l.slice(commit.length + 1) : l) ?? [];
    return file && leftovers(line, file).length ? [`${file}:${n}: ${line.trim().slice(0, 120)}`] : [];
  });
  if (bad.length) {
    console.error(`${bad.length} line(s) left by a conflict. Take them out, and look at what is around: both versions may be there.\n${bad.join('\n')}`);
    process.exit(1);
  }
  console.log('Nothing left by a conflict.');
}
