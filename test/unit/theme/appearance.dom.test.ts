// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APPEARANCE_KEY, BOOT_SCRIPT, CHOSEN_HERE_KEY, THEME_COLOR, appearanceFromAccount, applyAppearance, chooseHere, chosenHere, currentAppearance, darkHere, onAppearance, toldToAccount } from '@/lib/theme/appearance';

const html = document.documentElement;
/** The page opens: the script of the <head>, as the browser runs it. */
const open = () => {
  html.removeAttribute('data-theme');
  // eslint-disable-next-line no-eval -- our own constant, run as the page runs it
  window.eval(BOOT_SCRIPT);
};
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#fff9f2"><link rel="icon" href="/favicon.svg?v=1" type="image/svg+xml">';
  html.setAttribute('data-theme', 'light');
  html.removeAttribute('data-theme-turning');
});

describe('before the first paint', () => {
  it('is light for everybody who has chosen nothing', () => { open(); expect(currentAppearance()).toBe('light'); });

  it('does not read the old settings, which have said dark for a year on light devices', () => {
    localStorage.setItem('ledger-settings', JSON.stringify({ state: { theme: 'dark' } }));
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('ui-store', JSON.stringify({ state: { theme: 'system' } }));
    open(); expect(currentAppearance()).toBe('light');
  });

  it('is dark at once for who chose it, and light for a value that is not one', () => {
    localStorage.setItem(APPEARANCE_KEY, 'dark'); open(); expect(currentAppearance()).toBe('dark');
    for (const broken of ['DARK', 'true', '{"v":"dark"}', '']) { localStorage.setItem(APPEARANCE_KEY, broken); open(); expect(currentAppearance(), broken).toBe('light'); }
  });

  it('opens without storage', () => {
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
    try { open(); expect(currentAppearance()).toBe('light'); expect(() => applyAppearance('dark')).not.toThrow(); expect(currentAppearance()).toBe('dark'); } finally { Object.defineProperty(window, 'localStorage', real); }
  });

  it('is the first thing of the <head>, with the nonce of the page', () => {
    const layout = fs.readFileSync('app/layout.tsx', 'utf8'), head = layout.slice(layout.indexOf('<head'));
    expect(head).toMatch(/<script[^>]*nonce=\{[^}]+\}[^>]*dangerouslySetInnerHTML=\{\{ __html: BOOT_SCRIPT \}\}/);
    expect(head.slice(head.indexOf('<script'), head.indexOf('/>', head.indexOf('<script')))).toContain('BOOT_SCRIPT');
  });
});

describe('the bar of the browser and the icon of the tab', () => {
  const bar = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content'), icon = () => document.querySelector('link[rel="icon"]')!.getAttribute('href');
  it('follow the mode, both ways', async () => {
    open(); await tick();
    applyAppearance('dark'); await tick();
    expect(bar()).toBe(THEME_COLOR.dark); expect(icon()).toBe('/favicon-dark.svg');
    applyAppearance('light'); await tick();
    expect(bar()).toBe(THEME_COLOR.light); expect(icon()).toBe('/favicon.svg?v=1');
  });
  it('a page with a bar of its own colour keeps it', async () => {
    document.head.innerHTML = '<meta name="theme-color" content="#c8fa00">';
    open(); applyAppearance('dark'); await tick();
    expect(bar()).toBe('#c8fa00');
  });
});

