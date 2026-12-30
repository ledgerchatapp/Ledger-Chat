/** A payment notice is accepted only with a real secret (31 Dec 2026): with an empty one, anybody could sign it. */
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ add: vi.fn(async () => undefined), signature: '' }));
vi.mock('@/lib/queues/bullmq', () => ({ stripeQueue: { add: h.add } }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'stripe-signature': h.signature }) }));
import { POST } from '@/app/api/webhooks/stripe/route';

const body = JSON.stringify({ id: 'evt_1', object: 'event', type: 'checkout.session.completed', data: { object: {} } });
const send = (signedWith: string) => {
  const t = Math.floor(Date.now() / 1000); h.signature = `t=${t},v1=${createHmac('sha256', signedWith).update(`${t}.${body}`).digest('hex')}`;
  return POST(new Request('http://localhost/api/webhooks/stripe', { method: 'POST', body }));
};
afterEach(() => { vi.unstubAllEnvs(); h.add.mockClear(); });

describe('/api/webhooks/stripe', () => {
  it.each(['', '  '])('refuses everything while its secret is "%s"', async (secret) => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', secret); expect((await send(secret)).status).toBe(503); expect(h.add).not.toHaveBeenCalled();
  });
  it('with a secret, takes what is signed with it and nothing else', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_a_real_one'); vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await send('another')).status).toBe(400); expect(h.add).not.toHaveBeenCalled();
    expect((await send('whsec_a_real_one')).status).toBe(200); expect(h.add).toHaveBeenCalledTimes(1);
  });
});
