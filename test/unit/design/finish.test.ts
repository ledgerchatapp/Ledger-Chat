/**
 * 30 Dec 2026: what scripts/ui/visual-audit.mjs found besides the QR code, held here because that one needs a browser and a build.
 * Each line is a fault that was on the site. docs/audit/VERIFICATION_2026-12-30_LOGO_Y_VISIBILIDAD.md
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { ECOSYSTEM } from '@/lib/landing/chapters';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('screens that look finished', () => {
  it('Settings is edge to edge on a computer, as the chat: no round corners against the window', () => {
    const root = read('components/chat/LedgerSettingsFull.tsx').match(/data-testid="settings-root"[\s\S]*?className=\{`([^`]*)`\}/)![1];
    expect(root).toContain("'absolute inset-0 z-[200]'");
    expect(root).not.toMatch(/rounded-|md:border|shadow-/);
    // The harness has the containers of the chat, or it hides what people see.
    const box = read('components/chat/surface/ChatSurface.tsx').match(/<div data-glyph-anchor className="([^"]+)"/)![1];
    expect(read('components/chat/e2e/SettingsHarness.tsx')).toContain(`<div data-glyph-anchor className="${box}"`);
  });

  it('a drop-down keeps the arrow of the device, and the one of the language draws its own', () => {
    const plain = read('app/globals.css').match(/([^{}]*)\{\s*-webkit-appearance: none;/)![1].replace(/\/\*[\s\S]*?\*\//g, '');
    expect(plain).toContain('textarea');
    expect(plain).not.toMatch(/\bselect\b/);
    const language = read('components/i18n/LanguageSelect.tsx');
    expect(language).toMatch(/appearance-none[^"]*pr-8/);
    expect(language).toMatch(/<\/select>[\s\S]*<svg aria-hidden="true"[^>]*pointer-events-none/);
  });

  it('the board of the human check fits its frame, border included', () => {
    const css = read('components/connect/HumanGateCard.module.css');
    const px = (rule: string, prop: string) => Number(css.match(new RegExp(`\\n\\${rule} \\{[^}]*?\\n  ${prop}: (\\d+)px`))![1]);
    for (const side of ['width', 'height']) expect(px('.boardWrap', side) - 2).toBe(px('.board', side));
    expect(px('.board', 'border-radius')).toBe(px('.boardWrap', 'border-radius') - 1);
  });

  it('an app the icon service does not know shows its letter, not a grey arrow', () => {
    const icon = Object.fromEntries(ECOSYSTEM.apps.map((a) => [a.slug, a.icon]));
    for (const slug of ['aztecscan', 'galactica', 'nulo', 'nyx', 'olla']) expect(icon[slug], slug).toBe('');
  });

  it('/brief asks for the translation of each thing in its list, and its columns can be narrower than a long word', () => {
    expect(read('app/brief/page.tsx')).toMatch(/c\.items\.map\(\(i\) => t\(i\)\)/);
    expect(read('app/brief/brief.module.css')).toMatch(/max-width: 820px[\s\S]*minmax\(0, 1fr\)/);
  });

  it('the labels of a table on a phone are in the language of the page', () => {
    // On a phone the head of the table is gone and each cell says its own (data-k, ::before): it was written, not asked for.
    for (const f of ['app/security/page.tsx', 'app/trust/page.tsx', 'components/landing/site/SiteLanding.tsx']) expect(read(f).match(/<td data-k="[^"]+"/g), f).toBeNull();
    for (const said of ['{t(m.label)}', '{t(m.detail)}', 't(m.value)']) expect(read('components/protocol/ProtocolDashboard.tsx')).toContain(said);
  });

  it('on a phone held sideways the note of the stickers leaves them their place, and the one of the GIFs stays', () => {
    const tray = read('components/chat/ExpressionPicker.tsx');
    expect(tray).toMatch(/data-testid="expression-note" className=\{`[^`]*\$\{tab === 'sticker' \? '\[@media\(max-height:500px\)\]:hidden' : ''\}/);
    expect(tray).toMatch(/hidden \[@media\(max-height:500px\)\]:block[^>]*>\{note\}/);
  });

  it('with text at 200 % a way to sign in has the whole line for its words', () => {
    expect(read('components/connect/ConnectView.module.css')).toMatch(/max-width: 260px\) \{\s*\.option \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  });
});
