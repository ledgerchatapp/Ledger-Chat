/**
 * Design 015, form B (27 Dec 2026, wave 99): «This device is new on your account», once per installation.
 * The device cannot tell a recovery from another device, so the sheet never says «recovered»; it never
 * promises to sign out a phone, and nothing measures communities or reads the wallet.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import type { DeviceSetup } from '@/lib/sync/device-setup';
import { NEW_DEVICE_HERE_KEY, markNewDeviceHereShown, newDeviceHereDue } from '@/lib/sync/new-device-here';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const base: DeviceSetup = { phase: 'none', total: 0, opened: 0, at: 1, history: true, installation: 'abc123' };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };

describe('newDeviceHereDue (015)', () => {
  it('only once a new installation has finished its first run here: ready or partial', () => {
    const s = mem();
    expect(newDeviceHereDue(base, s)).toBe(false);
    expect(newDeviceHereDue({ ...base, phase: 'opening' }, s)).toBe(false);
    expect(newDeviceHereDue({ ...base, phase: 'ready' }, s)).toBe(true);
    expect(newDeviceHereDue({ ...base, phase: 'partial' }, s)).toBe(true);
    expect(newDeviceHereDue({ ...base, phase: 'bogus' as DeviceSetup['phase'] }, s)).toBe(false);
  });

  it('never without the installation id (a device that already had the account sets none)', () => {
    const s = mem();
    expect(newDeviceHereDue({ ...base, phase: 'ready', installation: undefined }, s)).toBe(false);
    expect(newDeviceHereDue({ ...base, phase: 'ready', installation: '  ' }, s)).toBe(false);
  });

  it('once per installation: the mark keeps it away, another installation is asked again', () => {
    const s = mem();
    const ready: DeviceSetup = { ...base, phase: 'ready' };
    expect(markNewDeviceHereShown('abc123', s, 42)).toBe(true);
    expect(s.m.get(NEW_DEVICE_HERE_KEY('abc123'))).toBe('42');
    expect(newDeviceHereDue(ready, s)).toBe(false);
    expect(newDeviceHereDue({ ...ready, phase: 'partial' }, s)).toBe(false);
    expect(newDeviceHereDue({ ...ready, installation: 'other' }, s)).toBe(true);
    expect(markNewDeviceHereShown('', s)).toBe(false);
  });

  it('blocked storage or offline: not shown (it could not be kept to once, or nothing is true yet)', () => {
    const ready: DeviceSetup = { ...base, phase: 'ready' };
    expect(newDeviceHereDue(ready, null)).toBe(false);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(newDeviceHereDue(ready, throwing)).toBe(false);
    expect(markNewDeviceHereShown('abc123', throwing)).toBe(false);
    expect(newDeviceHereDue(ready, mem(), false)).toBe(false);
  });

  it('the hook gives the installation only to a fresh run, and the mark is set before the sheet is drawn', () => {
    const hook = read('hooks/useOwnDevicesCoverage.ts');
    expect(hook).toMatch(/if \(fresh\) setDeviceSetup\(\{ phase: 'opening'[^\n]*installation: normInstallation\(/);
    const c = read('components/link/NewDeviceHere.tsx');
    expect(c).toMatch(/if \(markNewDeviceHereShown\(String\(s\.installation\), store\)\) setShown\(s\);/);
  });
});

describe('the sheet (015)', () => {
  const c = read('components/link/NewDeviceHere.tsx');
  const sheet = c.slice(c.indexOf('export function NewDeviceHereSheet('), c.indexOf('function DevicesSheet('));
  const es = JSON.parse(read('lib/i18n/messages/es.json')) as Record<string, string>;

  it('says only what the device knows, through t(): the 030 words, an icon and a word for the chats', () => {
    expect(sheet).toContain("t('This device is new on your account')");
    expect(sheet).toContain('t(FIRST_SYNC_BODY)');
    expect(sheet).toContain('firstSyncView(setup, setup.at)');
    expect(sheet).toContain('<LdStatus kind={view.chatsStatus}>{t(view.chatsWord)}</LdStatus>');
    expect(sheet).toContain("t('Earlier messages')");
    expect(sheet).toContain('<LdSheet open');
  });

  it('never «recovered», «3 of 5», communities or the wallet; never promises to sign out a phone', () => {
    expect(sheet).not.toMatch(/[Rr]ecovered|3 of 5|Communit|[Ww]allet/);
    expect(c).toMatch(/NEW_DEVICE_HERE_NOTE = 'Lost another device\? A linked computer is unlinked in Settings › Linked devices\. A phone with its own passkey cannot be signed out from here\.'/);
    expect(es['This device is new on your account']).toBe('Este dispositivo es nuevo en tu cuenta');
    expect(Object.values(es).join('\n')).not.toContain('Cuenta recuperada');
  });

  it('«Review my devices» opens Settings › Linked devices, the same panel; «Not now» closes; nothing on hover', () => {
    expect(sheet).toContain("t('Review my devices')");
    expect(sheet).toContain("t('Not now')");
    expect(c).toContain('<LinkedDevicesPanel address={wallet} onClose={onClose} />');
    expect(c).not.toMatch(/hover:|onMouseEnter|animate-/);
  });

  it('is mounted once in the chat, beside the 037 notice, and has its harness and shots', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect(v2.split('<NewDeviceHere wallet={address} />').length).toBe(2);
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("param('state') === 'new-device-here'");
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("'/chat?e2e=chatlist&state=new-device-here'");
    expect(shots).toContain("'/chat?e2e=chatlist&state=new-device-here&phase=partial'");
  });

  it('every new text is in the four dictionaries', () => {
    const keys = ['This device is new on your account', 'Review my devices', 'Lost another device? A linked computer is unlinked in Settings › Linked devices. A phone with its own passkey cannot be signed out from here.'];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
