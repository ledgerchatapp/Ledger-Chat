/**
 * Who a request is (lib/security/requireWallet.ts): only the session says it. That every route asks is in
 * route-perimeter.test.ts, and that nobody reads or changes what belongs to somebody else is checked against the real app and
 * database by scripts/audit/matriz-autorizacion.mjs (.github/workflows/access-matrix.yml).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const linked = vi.hoisted(() => ({ walletAddress: null as string | null }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { authUser: { findUnique: async () => linked } } }));

import { getSession } from '@/lib/session';
import { requireWallet } from '@/lib/security/requireWallet';

const MINE = `0x${'Aa'.repeat(20)}`;
const THEIRS = `0x${'bb'.repeat(20)}`;
const EMAIL_USER = '3f1c2b5e-8d6a-4c1f-9b7e-2a5d8c4e6f10';
const session = (userId: string | null) => vi.mocked(getSession).mockResolvedValue(userId === null ? null : ({ userId, email: '', type: 'access' } as never));
/** It says it is somebody else in every place where a caller can write. */
const claiming = () => new Request(`http://localhost/api/chat/contacts?address=${THEIRS}&walletAddress=${THEIRS}`, {
  method: 'POST',
  headers: { 'x-wallet-address': THEIRS, 'x-web3-address': THEIRS, cookie: `system_handshake=${THEIRS}` },
  body: JSON.stringify({ walletAddress: THEIRS, userId: THEIRS }),
});

describe('requireWallet', () => {
  beforeEach(() => { linked.walletAddress = null; });

  it('refuses without a session, whatever the request says', async () => {
    session(null);
    const r = await requireWallet(claiming());
    expect(r.walletAddress).toBeUndefined();
    expect(r.errorResponse?.status).toBe(401);
  });
  it('is the wallet of the session, in lower case, and never the one that the request names', async () => {
    session(MINE);
    const r = await requireWallet(claiming());
    expect(r.errorResponse).toBeUndefined();
    expect(r.walletAddress).toBe(MINE.toLowerCase());
  });
  it('is the wallet linked to an account with email', async () => {
    session(EMAIL_USER);
    linked.walletAddress = MINE;
    expect(await requireWallet(claiming())).toMatchObject({ walletAddress: MINE.toLowerCase(), userId: EMAIL_USER, isEmailUser: true });
  });
  it('refuses an account with email and no wallet', async () => {
    session(EMAIL_USER);
    expect((await requireWallet(claiming())).errorResponse?.status).toBe(403);
  });
  it('refuses a session that is neither', async () => {
    session('admin');
    expect((await requireWallet(claiming())).errorResponse?.status).toBe(401);
  });
});
