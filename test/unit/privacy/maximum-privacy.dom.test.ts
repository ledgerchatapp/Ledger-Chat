// @vitest-environment jsdom
/** Settings › Privacy › Maximum privacy (30 Dec 2026): the rules, the screen with real taps, and the rows that no one could open. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MaximumPrivacyPanel } from '@/components/chat/settings/MaximumPrivacyPanel';
import { readDictionary } from '@/lib/i18n/fragments';
import { MAXIMUM_PRIVACY, goBack, maximumMissing, maximumPrivacyKeys, readBefore, turnOnMaximum } from '@/lib/privacy/maximum';
import { SETTING_EFFECTS } from '@/lib/settings/effects';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';
import { DEFAULT_PXE_SETTINGS, type LedgerProtocolSettings } from '@/lib/settings/schema';

type S = Partial<LedgerProtocolSettings>;
const fresh = (over: S = {}): S => ({ ...DEFAULT_PXE_SETTINGS, ...over });

describe('the rules', () => {
  it('after turning it on nothing is missing, whatever the settings were', () => {
    const loose: S = {
      privacy_last_seen: 'everybody', show_read_receipts: true, typing_indicators: true, link_previews: true, hide_notification_content: false,
      notification_show_sender: true, webrtc_ip_masking: false, privacy_profile_photo: 'everybody', privacy_bio: 'everybody',
      privacy_group_invites: 'everybody', g8_privacy_shield: false, anti_screenshot: false,
    };
    for (const s of [fresh(), fresh(loose), {}, loose]) {
      const after = { ...s, ...turnOnMaximum(s).set };
      expect(maximumMissing(after).map((i) => i.id)).toEqual([]);
      expect(turnOnMaximum(after)).toEqual({ set: {}, before: {} });
    }
    expect(maximumMissing(fresh(loose))).toHaveLength(MAXIMUM_PRIVACY.length);
  });
  it('a stricter choice of the person stays: «Nobody» is not opened to contacts', () => {
    const { set } = turnOnMaximum(fresh({ privacy_profile_photo: 'nobody', privacy_group_invites: 'nobody', privacy_bio: 'everybody' }));
    expect(set).toMatchObject({ privacy_bio: 'contacts' });
    expect(set).not.toHaveProperty('privacy_profile_photo');
    expect(set).not.toHaveProperty('privacy_group_invites');
  });
  it('going back gives what was there, except what was changed by hand since', () => {
    const was = fresh({ show_read_receipts: true, link_previews: true });
    const { set, before } = turnOnMaximum(was);
    const now = { ...was, ...set, link_previews: true }; // turned on again by hand
    expect({ ...now, ...goBack(now, before) }).toEqual(was);
    expect(goBack(now, before)).not.toHaveProperty('link_previews');
  });
  it('a damaged or foreign copy of how it was changes nothing else', () => {
    const now = { ...fresh(), ...turnOnMaximum(fresh()).set };
    expect(goBack(now, { displayName: 'x', biometric_lock: true, show_read_receipts: 'yes' } as any)).toEqual({});
  });
  it('it deletes nothing and locks nothing', () => {
    const touched = Object.keys(Object.assign({}, ...MAXIMUM_PRIVACY.map((i) => i.set)));
    for (const k of ['auto_delete_timer', 'burn_on_read', 'biometric_lock', 'passkey_lock']) expect(touched).not.toContain(k);
  });
  it('each setting is one that the devices share and that does something', () => {
    const all: S = Object.assign({}, ...MAXIMUM_PRIVACY.map((i) => i.set));
    expect(sanitizeSyncedSettings(all)).toEqual(all);
    for (const k of Object.keys(all)) expect(SETTING_EFFECTS[k as keyof LedgerProtocolSettings], k).toHaveProperty('effect');
  });
  it('every text is in the four languages', () => {
    for (const lang of ['es', 'de', 'ru', 'zh'] as const) {
      const d = readDictionary(lang);
      for (const k of maximumPrivacyKeys()) expect(d[k], `${lang}: ${k}`).toBeTruthy();
    }
  });
});

describe('the screen', () => {
  let root: Root, host: HTMLElement, now: S;
  const ME = '0x' + 'a'.repeat(40);
  function Screen({ start }: { start: S }) {
    const [s, set] = useState(start);
    now = s;
    return React.createElement(MaximumPrivacyPanel, { account: ME, settings: s, onChange: (m: S) => set((v) => ({ ...v, ...m })), onClose: vi.fn() });
  }
  const show = (start: S) => act(async () => { root.render(React.createElement(Screen, { start, key: Math.random() })); });
  const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text);
  const tap = (text: string) => act(async () => { button(text)!.click(); });

  beforeEach(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; localStorage.clear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
  afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

  it('says how many are in place, turns on the rest, and goes back', async () => {
    const start = fresh();
    await show(start);
    const done = MAXIMUM_PRIVACY.length - maximumMissing(start).length;
    expect(host.querySelector('[role=status]')!.textContent).toBe(`${done} of ${MAXIMUM_PRIVACY.length} in place`);
    expect(button('Go back to how it was')).toBeUndefined();
    await tap('Turn everything on');
    expect(maximumMissing(now)).toEqual([]);
    expect(host.querySelector('[role=status]')!.textContent).toBe('Everything is in place.');
    expect(host.querySelectorAll('[data-on="false"]')).toHaveLength(0);
    expect(button('Turn everything on')).toBeUndefined();
    await tap('Go back to how it was');
    expect(now).toEqual(start);
    expect(readBefore(ME)).toBeNull();
  });
  it('turned on, one thing loosened and turned on again: it still remembers the first time', async () => {
    await show(fresh());
    await tap('Turn everything on');
    const loosened = { ...now, show_read_receipts: true };
    await show(loosened);
    await tap('Turn everything on');
    await tap('Go back to how it was');
    expect(now).toEqual(fresh());
  });
  it('says what it does not hide', async () => {
    await show(fresh());
    expect(host.textContent).toContain('This does not hide everything.');
  });
});

describe('Settings › Privacy', () => {
  const src = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
  const tab = src.slice(src.indexOf("activeTab === 'privacy' &&"), src.indexOf("activeTab === 'notifications' &&"));
  it('opens the photo, the info and the group invites, which the server obeyed and no row opened', () => {
    for (const k of ['privacy_profile_photo', 'privacy_bio', 'privacy_group_invites']) expect(tab).toContain(`['${k}',`);
    expect(tab).toContain('onTap={() => setModal(key)}');
    expect(tab).toContain("setModal('maximum_privacy')");
  });
});
