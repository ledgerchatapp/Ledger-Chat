/**
 * A test that loads nothing of the project proves nothing about it (29 Dec 2026). Sixteen did: they checked a model written inside
 * the test itself, and some documents cited them. They live in test/models, with a README that says what they are.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

/** It imports a file of the project or a package of the protocol it depends on, it runs compiled contracts, or it reads or runs files. */
const LOADS = /(from|import\(|require\()\s*['"`](@\/|\.\.?\/|@aztec-labs\/)|hardhat|createRequire|readFileSync|readdirSync|exec(File)?(Sync)?\(|execFile|spawn/;
const tests = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'test'], { encoding: 'utf8' }).split('\n')
  // A specification written before its contract: every case is `it.skip`, and docs/protocol/FEE_CONTRACT_SPEC.md names the file.
  .filter((f) => f !== 'test/unit/aztec/fee-router.adversarial.test.ts' && /\.(test|spec)\.tsx?$/.test(f) && !f.startsWith('test/models/') && existsSync(f));

describe('a test loads the project', () => {
  it('every test outside test/models imports, reads or runs something of ours', () => {
    expect(tests.length).toBeGreaterThan(500);
    expect(tests.filter((f) => !LOADS.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('no current document cites a model as evidence', () => {
    for (const f of ['README.md', 'CONTRIBUTING.md', 'docs/REVIEWERS.md', 'docs/TESTING.md', 'docs/TRUST.md', 'docs/EVALUATION_DOSSIER.md', 'docs/audit/START_HERE.md']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/mls_post_compromise|api_authorization\.adversarial|circuit_invariants\.adversarial|pxe_boundary_security|test\/circuits/);
    }
  });
});
