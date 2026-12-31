// @vitest-environment jsdom
/**
 * The chat with the phone's text at 150 % (30 Dec 2026): the page is then about 240 px wide, and names, the safety number, the
 * keys of a call and the message field were cut or covered. The real classes are compiled with Tailwind and read at that width.
 */
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { windowBox } from '@/lib/activities/geometry';

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });
vi.mock('@/lib/chat/safety-glyphs', () => ({ inboxDevicesFor: async () => [{}, {}], safetyDigits: async () => '12345 '.repeat(12).trim() }));

const read = (p: string) => readFileSync(p, 'utf8');
const chat = read('components/terminal/LedgerChatV2.tsx');
const between = (s: string, a: string, b: string) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const REM = 14; // app/globals.css: html is clamp(14px, …), 14 px on every phone

let host: HTMLElement; let root: Root; let sheet: HTMLStyleElement;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); sheet = document.head.appendChild(document.createElement('style')); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); sheet.remove(); });
const show = (el: React.ReactElement) => act(async () => { root.render(el); });

/** The page's Tailwind rules as they stand at this width. */
async function at(width: number, html = document.body.innerHTML) {
  const { root: css } = await postcss([tailwind({ content: [{ raw: html, extension: 'html' }], corePlugins: { preflight: false } })]).process('@tailwind utilities;', { from: undefined });
  css.walkAtRules('media', (m) => {
    const [, side, px] = /(min|max)-width: (\d+)px/.exec(m.params) ?? [];
    if (side === 'max' ? width <= Number(px) : width >= Number(px)) m.replaceWith(m.nodes ?? []); else m.remove();
  });
  sheet.textContent = css.toString();
}
const styleOf = (sel: string) => getComputedStyle(document.querySelector(sel)!);

describe('the message field', () => {
  const pill = between(chat, 'fieldRef={inputRef as any}', '</form>');
  const button = (label: string) => pill.slice(pill.indexOf(`aria-label={tr("${label}")}`)).match(/className=(?:"|\{`)([^"`]*)/)![1];

  it('at 240 px leaves the words their room: only the microphone stays beside them', async () => {
    const field = read('components/chat/ComposerField.tsx').match(/className="([^"]*resize-none[^"]*)"/)![1];
    host.innerHTML = `<textarea class="${field}"></textarea>` + ['Emojis, stickers and GIFs', 'Camera', 'Record a voice message'].map((l, i) => `<button id="b${i}" class="${button(l).replace(/\$\{.*/, '')}"></button>`).join('');
    await at(360);
    expect([0, 1, 2].map((i) => styleOf(`#b${i}`).display)).toEqual(['flex', 'flex', 'flex']);
    expect(styleOf('textarea').paddingLeft).toBe('18px');
    await at(240);
    expect([0, 1, 2].map((i) => styleOf(`#b${i}`).display)).toEqual(['none', 'none', 'flex']);
    // Row padding and gaps, «+», the microphone with its margin and the field's own padding. «Сообщение» takes 88 px.
    expect(240 - 1.5 * REM - 2 * 0.625 * REM - 46 - (38 + 0.25 * REM) - (parseFloat(styleOf('textarea').paddingLeft) / 16) * REM - 0.25 * REM).toBeGreaterThan(90);
  });

  it('what left the field is in «+», where every name is whole', () => {
    const drawer = between(chat, 'const allItems: Item[] = [', 'const items = allItems.filter(');
    expect(drawer).toContain("id: 'camera'");
    expect(drawer).toMatch(/matchMedia\?\.\('\(max-width: 299px\)'\)\.matches \? \[\{ id: 'stickers'[^\n]*setExpression\('sticker'\)/);
    expect(chat).toContain('leading-tight hyphens-auto [overflow-wrap:anywhere]">{app.label}</span>');
  });

  it('shows its focus on the pill, not as a square inside it; a button keeps its ring', () => {
    const ring = read('app/ledger-tokens.css').match(/:where\(a, button[^}]*\}/)![0];
    const quiet = read('app/liquid-glass-kit.css').match(/\.lg-composer > textarea:focus-visible \{[^}]*\}/)?.[0] ?? '';
    sheet.textContent = ring.replace(/var\([^)]*\)/g, 'red') + quiet;
    host.innerHTML = '<div class="lg-composer"><textarea></textarea><button></button></div>';
    const focused = (sel: string) => { document.querySelector<HTMLElement>(sel)!.focus(); return styleOf(sel).boxShadow; };
    expect(focused('textarea')).toBe('none');
    expect(focused('button')).toContain('5px');
  });

  it('Back closes the emoji panel before the chat', () => {
    expect(chat).toContain('useBackLayer(!!expression, () => setExpression(null), compactLayout);');
  });
});

