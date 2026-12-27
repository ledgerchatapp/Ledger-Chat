/**
 * Design 004, form B (27 Dec 2026, wave 99): the board on the ChatFirst form of /connect. The board's line, the
 * two buttons in the order accountHere gives, «Use your phone» outside «Other ways in» on a computer only, and the
 * note without «nothing you do here is published on any network» (the code does not back it). The Ethereum wallet
 * stays inside «Other ways in», never beside the passkey; the ZKPassport form does not change.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const view = read('components/connect/ConnectView.tsx');
const start = read('components/connect/SignInStart.tsx');
const fn = view.slice(view.indexOf('function ChatFirst('), view.indexOf('function Choose('));
const at = (x: string) => { const i = fn.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };

describe('/connect, ChatFirst (004)', () => {
  it('the board line through t(), drawn by the same SignInStart the server draws first', () => {
    expect(start).toContain("t('Your account opens on your devices, with Face ID, your fingerprint or your screen lock. Choose how to enter.')");
    expect(start).toContain("t('Sign in to Ledger Chat')");
    // The order that keeps anyone from a second account by habit is untouched.
    expect(start).toContain('const [first, second] = accountHere ? [open, create] : [create, open];');
  });

  it('«Use your phone» once, outside «Other ways in», only on a computer; the phone keeps its scan inside', () => {
    const phone = at('data-testid="phone-way"');
    expect(at('<SignInStart ')).toBeLessThan(phone);
    expect(phone).toBeLessThan(at('<details className={s.ways}'));
    expect(fn.slice(phone - 200, phone)).toContain('{!p.isMobile ? (');
    expect(fn.split('t("Use your phone")').length).toBe(2);
    const ways = fn.slice(at('<details className={s.ways}'));
    expect(ways).not.toContain('t("Use your phone")');
    expect(ways).toContain('{p.isMobile && p.onScanComputer ? (');
  });

  it('the wallet stays inside «Other ways in», after the line, never beside the passkey', () => {
    expect(at('t("Other ways in")')).toBeLessThan(at('t("Enter with an Ethereum wallet")'));
    expect(fn.slice(0, at('<details className={s.ways}')).replace(/\{\/\*[\s\S]*?\*\/\}/g, '')).not.toMatch(/[Ww]allet/);
  });

  it('the note says what we never ask for, and nothing about networks', () => {
    expect(fn).toContain(`t("To sign in we don't ask for an email, a phone number, a password or a document.")`);
    expect(view + start).not.toMatch(/published on any network|se publica en ninguna red/);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      expect(d["To sign in we don't ask for an email, a phone number, a password or a document."], l).toBeTruthy();
      expect(d['Your account opens on your devices, with Face ID, your fingerprint or your screen lock. Choose how to enter.'], l).toBeTruthy();
    }
  });

  it('the ZKPassport form keeps its own words and its phone row', () => {
    const choose = view.slice(view.indexOf('function Choose('));
    expect(choose).toContain('{t("Sign in to Ledger Chat")}');
    expect(choose).toContain('t("With Face ID, your fingerprint or your screen lock. No phone number and no document.")');
  });
});
