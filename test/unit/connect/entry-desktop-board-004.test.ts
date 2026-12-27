// @vitest-environment jsdom
/**
 * Design 004, form B (wave 102, 27 Dec 2026): the board on the ChatFirst shape of /connect. Ficha
 * docs/plan/fichas/004-entrar-en-escritorio.md, approved by the operator's delegation
 * (docs/plan/DECISIONES_2026-12-27.md). On a computer «Use your phone» is its own row under the two
 * buttons; the Ethereum wallet stays inside «Other ways in»; the note says only what the code backs.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { React });
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
const read = (p: string) => fs.readFileSync(p, 'utf8');
const none = () => {};
const view = async (extra: object) => {
  const { ConnectView } = await import('@/components/connect/ConnectView');
  return renderToStaticMarkup(React.createElement(ConnectView as unknown as React.FC<Record<string, unknown>>, { stage: 'choose', wallets: [], chatFirst: true, onPasskey: none, onPhone: none, onWallet: none, onOtherWallets: none, ethereumAccess: true, ...extra }));
};
const before = (html: string, a: string, b: string) => { const i = html.indexOf(a), j = html.indexOf(b); expect(i, a).toBeGreaterThan(-1); expect(j, b).toBeGreaterThan(-1); return i < j; };

describe('004: /connect on a computer', () => {
  it('«Use your phone» once, above «Other ways in»; the wallet stays inside it', async () => {
    const html = await view({ isMobile: false });
    expect(html.split('Use your phone').length - 1).toBe(1);
    expect(before(html, 'data-testid="phone-first"', 'data-testid="other-ways"')).toBe(true);
    expect(before(html, 'data-testid="other-ways"', 'Enter with an Ethereum wallet')).toBe(true);
  });

  it('the note says only what the code backs', async () => {
    const html = await view({ isMobile: false });
    expect(html).toContain('We do not ask for your email, your phone number or a password.');
    expect(html).not.toMatch(/published on any network/i);
  });

  it('on a phone nothing moves: no phone row above, the scan stays inside', async () => {
    const html = await view({ isMobile: true, onScanComputer: none });
    expect(html).not.toContain('data-testid="phone-first"');
    expect(before(html, 'data-testid="other-ways"', 'Scan the code from your computer')).toBe(true);
  });

  it('during the second Face ID touch the row is not offered', async () => {
    const html = await view({ isMobile: false, secondTouch: true });
    expect(html).not.toContain('data-testid="phone-first"');
  });

  it('the shape with ZKPassport does not change, and nothing of sign-in is touched', () => {
    const src = read('components/connect/ConnectView.tsx');
    const choose = src.slice(src.indexOf('function Choose('));
    expect(choose).not.toContain('phone-first');
    expect(src).not.toMatch(/aztec\/wallet\/passkey|aztec\/wallet\/keys|finishSignIn/);
  });

  it('the text is in the four languages, and 004 is Integrado', () => {
    for (const l of ['es', 'de', 'ru', 'zh']) expect(JSON.parse(read(`lib/i18n/messages/${l}.json`))['We do not ask for your email, your phone number or a password.'], l).toBeTruthy();
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((r) => r.startsWith('| 004 |'))!;
    expect(row).toMatch(/Ola 102[\s\S]*\| Integrado \|$/);
  });
});
