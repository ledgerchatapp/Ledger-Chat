/**
 * Dashboard, fifth version (28 Dec 2026): the header card ends in the live status board; the gold
 * band is there only for a verified account; the account's own facts are a tab and an overview card,
 * shown as soon as the session is known; the private wallet's way in is a card inside the page.
 * Kept from the fourth: the overview grid, every section a card, the USDC mark only for USDC.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const app = fs.readFileSync('components/dashboard/DashboardApp.tsx', 'utf8');
const views = fs.readFileSync('components/dashboard/Views.tsx', 'utf8');
const account = fs.readFileSync('components/dashboard/Account.tsx', 'utf8');
const status = fs.readFileSync('components/dashboard/Status.tsx', 'utf8');
const parts = fs.readFileSync('components/dashboard/parts.tsx', 'utf8');
const css = fs.readFileSync('components/dashboard/dashboard.module.css', 'utf8');

describe('dashboard layout v5', () => {
  it('the header is one card: eyebrow, title, account, pill tools and the status board last', () => {
    expect(app).toMatch(/<header className=\{s\.head\} data-verified=[\s\S]*?className=\{s\.eyebrow\}[\s\S]*?className=\{s\.h1\}[\s\S]*?className=\{s\.headTools\}[\s\S]*?<StatusBoard [^>]*\/>\}?\s*<\/header>/);
    expect(app).not.toMatch(/LiveLine/);
  });

  it('gold only for a verified person: the band and the sign follow the identity', () => {
    expect(css).toMatch(/\.head::before \{ content: none; \}/);
    expect(css).toMatch(/\.head\[data-verified='true'\]::before \{[\s\S]*?linear-gradient\(90deg, var\(--gold-3\)/);
    expect(app).toMatch(/data-verified=\{idWord\?\.gold \? 'true' : undefined\}/);
    expect(account).toMatch(/word: 'Verified with ZKPassport', gold: true/);
    expect(account).not.toMatch(/gold: true[^\n]*Document/);
  });

  it('the board: a heading, a summary for screen readers, one tile per thing, a word and a sign each', () => {
    expect(status).toMatch(/<section className=\{s\.board\} aria-labelledby="dash-live">/);
    expect(status).toMatch(/role="status" aria-live="polite"/);
    expect(status).toMatch(/<li key=\{x\.id\} className=\{s\.tile\} data-tone=\{x\.tone\}/);
    expect(status).toMatch(/<span className=\{s\.sign\} aria-hidden="true" \/>\s*\{say\(x\.state\)\}/);
    for (const tone of ['wait', 'off', 'id', 'bad']) expect(css).toContain(`.tile[data-tone='${tone}'] .sign`);
    // Down or failed reads without colour: the word turns to ink ground.
    expect(css).toMatch(/\.tile\[data-tone='bad'\] \.tileState \{[^}]*background: var\(--ink\)/);
    // Lime is the one lit thing: the live chip, with ink on it.
    expect(css).toMatch(/\.liveChip \{[^}]*background: var\(--lit\); color: var\(--ink\)/);
    expect((css.match(/var\(--lit\)/g) ?? []).length).toBe(1);
  });

  it('the account is there before the wallet: the page waits only for the session', () => {
    expect(app).toMatch(/if \(isChecking\) gate = <GateChecking \/>;\s*else if \(!account\) gate = <GateSignIn \/>;\s*\}/);
    expect(app).toMatch(/useAccountLive\(!example && !isChecking && !!account, account\)/);
    expect(app).toMatch(/<InlineState\.Provider value>\{walletGate\}<\/InlineState\.Provider>/);
    expect(parts).toMatch(/const Heading = inline \? 'h2' : 'h1';/);
    expect(app).toMatch(/\{ id: 'account', label: 'Account' \}/);
    expect(app).toMatch(/<AccountSummary acct=\{acct\}/);
  });

  it('the overview is a grid: hero balance, side facts, four figures, wide cards, a footer line', () => {
    expect(views).toMatch(/<div className=\{s\.overview\}>/);
    expect(views).toMatch(/<section aria-labelledby="ov-bal" className=\{s\.hero\}>/);
    expect(views).toMatch(/<aside aria-label=\{t\('Summary'\)\} className=\{s\.side\}>/);
    expect((views.match(/<Kpi label=/g) ?? []).length).toBe(4);
    expect(views).toMatch(/<footer className=\{s\.meta\}>/);
    expect(css).toMatch(/\.overview \{ display: grid; grid-template-columns: repeat\(12, minmax\(0, 1fr\)\)/);
  });

  it('every section is a card with its title inside; phones get one column and two tiles a row', () => {
    expect(css).toMatch(/\.panel section, \.panel aside:not\(\.detail\) \{/);
    expect(css).toMatch(/@media \(max-width: 960px\) \{\n  \.overview > \.hero, \.overview > \.side \{ grid-column: 1 \/ -1; \}/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.tiles \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  });

  it('every server fact is labelled as coming from our server', () => {
    expect(parts).toMatch(/server: 'our server'/);
    for (const id of ['ac-who', 'ac-id', 'ac-beta', 'ac-svc', 'ov-acct', 'ac-att']) expect(account).toMatch(new RegExp(`<H2\\s+id="${id}"[\\s\\S]{0,40}?src=\\{\\[[^\\]]*'server'`));
  });

  it('the token mark appears only for USDC and cUSDC, through the shared TokenLogo', () => {
    expect(views).toMatch(/import \{ TokenLogo, hasUsdcMark \} from '@\/components\/tokens\/TokenLogo';/);
    for (const m of views.matchAll(/<TokenLogo symbol=\{([^}]+)\}/g)) expect(views).toContain(`hasUsdcMark(${m[1]}) ? <TokenLogo symbol={${m[1]}}`);
  });
});