describe('the choice', () => {
  it('is kept on the device, and the page turns without anything fading', async () => {
    applyAppearance('dark');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('dark'); expect(currentAppearance()).toBe('dark');
    expect(html.hasAttribute('data-theme-turning')).toBe(true);
    await new Promise((r) => setTimeout(r, 80)); expect(html.hasAttribute('data-theme-turning')).toBe(false);
  });

  it('made before signing in wins over the one of the account, until the account has been told', () => {
    chooseHere('dark'); expect(chosenHere()).toBe('dark');
    appearanceFromAccount('light'); expect(currentAppearance()).toBe('dark');
    toldToAccount(); expect(chosenHere()).toBeNull();
    appearanceFromAccount('light'); expect(currentAppearance()).toBe('light'); // another device changed it
  });

  it('never made is never imposed: each device keeps its own', () => {
    applyAppearance('dark');
    for (const none of ['', undefined, null, 'system', 7]) { appearanceFromAccount(none); expect(currentAppearance()).toBe('dark'); }
  });

  it('is told to who paints by itself, and a piece that stays as it is is never dark', async () => {
    const told = vi.fn(), stop = onAppearance(told);
    applyAppearance('dark'); await tick(); expect(told).toHaveBeenCalledTimes(1);
    stop(); applyAppearance('light'); await tick(); expect(told).toHaveBeenCalledTimes(1);
    applyAppearance('dark');
    document.body.innerHTML = '<p id="a"></p><div data-tone="fixed"><p id="b"></p></div>';
    expect([darkHere(document.getElementById('a')!), darkHere(document.getElementById('b')!)]).toEqual([true, false]);
  });

  it('goes away with "Delete all data"', () => {
    const wipe = fs.readFileSync('lib/settings/localWipe.ts', 'utf8');
    for (const k of [APPEARANCE_KEY, CHOSEN_HERE_KEY]) expect(k.startsWith('ledger_')).toBe(true);
    expect(wipe).toContain('ledger_');
  });
});

describe('with an account', () => {
  const who = '0x' + 'a'.repeat(40);
  beforeEach(() => { vi.resetModules(); globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as never; });
  const engine = async () => (await import('@/lib/wallet/SettingsEnginePXE')).pxeEngine;

  it('has nothing chosen at first, and opening it changes nothing', async () => {
    const e = await engine(); applyAppearance('dark'); await e.mountNode(who); await tick();
    expect(e.get(who).appearance).toBe(''); expect(currentAppearance()).toBe('dark');
  });
  it('takes what was chosen on the pages without an account', async () => {
    chooseHere('dark'); const e = await engine(); await e.mountNode(who); await new Promise((r) => setTimeout(r, 30));
    expect(e.get(who).appearance).toBe('dark'); expect(localStorage.getItem(CHOSEN_HERE_KEY)).toBeNull();
  });
  it('refuses a mode that does not exist', async () => {
    const { sanitizeSyncedSettings } = await import('@/lib/settings/sanitize');
    expect(sanitizeSyncedSettings({ appearance: 'dark' }).appearance).toBe('dark');
    expect(sanitizeSyncedSettings({ appearance: 'midnight' }).appearance).not.toBe('midnight');
  });
});

describe('there is one switch', () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|css)$/.test(p)) files.push(p); } };
  ['app', 'components', 'lib'].forEach(walk);
  const code = (p: string) => fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

  it('only lib/theme/appearance.ts writes data-theme on the page', () => {
    const writes = files.filter((f) => /documentElement[^;\n]*(setAttribute\(\s*['"]data-theme['"]|dataset\.theme\s*=|classList\.(add|toggle)\(\s*['"]dark['"])/.test(code(f)) || /root\.setAttribute\(\s*['"]data-theme['"]/.test(code(f)));
    expect(writes).toEqual([]);
  });
  it('nothing follows what the device prefers, nor the class of Tailwind', () => {
    const asks = files.filter((f) => !/components\/(liquid-glass|games?|play)\//.test(f) && /prefers-color-scheme/.test(code(f)));
    expect(asks).toEqual([]);
    expect(files.filter((f) => f.endsWith('.tsx') && /["'`\s]dark:[a-z]/.test(code(f)))).toEqual([]);
  });
  it('can be found in Settings and at the foot of the public pages', () => {
    expect(fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8')).toContain('<AppearancePicker account={myAddress} />');
    for (const f of ['components/landing/site/Chrome.tsx', 'components/landing/v2/SiteFooter.tsx']) expect(fs.readFileSync(f, 'utf8')).toContain('<AppearanceSwitch label={t("Dark mode")} />');
  });
  it('its words are in the five languages', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) { const m = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.d/claude-modo-oscuro.json`, 'utf8')); for (const k of ['Dark mode', 'Light mode', 'Light or dark']) expect(m[k], `${l} ${k}`).toBeTruthy(); }
  });
});
