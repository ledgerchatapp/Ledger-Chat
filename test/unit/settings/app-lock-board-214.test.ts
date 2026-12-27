/**
 * Design 214, form A (wave 100, 27 Dec 2026): the app lock with the account's passkey, a curtain on
 * this device. Ficha docs/plan/fichas/214-bloqueo-con-cara-o-huella.md, approved by the operator's
 * delegation (docs/plan/DECISIONES_2026-12-27.md).
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  APP_LOCK_AFTER,
  APP_LOCK_AFTER_LABEL,
  APP_LOCK_AFTER_MS,
  appLockAfter,
  confirmWithPasskey,
  isAppLockAfter,
  lockRpId,
  passkeyLockAvailable,
  passkeyLockOn,
  shouldLockOnReturn,
} from '@/lib/security/app-lock';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { SETTING_EFFECTS } from '@/lib/settings/effects';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);

describe('214: when to lock again', () => {
  it('«When you leave the app» locks on any return', () => {
    expect(shouldLockOnReturn('leave', 1_000, 1_000)).toBe(true);
    expect(shouldLockOnReturn('leave', 1_000, 1_001)).toBe(true);
  });

  it('a period: just before does not lock, the limit and after do', () => {
    for (const a of ['1m', '15m', '1h'] as const) {
      const ms = APP_LOCK_AFTER_MS[a];
      expect(shouldLockOnReturn(a, 0, ms - 1), a).toBe(false);
      expect(shouldLockOnReturn(a, 0, ms), a).toBe(true);
      expect(shouldLockOnReturn(a, 0, ms + 1), a).toBe(true);
    }
  });

  it('a clock that went backwards locks; a page that was never hidden does not', () => {
    expect(shouldLockOnReturn('1h', 10_000, 5_000)).toBe(true);
    expect(shouldLockOnReturn('1h', null, 5_000)).toBe(false);
    expect(shouldLockOnReturn('1h', Number.NaN, 5_000)).toBe(false);
  });

  it('an unknown value is the safest choice', () => {
    expect(appLockAfter('5m')).toBe('leave');
    expect(appLockAfter(undefined)).toBe('leave');
    expect(shouldLockOnReturn('nonsense', 0, 1)).toBe(true);
    expect(isAppLockAfter('15m')).toBe(true);
    expect(isAppLockAfter(15)).toBe(false);
    expect(APP_LOCK_AFTER).toEqual(['leave', '1m', '15m', '1h']);
  });
});

describe('214: where the lock can be', () => {
  it('the relying party of the account passkey', () => {
    expect(lockRpId('ledgerchat.org')).toBe('ledgerchat.org');
    expect(lockRpId('www.ledgerchat.org')).toBe('ledgerchat.org');
    expect(lockRpId('APP.LEDGERCHAT.ORG')).toBe('ledgerchat.org');
    expect(lockRpId('localhost')).toBe('localhost');
    expect(lockRpId('ledgerchat.org.evil.example')).toBe('ledgerchat.org.evil.example');
  });

  it('only a passkey account on a browser with WebAuthn', () => {
    const w = { PublicKeyCredential: function () {}, navigator: { credentials: { get: () => null } } };
    expect(passkeyLockAvailable('0xabc', w, () => true)).toBe(true);
    expect(passkeyLockAvailable('0xabc', w, () => false)).toBe(false);
    expect(passkeyLockAvailable('0xabc', { navigator: { credentials: { get: () => null } } }, () => true)).toBe(false);
    expect(passkeyLockAvailable('0xabc', { PublicKeyCredential: function () {}, navigator: {} }, () => true)).toBe(false);
    expect(passkeyLockAvailable('0xabc', undefined, () => true)).toBe(false);
  });

  it('on only with the switch and a passkey here', () => {
    expect(passkeyLockOn(true, true)).toBe(true);
    expect(passkeyLockOn(true, false)).toBe(false);
    expect(passkeyLockOn(false, true)).toBe(false);
    expect(passkeyLockOn('true', true)).toBe(false);
  });
});

describe('214: asking the system', () => {
  const random = (n: number) => new Uint8Array(n).fill(7);

  it('user verification required, a fresh challenge, the account rpId, no PRF and no credential list', async () => {
    const get = vi.fn(async () => ({}) as Credential);
    expect(await confirmWithPasskey({ get }, 'www.ledgerchat.org', random)).toBe('ok');
    const o = (get.mock.calls[0] as unknown as [CredentialRequestOptions])[0].publicKey!;
    expect(o.userVerification).toBe('required');
    expect(o.rpId).toBe('ledgerchat.org');
    expect((o.challenge as Uint8Array).length).toBe(32);
    expect(o.extensions).toBeUndefined();
    expect(o.allowCredentials).toBeUndefined();
  });

  it('cancelled, unavailable and errors', async () => {
    const throwing = (name: string) => ({ get: async () => { throw Object.assign(new Error(name), { name }); } });
    expect(await confirmWithPasskey({ get: async () => null }, 'ledgerchat.org', random)).toBe('cancelled');
    expect(await confirmWithPasskey(throwing('NotAllowedError'), 'ledgerchat.org', random)).toBe('cancelled');
    expect(await confirmWithPasskey(throwing('AbortError'), 'ledgerchat.org', random)).toBe('cancelled');
    expect(await confirmWithPasskey(throwing('NotSupportedError'), 'ledgerchat.org', random)).toBe('unavailable');
    expect(await confirmWithPasskey(throwing('SecurityError'), 'ledgerchat.org', random)).toBe('unavailable');
    expect(await confirmWithPasskey(throwing('UnknownError'), 'ledgerchat.org', random)).toBe('error');
    expect(await confirmWithPasskey(undefined, 'ledgerchat.org', random)).toBe('unavailable');
  });
});

describe('214: the lock screen', () => {
  it('a title, why, «Unlock» and the way out from another device; never «Skip»', async () => {
    const { PasskeyLock } = await import('@/components/chat/lock/PasskeyLock');
    const html = renderToStaticMarkup(React.createElement(PasskeyLock, { on: true, ready: true, after: 'leave', startLocked: true }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Ledger Chat is locked');
    expect(html).toContain('Confirm it is you with your passkey.');
    expect(html).toContain('>Unlock<');
    expect(html).toContain('turn the lock off from another of your devices in Settings › Security');
    expect(html).not.toMatch(/Skip|Face ID/i);
  });

  it('nothing is drawn while unlocked', async () => {
    const { PasskeyLock } = await import('@/components/chat/lock/PasskeyLock');
    expect(renderToStaticMarkup(React.createElement(PasskeyLock, { on: true, ready: false, after: 'leave' }))).toBe('');
    expect(renderToStaticMarkup(React.createElement(PasskeyLock, { on: false, ready: true, after: 'leave' }))).toBe('');
  });

  it('it imports no key, passkey-root or wallet code, and asks for no PRF', () => {
    for (const f of ['lib/security/app-lock.ts', 'components/chat/lock/PasskeyLock.tsx']) {
      const s = code(f);
      expect(s, f).not.toMatch(/aztec\/wallet\/passkey|aztec\/wallet\/keys|record-passkey|prf/i);
    }
  });

  it('the chat mounts it over everything, without unmounting the chat; the PIN lock stays as it was', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect(v2).toContain('<PasskeyLock on={passkeyLockOn(ledgerSettings?.passkey_lock, passkeyLockAvailable(address))} ready={pxeLoaded} after={ledgerSettings?.app_lock_after} />');
    expect(v2).toContain('if (ledgerSettings?.biometric_lock && pinLockEnabled() && !isBiometricallyUnlocked) {');
  });

  it('the harness draws it', () => {
    expect(read('components/chat/e2e/BrandHarness.tsx')).toContain('passkeylock: () => <PasskeyLock');
    expect(read('scripts/ui/brand-audit.mjs')).toContain(' passkeylock ');
  });
});

describe('214: settings', () => {
  it('two new keys with safe defaults, synced and sanitized', () => {
    expect(DEFAULT_PXE_SETTINGS.passkey_lock).toBe(false);
    expect(DEFAULT_PXE_SETTINGS.app_lock_after).toBe('leave');
    expect(sanitizeSyncedSettings({ passkey_lock: true, app_lock_after: '15m' })).toEqual({ passkey_lock: true, app_lock_after: '15m' });
    expect(sanitizeSyncedSettings({ passkey_lock: 'yes', app_lock_after: '5m' })).toEqual({});
  });

  it('each key has its effect', () => {
    expect(SETTING_EFFECTS.passkey_lock).toMatchObject({ effect: 'components/terminal/LedgerChatV2.tsx' });
    expect(SETTING_EFFECTS.app_lock_after).toMatchObject({ effect: 'components/terminal/LedgerChatV2.tsx' });
  });

  it('Security shows the lock always, honest about what it is, and the period only when it is on', () => {
    const src = code('components/chat/LedgerSettingsFull.tsx');
    const sec = src.slice(src.indexOf("activeTab === 'security' &&"));
    expect(sec).toContain('tr("Lock with your passkey")');
    expect(sec).toContain("It is a curtain on this device, not a replacement for your phone's lock.");
    expect(sec).toContain("onToggle={v => updateSetting('passkey_lock', v)}");
    expect(sec).toContain('disabled={!lockHere}');
    expect(sec).toMatch(/\{lockOn && lockHere && \([\s\S]{0,120}role="radiogroup"/);
    expect(sec).toContain("updateSetting('app_lock_after', o)");
  });
});

describe('214: texts and the map', () => {
  const KEYS = [
    'Lock with your passkey', 'Ask for my passkey', 'When Ledger Chat opens and when you come back to it', 'Only for an account opened with a passkey on this device',
    'When to lock', ...Object.values(APP_LOCK_AFTER_LABEL),
    'Confirm it is you with your passkey. Your system asks for your face, your fingerprint or the device code.',
    'Waiting for your passkey', 'Not unlocked. You can try again.', 'Your passkey could not be checked. Try again.',
    'If your passkey is not on this device, turn the lock off from another of your devices in Settings › Security.',
    'This browser cannot ask for your passkey', 'Ledger Chat is locked', 'Unlock',
  ];
  it('every text is in the four languages', () => {
    for (const [l, d] of dicts) for (const k of KEYS) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('214 is Integrado on the map', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 214 |'))!;
    expect(row).toMatch(/Ola 100[\s\S]*\| Integrado \|$/);
  });
});
