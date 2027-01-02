/** @vitest-environment jsdom */
/**
 * 2 January 2027, the operator with a photo of an iPhone: Private Notes was broken on a phone, the notice of the encryption and «Say hello»
 * took the whole screen, the strip of Aztec Alpha had to go, and the app did not feel like one of the store (app/phone-solid.css).
 */
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/sync/runtime', () => ({ syncDeviceSync: async () => {}, syncPrivateNoteDelete: () => {}, syncPrivateNoteOp: async () => {}, syncPrivateNotesClear: () => {} }));
import { PrivateNotesAvatar } from '@/components/chat/PrivateNotesIcons';
import { PrivateNotesView } from '@/components/chat/PrivateNotesView';
import { ClientFortress } from '@/components/ui/ClientFortress';
import { wantsKit } from '@/lib/ui/glass-support';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const read = (f: string) => readFileSync(f, 'utf8');
const css = read('app/phone-solid.css'), chat = read('components/terminal/LedgerChatV2.tsx'), root = document.documentElement;
const phone = () => root.setAttribute('data-hl-device', 'phone');
afterEach(() => { root.removeAttribute('data-hl-device'); document.body.innerHTML = ''; vi.unstubAllGlobals(); });
const draw = async (what: React.ReactElement) => { const r = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => { r.render(what); }); return r; };

describe('Private Notes on a phone', () => {
  it('covers the screen by its edges, and not by a height that left the last line of the list in sight', async () => {
    const r = await draw(React.createElement(PrivateNotesView, { wallet: '0x1111111111111111111111111111111111111111', onClose: () => {} }));
    const layer = document.querySelector<HTMLElement>('[data-private-notes]')!;
    expect(layer.className).toMatch(/hl-safe-x[^'"`]*fixed inset-0/);
    expect(layer.style.height).toBe('');
    // What a finger presses in its bar is a circle: `.icon-btn` is out of the 44 px of height of every other button (app/globals.css).
    for (const b of layer.querySelectorAll('form button')) expect(b.className, b.getAttribute('aria-label')!).toMatch(/\bicon-btn\b/);
    // One line that opens, and it says all of it.
    const pill = [...layer.querySelectorAll('button')].find((b) => b.textContent!.startsWith('End-to-end encrypted'))!;
    expect(layer.querySelector('[data-notes-privacy]')).toBeNull();
    await act(async () => { pill.click(); });
    expect(pill.getAttribute('aria-expanded')).toBe('true');
    expect(layer.querySelector('[data-notes-privacy]')!.textContent).toContain('On this device, your screen lock protects it');
    await act(async () => r.unmount());
  });
  it('its book follows the mode: it was ink on ink in the dark', async () => {
    const r = await draw(React.createElement(PrivateNotesAvatar, {}));
    expect(document.querySelector('svg')!.getAttribute('stroke')).toMatch(/^rgb\(var\(--t-141900/);
    await act(async () => r.unmount());
  });
  it('its field grows by itself, also where the browser does not do it', () => {
    const view = read('components/chat/PrivateNotesView.tsx');
    expect(view).not.toMatch(/fieldSizing/);
    expect(view).toMatch(/el\.style\.height = `\$\{Math\.min\(Math\.max\(el\.scrollHeight, FIELD_LOW\), FIELD_HIGH\)\}px`/);
  });
  it('with the keyboard open there is no list behind what covers the screen', () => {
    expect(css).toContain('html.hl-kb-open .hl-safe-x.fixed.inset-0 { box-shadow: 0 0 0 100vmax var(--lg-canvas); }');
  });
});

describe('the small print of a chat', () => {
  it('the notice is one line, and its details keep what it said', () => {
    expect(chat).not.toContain('Messages in this chat are end-to-end encrypted, and calls');
    expect(chat).toMatch(/data-encryption-notice="" onClick=\{\(\) => setShowEncryptionInfo\(true\)\} className="icon-btn tap [^"]*text-\[11\.5px\]/);
    const sheet = read('components/chat/EncryptionInfoSheet.tsx');
    expect(sheet).toContain('encrypted between your devices');
    expect(sheet).toContain('the account that pays the network fee is public');
  });
  it('the strip of Aztec Alpha is gone, and its warning is still accepted before paying', () => {
    expect(chat).not.toMatch(/AlphaNetworkBanner/);
    expect(read('components/chat/ZkMoneyModal.tsx')).toMatch(/acked\(ack\)/);
    expect(read('components/zk/ZkInvoiceModal.tsx')).toMatch(/!acked\(ack\)/);
  });
});

describe('one solid piece', () => {
  it('only on a phone, opaque, without blur, and still with reduced motion', () => {
    for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').match(/^[^@\s}][^{]*\{/gm)!) expect(rule).toMatch(/data-hl-device="phone"|hl-kb-open|^\.hl-note-small/);
    for (const m of ['surface-1', 'dock', 'composer', 'sheet']) expect([...css.matchAll(new RegExp(`--lg-${m}: (#[0-9a-f]{6});`, 'g'))], m).toHaveLength(2);
    expect(css).not.toMatch(/backdrop-filter: (?!none)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{[^@]*\.hl-push[^@]*\[data-hl-pane\]/);
    const layout = read('app/layout.tsx');
    expect(layout.indexOf("import './phone-solid.css'")).toBeGreaterThan(layout.indexOf("import './liquid-glass-kit.css'"));
  });
  it('the live glass is not drawn there, and a computer keeps its own', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })); vi.stubGlobal('requestIdleCallback', (f: () => void) => { f(); return 1; }); vi.stubGlobal('cancelIdleCallback', () => {});
    const asked = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); const said: boolean[] = [];
    phone(); wantsKit((y) => said.push(y))();
    expect(said).toEqual([false]); expect(asked).not.toHaveBeenCalled();
    root.setAttribute('data-hl-device', 'desktop'); wantsKit((y) => said.push(y))();
    expect(asked).toHaveBeenCalled(); asked.mockRestore();
  });
  it('a finger that stays on a photo or a button does not open the menu of the browser; text, links and fields keep it', async () => {
    const r = await draw(React.createElement(ClientFortress));
    const box = document.body.appendChild(document.createElement('div')); box.setAttribute('data-chat-page', 'true');
    box.innerHTML = '<img><button>b</button><p>words</p><a href="/x"><img></a><input>';
    const opens = (s: string) => box.querySelector(s)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    const all = ['img', 'button', 'p', 'a img', 'input'];
    expect(all.map(opens)).toEqual([true, true, true, true, true]);
    phone();
    expect(all.map(opens)).toEqual([false, false, true, true, true]);
    await act(async () => r.unmount());
  });
});
