// @vitest-environment jsdom
/** What the server answers reaches the person in their words, never as it comes (lib/i18n/server-words.ts, 25 Dec 2026). */
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { messagingText } from '@/lib/edition/copy';
import { knownWords, SAID, SAID_THERE, serverWords } from '@/lib/i18n/server-words';

vi.mock('@/components/settings/DeleteAccountSheet', () => ({
  DeletedAndKept: () => null,
  DeleteAccountSheet: ({ onDeleted }: { onDeleted: () => void }) => React.createElement('button', { type: 'button', 'data-testid': 'yes', onClick: onDeleted }, 'yes'),
}));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const dictionary = (l: string): Record<string, string> => Object.assign({}, JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8')),
  ...readdirSync(`lib/i18n/messages/${l}.d`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`lib/i18n/messages/${l}.d/${f}`, 'utf8'))));

describe('the server\'s words', () => {
  const es = dictionary('es'), t = ((k: string) => es[k] ?? k) as never;

  it('are shown in the reader\'s language when they say something to the person', () => {
    expect(serverWords('This invite link has expired or was revoked by the administrator.', 'x', t)).toBe('Esta invitación ha caducado o la han retirado. Pide otra.');
    expect(serverWords('Message issued in future — check your device clock.', 'x', t)).toMatch(/^El reloj de este dispositivo/);
  });

  it('and otherwise the screen says its own', () => {
    for (const said of ['Internal server error', 'Forbidden — you are not the recipient of this request', '', null, undefined, 500, { a: 1 }, 'toString', '__proto__']) {
      expect(serverWords(said, 'No se ha podido.', t)).toBe('No se ha podido.');
    }
  });

  it('are the ones the server still says, each with its four translations', () => {
    // Some of a community's rules are decided in lib/communities and lib/moderation, and who may enter somebody's own server in
    // lib/selfhost/access.ts: the route repeats their words.
    const server = execSync('git ls-files app/api lib/communities lib/moderation lib/selfhost/access.ts', { encoding: 'utf8' }).trim().split('\n').filter((f) => f.endsWith('.ts')).map((f) => readFileSync(f, 'utf8')).join('\n').replaceAll("\\'", "'");
    const all = { ...SAID, ...SAID_THERE };
    expect(Object.keys(all).filter((k) => !server.includes(k))).toEqual([]);
    for (const l of ['es', 'de', 'ru', 'zh']) { const d = dictionary(l); expect(Object.values(all).filter((k) => !d[k]), l).toEqual([]); }
  });

  it('what only somebody else\'s server says is known there, and nowhere else', () => {
    const said = 'This invitation has ended. Ask for a new one.';
    expect(knownWords(said)).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_SELF_HOST', 'https://chat.example.org');
    try { for (const k of Object.keys(SAID_THERE)) expect(knownWords(k), k).toBe(SAID_THERE[k]); } finally { vi.unstubAllEnvs(); }
  });

  it('a number inside does not hide one, and what it may carry is written', () => {
    expect(knownWords('You created 10 communities today. Try again tomorrow.')).toBe('You have created too many communities today. Try again tomorrow.');
    expect(knownWords('You created 3 public communities today. Make this one private, or try again tomorrow.')).toMatch(/^You have created too many public/);
    expect(serverWords('Slow mode is on. You can post again in {seconds} s.', 'x', ((k: string, p?: Record<string, number>) => k.replace('{seconds}', String(p?.seconds))) as never, { seconds: 9 })).toBe('Slow mode is on. You can post again in 9 s.');
    expect(knownWords('Forbidden: Membership required for private community')).toBeNull();
  });
  it('no other screen shows them as they come', () => {
    const raw = execSync(`git grep -n -E "(toast\\.(error|warning)|setError|setMessage|new Error)\\(.*\\b(d|data|res|r|j|body)\\??\\.error( (\\|\\||\\?\\?) |\\))" -- components app ':!app/api' || true`, { encoding: 'utf8' });
    // The operator's own panel, in English for the operator; the support page translates its server's sentences; the PIN asks its owner in CUENTA_1.md.
    const known = /^components\/(operator|support|agents|beta)\/|^components\/auth\/TuringShieldGate\.tsx/;
    expect(raw.split('\n').filter((x) => x && !known.test(x) && !/serverWords|knownWords/.test(x))).toEqual([]);
  });
});

describe('after deleting an account', () => {
  it('says what may stay in the browser and where to go', async () => {
    const { DeleteAccountPage } = await import('@/components/settings/DeleteAccountPage');
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    await act(async () => root.render(React.createElement(DeleteAccountPage)));
    await act(async () => [...host.querySelectorAll('button')].at(-1)!.click());
    await act(async () => host.querySelector<HTMLElement>('[data-testid=yes]')!.click());
    expect(host.querySelector('[role=status]')?.textContent).toBe('Your account was deleted.');
    const stays = [...host.querySelectorAll('p')].map((p) => p.textContent!).find((x) => x.startsWith('This browser may still'))!;
    expect(stays).toMatch(/private wallet.*not while the wallet holds funds/);
    expect(messagingText(stays)).toBe('This browser may still hold a copy of your chats. To erase it, clear this site\'s data in the browser.');
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/connect', '/']);
    await act(async () => root.unmount()); host.remove();
  });
});
