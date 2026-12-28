/**
 * The pages that open with no network have to pass both doors: the server's (middleware.ts) and the app's (components/layout/TitaniumGate.tsx).
 * When the second one did not know them it sent whoever had no session to /connect, which without a network does not open either.
 */
import { describe, expect, it, vi } from 'vitest';
vi.mock('wagmi', () => ({ useAccount: () => ({}) }));
import { isPublicPath as serverLets } from '@/middleware';
import { isPublicPath as appLets } from '@/components/layout/TitaniumGate';

describe('pages for when there is no network', () => {
  it.each(['/nearby', '/direct', '/guess'])('%s opens without asking who it is', (page) => {
    expect(serverLets(page)).toBe(true);
    expect(appLets(page)).toBe(true);
    expect(appLets(`${page}x`)).toBe(false);
  });
});
