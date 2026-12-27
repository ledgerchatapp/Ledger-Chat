import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Rule = { source: string; destination: string; permanent: boolean };
const config = createRequire(import.meta.url)(`${process.cwd()}/next.config.js`) as { redirects(): Promise<Rule[]> };

describe('/keyhole goes to its own service', () => {
  it('redirects, does not proxy, and is not remembered by browsers', async () => {
    const rules = (await config.redirects()).filter((r) => r.source.startsWith('/keyhole'));
    expect(rules).toEqual([{ source: '/keyhole/:path*', destination: 'https://keyhole.ledgerchat.org/:path*', permanent: false }]);
  });

  it('no other path of the app leaves the site', async () => {
    const out = (await config.redirects()).filter((r) => /^https?:/.test(r.destination)).map((r) => r.source);
    expect(out).toEqual(['/keyhole/:path*']);
  });
});