describe('who it is', () => {
  it('the header gives a whole address and the last seen their room', async () => {
    const { ConversationHeader } = await import('@/components/chat/conversation/ConversationHeader');
    const none = () => {};
    await show(React.createElement(ConversationHeader, {
      displayName: '0x03d2…c470', avatar: React.createElement('i', { id: 'face' }), verified: false, online: false, typing: false, idle: 'Last seen today at 05:55', disappearing: false, secret: false,
      verifiedE2E: false, pay: null, menuOpen: false, menu: null, onBack: none, onOpenContactInfo: none, onVerify: none, onVoiceCall: none, onVideoCall: none, onToggleMenu: none,
    }));
    host.querySelector('#face')!.parentElement!.id = 'picture';
    await at(360);
    expect(styleOf('#picture').display).toBe('flex');
    expect(styleOf('[data-presence]').whiteSpace).toBe('nowrap');
    await at(240);
    expect(styleOf('#picture').display).toBe('none');
    expect(styleOf('[data-presence]').whiteSpace).toBe('normal');
  });

  it('offline, nobody is «Online», and the notice grows with its words', () => {
    expect(chat.match(/online=\{peerStatus\.status === 'online'[^}]*\}/g)).toEqual(["online={peerStatus.status === 'online' && isActive && !isOffline}", "online={peerStatus.status === 'online' && !isOffline}"]);
    expect(between(chat, '{isOffline && (', '<WifiOff')).toMatch(/ min-h-9 py-1\.5 /);
  });

  it('the safety number stands in two columns, apart', async () => {
    const { EncryptionInfoSheet } = await import('@/components/chat/EncryptionInfoSheet');
    await show(React.createElement(EncryptionInfoSheet, { open: true, onClose: () => {}, peerName: 'Ana', myAddress: '0x1', peerAddress: '0x2', serverCount: 0, client: {} }));
    const digits = '[data-testid="safety-number"] > div';
    expect(document.querySelectorAll(`${digits} > span`)).toHaveLength(12);
    const group = 5 * 17 * (0.6 + 0.06); // five digits of the mono face at 17 px with their tracking
    for (const [width, columns] of [[240, 2], [275, 2], [330, 4], [360, 4]]) {
      await at(width);
      expect(styleOf(digits).gridTemplateColumns, `${width}`).toContain(`repeat(${columns}`);
      expect(columns * group + (columns - 1) * 0.75 * REM, `${width}`).toBeLessThan(width - 2 * 1.5 * REM - 2 * REM - 2);
    }
  });
});

describe('sound and calls', () => {
  it('a voice note is never wider than its bubble', async () => {
    const { CustomAudioPlayer } = await import('@/components/chat/CustomAudioPlayer');
    await show(React.createElement(CustomAudioPlayer, { src: 'data:audio/webm;base64,AAAA', isMe: false }));
    const [, px, vw] = /min-w-\[min\((\d+)px,(\d+)vw\)\]/.exec(host.innerHTML)!.map(Number);
    // The bubble: 85 % of the thread, less its padding and border.
    for (let w = 200; w <= 430; w += 5) expect(Math.min(px, (vw / 100) * w), `${w}`).toBeLessThanOrEqual(0.85 * (w - 21) - 1.5 * REM - 2);
  });

  it('five keys of a call fit in the dock', () => {
    const css = read('components/chat/call/CallChrome.module.css');
    const narrow = between(css, '@media (max-width: 319px)', '\n}');
    const [gap, padding] = narrow.match(/gap: (\d+)px; padding: (\d+)px/)!.slice(1).map(Number);
    const [, most, less] = narrow.match(/width: min\((\d+)px, calc\(\(100vw - (\d+)px\) \/ 5\)\)/)!.map(Number);
    for (let w = 200; w < 320; w += 5) expect(5 * Math.min(most, (w - less) / 5) + 4 * gap + 2 * padding, `${w}`).toBeLessThanOrEqual(w - 12);
  });

  it('the floating call puts its keys under the name when they do not fit beside it', () => {
    const height = (width: number) => windowBox('voice', 'small', { width, height: 600 }).height;
    expect([240, 275, 320, 360, 1280].map(height)).toEqual([104, 104, 104, 64, 64]);
    expect(read('components/activities/CallWindow.tsx')).toContain("box.height > 64 ? s.voiceTall : ''");
    expect(read('components/activities/activities.module.css')).toMatch(/\.voiceTall \{ flex-wrap: wrap;/);
  });

  it('scheduling a call: the note scrolls with the form, and the button shows video or voice', async () => {
    const { ScheduleMeetingSheet } = await import('@/components/chat/ScheduleMeetingSheet');
    await show(React.createElement(ScheduleMeetingSheet, { open: true, onClose: () => {}, peerName: 'Ana', onSend: async () => true }));
    expect(document.querySelector('[data-testid="meeting-note"]')!.closest('.overflow-y-auto')).not.toBeNull();
    const byText = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t)!;
    expect(byText('Send invitation').querySelector('.lucide-video')).not.toBeNull();
    await act(async () => byText('Voice only').click());
    expect(byText('Send invitation').querySelector('.lucide-phone')).not.toBeNull();
    expect(byText('Send invitation').querySelector('.lucide-video')).toBeNull();
  });
});
