/**
 * Design 015, form B (wave 99, 27 Dec 2026): «New device on your account», once, on the new device
 * itself after its first run. Ficha docs/plan/fichas/015-recuperacion-completada.md, approved by the
 * operator's delegation (docs/plan/DECISIONES_2026-12-27.md).
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DeviceSetup } from '@/lib/sync/device-setup';
import {
  NEW_DEVICE_SHEET_KEY,
  NEW_DEVICE_SHEET_MAX,
  NEW_DEVICE_SHEET_NOTE,
  markNewDeviceSheetShown,
  newDeviceSheetDue,
  newDeviceSheetShown,
  newDeviceSheetView,
} from '@/lib/sync/new-device-sheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const S = (phase: DeviceSetup['phase'], over: Partial<DeviceSetup> = {}): DeviceSetup => ({ phase, total: 26, opened: 26, at: 1_000, history: true, ...over });

function memory(initial?: string) {
  const m = new Map<string, string>();
  if (initial !== undefined) m.set(NEW_DEVICE_SHEET_KEY, initial);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}
const ANA = '0xAbC0000000000000000000000000000000000001';

describe('015: when the sheet is due', () => {
  it('only after this tab saw the first run start, and once it ended in ready or partial', () => {
    expect(newDeviceSheetDue(S('ready'), true, false)).toBe(true);
    expect(newDeviceSheetDue(S('partial'), true, false)).toBe(true);
  });

  it('never on none or while opening', () => {
    expect(newDeviceSheetDue(S('none'), true, false)).toBe(false);
    expect(newDeviceSheetDue(S('opening'), true, false)).toBe(false);
  });

  it('never on a device that already had the account: it never sees «opening»', () => {
    expect(newDeviceSheetDue(S('ready'), false, false)).toBe(false);
    expect(newDeviceSheetDue(S('partial'), false, false)).toBe(false);
  });

  it('once: a run tried again does not bring it back', () => {
    expect(newDeviceSheetDue(S('partial'), true, true)).toBe(false);
    expect(newDeviceSheetDue(S('ready'), true, true)).toBe(false);
  });
});

describe('015: what it says', () => {
  it('the chats with the words of design 030, the earlier messages honestly', () => {
    expect(newDeviceSheetView(S('ready'))).toEqual({ chatsStatus: 'ok', chatsWord: 'Ready here', earlier: 'They arrive when another of your devices is open.' });
    expect(newDeviceSheetView(S('partial', { history: false }))).toEqual({ chatsStatus: 'warn', chatsWord: 'Not all yet', earlier: 'They stay on your other devices. New ones arrive here.' });
  });

  it('a ready state long past still has its words (the 12 s of the desktop panel do not apply)', () => {
    expect(newDeviceSheetView(S('ready', { at: 1 }))?.chatsWord).toBe('Ready here');
  });

  it('nothing to say on none or opening', () => {
    expect(newDeviceSheetView(S('none'))).toBeNull();
    expect(newDeviceSheetView(S('opening'))).toBeNull();
  });

  it('the note never promises to disconnect a phone', () => {
    expect(NEW_DEVICE_SHEET_NOTE).toContain('A linked computer is unlinked in Settings › Linked devices.');
    expect(NEW_DEVICE_SHEET_NOTE).toContain('A phone with its own passkey cannot be signed out from here.');
  });
});

describe('015: the mark on this browser', () => {
  it('per account, case-insensitive', () => {
    const s = memory();
    expect(newDeviceSheetShown(ANA, s)).toBe(false);
    markNewDeviceSheetShown(ANA, s);
    expect(newDeviceSheetShown(ANA.toLowerCase(), s)).toBe(true);
    expect(newDeviceSheetShown('0x0000000000000000000000000000000000000002', s)).toBe(false);
  });

  it('no account: never shown (treated as shown) and nothing written', () => {
    const s = memory();
    expect(newDeviceSheetShown(null, s)).toBe(true);
    markNewDeviceSheetShown('', s);
    expect(s.m.size).toBe(0);
  });

  it('a broken or foreign value reads as empty; at most NEW_DEVICE_SHEET_MAX accounts, the oldest go first', () => {
    expect(newDeviceSheetShown(ANA, memory('{nope'))).toBe(false);
    expect(newDeviceSheetShown(ANA, memory('{"a":1}'))).toBe(false);
    const s = memory();
    for (let i = 0; i < NEW_DEVICE_SHEET_MAX + 5; i++) markNewDeviceSheetShown(`0x${i.toString(16).padStart(40, '0')}`, s);
    const list = JSON.parse(s.m.get(NEW_DEVICE_SHEET_KEY)!);
    expect(list).toHaveLength(NEW_DEVICE_SHEET_MAX);
    expect(newDeviceSheetShown(`0x${'0'.repeat(40)}`, s)).toBe(false);
  });

  it('blocked storage does not throw', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(newDeviceSheetShown(ANA, blocked)).toBe(false);
    expect(() => markNewDeviceSheetShown(ANA, blocked)).not.toThrow();
  });
});

describe('015: the sheet', () => {
  const src = code('components/chat/list/NewDeviceSheet.tsx');

  it('every text goes through tr(), and none of the board\'s untrue lines is there', () => {
    for (const k of ['New device on your account', 'Chats', 'Earlier messages', 'Review my devices', 'Not now', 'Linked devices']) expect(src, k).toContain(`tr('${k}')`);
    expect(src).toContain('tr(FIRST_SYNC_BODY)');
    expect(src).toContain('tr(NEW_DEVICE_SHEET_NOTE)');
    expect(src).not.toMatch(/recover|Wallet|Communit|3 of 5/i);
  });

  it('the state is an icon and a word, nothing on hover, and Review opens Linked devices', () => {
    expect(src).toContain('<LdStatus kind={view.chatsStatus}>');
    expect(src).not.toMatch(/hover:|onMouseEnter/);
    expect(src).toContain('<LinkedDevicesPanel address={address} onClose={close} />');
    expect(src).toContain("e.key === 'Escape'");
  });

  it('it marks itself shown before it opens, and only when due', () => {
    expect(src).toMatch(/newDeviceSheetDue\(setup, sawOpening\.current, newDeviceSheetShown\(address\)\)[\s\S]{0,80}markNewDeviceSheetShown\(address\);\s*setOpen\(true\)/);
  });

  it('the chat list mounts it; the harness and the shots have it', () => {
    expect(read('components/terminal/LedgerChatV2.tsx')).toMatch(/<SyncStatusStrip \/>[\s\S]{0,200}<NewDeviceSheet address=\{address\} \/>/);
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("if (st === 'new-device') return { phase: 'ready'");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-chatlist-new-device', '/chat?e2e=chatlist&state=new-device']");
  });

  it('it touches no key, passkey or sign-in code', () => {
    expect(src).not.toMatch(/passkey\.ts|keys\.ts|finishSignIn|wallet/i);
  });
});

describe('015: texts and the map', () => {
  it('the new texts are in the four languages', () => {
    for (const [l, d] of dicts) for (const k of ['Review my devices', NEW_DEVICE_SHEET_NOTE, 'New device on your account', 'Not now']) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('015 is Integrado on the map', () => {
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 015 |'))!;
    expect(row).toMatch(/Ola 99[\s\S]*\| Integrado \|$/);
  });
});
