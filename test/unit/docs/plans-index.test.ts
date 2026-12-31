/** docs/plan/README.md says which plan is in force. With one that is not in it, whoever arrives does not know whether to follow it (31 Dec 2026). */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const page = readFileSync('docs/plan/README.md', 'utf8');
const named = [...page.matchAll(/`([^`\s]+\.md|[^`\s]+\/)`/g)].map((m) => m[1]);
const plans = ['', 'prompts/', 'soberania/'].flatMap((d) => readdirSync(`docs/plan/${d}`).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => d + f));

describe('the index of the plans', () => {
  it('names every plan', () => {
    expect(plans.length).toBeGreaterThan(50);
    expect(plans.filter((p) => !named.includes(p) && !named.includes(p.replace('prompts/', '')))).toEqual([]);
  });

  it('names nothing that is not there', () => {
    const there = (n: string) => [n, `docs/plan/${n}`, `docs/plan/prompts/${n}`].some((p) => existsSync(p));
    expect(named.filter((n) => !there(n))).toEqual([]);
  });

  it('names each plan in one place only, so that it has one state', () => {
    const rows = page.split('## Manda')[1]!.split('## Un plan nuevo')[0]!.split('\n');
    const first = rows.map((r) => (r.startsWith('|') ? r.split('|')[1]! : r)).join('\n');
    const count = (p: string) => first.split(`\`${p}\``).length - 1;
    expect(plans.map((p) => p.replace('prompts/', '')).filter((p) => count(p) > 1)).toEqual([]);
  });
});
