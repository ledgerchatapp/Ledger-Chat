/** Every XMTP package is pinned to an exact version that somebody reviewed (moved here on 29 Dec 2026 from pxe_boundary_security). */
import { describe, expect, it } from 'vitest';

describe('XMTP packages', () => {
  it('every XMTP package is pinned to an exact, reviewed version', async () => {
    // 5.2.0 is the SDK in the chat today. The npm alias @xmtp/browser-sdk-v8 (SDK 8.0.0, for the
    // self-hosted backend) was added on 13 Dec 2026 with the operator's go (docs/xmtp/SELF_HOSTED_MIGRATION.md,
    // M3). Until 17 Dec 2026 this test only matched /5\.2\.0/, which failed on that alias and would
    // also have accepted a range such as "^5.2.0". Now: an exact allow-list, no ranges, no new
    // @xmtp package without updating it here.
    const fs = await import('fs');
    const path = await import('path');
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'));
    const allDeps: Record<string, string> = {
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
      ...(pkg.optionalDependencies ?? {}),
    };
    const PINNED: Record<string, string> = {
      '@xmtp/browser-sdk': '5.2.0',
      '@xmtp/browser-sdk-v8': 'npm:@xmtp/browser-sdk@8.0.0',
      // The engine that SDK 5.2.0 already brings, at the same version and the same bytes. Named here since 2 Jan 2027: the last collection
      // opens it without the SDK (lib/wire/import/collect.worker.ts), over the databases that it wrote, so the two have to go together.
      '@xmtp/wasm-bindings': '1.6.6',
    };
    const xmtpEntries = Object.entries(allDeps).filter(([k]) => k.toLowerCase().includes('xmtp'));
    for (const [name, version] of xmtpEntries) {
      expect(PINNED[name], `XMTP package ${name} is not in the reviewed allow-list`).toBeDefined();
      expect(version, `XMTP package ${name} must be exactly ${PINNED[name]}, found: ${version}`).toBe(PINNED[name]);
    }
    // The lockfile resolves the same exact versions.
    const lock = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package-lock.json'), 'utf-8'));
    expect(lock.packages?.['node_modules/@xmtp/browser-sdk']?.version).toBe('5.2.0');
    expect(lock.packages?.['node_modules/@xmtp/browser-sdk-v8']?.version).toBe('8.0.0');
    expect(lock.packages?.['node_modules/@xmtp/wasm-bindings']?.version).toBe('1.6.6');
    expect(lock.packages?.['node_modules/@xmtp/browser-sdk']?.dependencies?.['@xmtp/wasm-bindings']).toBe('1.6.6');
  });
});
