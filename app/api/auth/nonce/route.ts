import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';
import rateLimit from '@/lib/rate-limit';
import { getClientIP } from '@/lib/security/rateLimiter';
import { retryIn } from '@/lib/security/retryAfter';

export const dynamic = 'force-dynamic';

const limiter = rateLimit({ name: 'auth-nonce', interval: 60 * 1000 });

/**
 * A random value for one sign-in, so a signature cannot be used twice.
 */
export async function GET(req: Request) {
    try {
        const ip = getClientIP(req);
        try {
            await limiter.check(20, ip); // 20 a minute for each address
        } catch {
            return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429, headers: retryIn(60) });
        }

        // 1. Generate 32 bytes of cryptographic entropy
        const nonce = crypto.randomBytes(32).toString('hex');
        
        // 2. Strict 2-minute temporal bound
        const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

        // 3. Persist to immutable ledger (SiweNonce)
        await prisma.siweNonce.create({
            data: {
                nonce,
                expiresAt
            }
        });

        // 4. Clear expired nonces asynchronously to prevent database bloat
        // We don't await this so it doesn't block the critical path
        prisma.siweNonce.deleteMany({
            where: { expiresAt: { lt: new Date() } }
        }).catch(() => {});

        return NextResponse.json({ nonce });
    } catch (error) {
        console.error('[NONCE-GENERATOR]  Cryptographic fault:', error);
        return NextResponse.json({ error: 'Failed to generate cryptographic challenge' }, { status: 500 });
    }
}
