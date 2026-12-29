import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { postBodyColumns } from '@/lib/communities/postBody';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('SEG-C2 / SEG-H4 retired billing + dev routes', () => {
  const routes = ['/api/payment/confirm', '/api/payment/create-subscription', '/api/payment/portal',
    '/api/payments/checkout', '/api/payments/provision-owner', '/api/payments/customer-portal',
    '/api/dev/deploy', '/api/admin/launch-checklist', '/api/admin/logout'];
  it.each(routes)('%s answers 410 in middleware and its handler is gone', (r) => {
    expect(isRetiredApiRoute(r)).toBe(true);
    expect(() => read(`app${r}/route.ts`)).toThrow();
  });
  it('checkout is no longer public and no client-set price survives', () => {
    expect(read('middleware.ts')).not.toMatch(/'\/api\/payments\/checkout'/);
    expect(read('next.config.js')).not.toMatch(/Content-Security-Policy-Report-Only', value/);
  });
});

describe('SEG-C3 community posts store no client HTML', () => {
  it.each(['<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '"><script>alert(1)</script>'])('neutralises %s', (payload) => {
    const cols = postBodyColumns(payload)!;
    expect(cols.contentHtml).not.toMatch(/[<>"]/);
    expect(cols.content).toBe(payload);
  });
  it('rejects empty bodies and ignores client contentHtml', () => {
    expect(postBodyColumns('   ')).toBeNull();
    for (const f of ['app/api/chat/communities/posts/route.ts', 'app/api/chat/communities/[id]/posts/route.ts']) {
      const s = read(f);
      expect(s).toMatch(/postBodyColumns/);
      expect(s).not.toMatch(/contentHtml:\s*(html|contentHtml)/);
    }
    expect(read('components/communities/CommunityReader.tsx')).not.toMatch(/contentHtml: body/);
  });
});
