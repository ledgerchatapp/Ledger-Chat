/**
 * Nobody outside Ledger Chat is named by the code without being in lib/privacy/outside.json, with what would happen if they were
 * gone (docs/plan/soberania/DEPENDENCIAS.md). Each case that must fail is here too: a guard that never says no guards nothing.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import list from '@/lib/privacy/outside.json';
// @ts-expect-error the script is plain JavaScript
import { compare, hostsOf, page, readCode } from '../../../scripts/soberania/dependencias.mjs';

const now = readCode() as Map<string, Set<string>>;
const hosts = (file: string, code: string) => [...(hostsOf(file, code) as Set<string>)].sort();

describe('who the code names', () => {
  it('is all in the list, the list names nobody who is gone, and the page says the same', () => {
    expect(compare(now, list)).toEqual([]);
    expect(page(now, list), 'it is old: node scripts/soberania/dependencias.mjs').toBe(readFileSync('docs/plan/soberania/DEPENDENCIAS.md', 'utf8'));
  });
  it('a new outsider is seen, in the ways that people write one', () => {
    const at = (file: string, ...codes: string[]) => { for (const code of codes) expect(hosts(file, code), `${file}: ${code}`).toEqual(['spy.example.com']); };
    at('lib/x.tsx', `fetch('https://spy.example.com/x')`, 'const u = `https://spy.example.com/${id}?a=1`;', 'const u = `https://spy.example.com${path}`;', `const peer = new Peer({ host: 'spy.example.com' })`, 'const o = { host: `spy.example.com` }', `const h = 'spy.example.com:8443'`,
      `<img src="https://spy.example.com/a.png" />`, `<img src="//spy.example.com/a.png" />`, `new WebSocket("wss://spy.example.com:8443")`, `[{ urls: ['stun:spy.example.com:3478'] }]`, `<p>https://spy.example.com</p>`, `const u = 'https://user:pass@spy.example.com/'`);
    // A page that is only read: what loads by itself, or is asked, counts all the same.
    at('app/about/page.tsx', `<img src="https://spy.example.com/a.png" />`, '<img src={`https://spy.example.com/${a}.ico`} />', `<iframe src='https://spy.example.com' />`, `<link rel="stylesheet" href="https://spy.example.com/a.css" />`, `const API = 'https://spy.example.com'; fetch(API)`,
      `axios.get('https://spy.example.com')`, `background: 'url(https://spy.example.com/a.png)'`, `const s = [{ urls: ['stun:spy.example.com:3478'] }]`, `new Peer({ host: 'spy.example.com' })`);
    at('lib/docs/a.ts', `const API = 'https://spy.example.com'; fetch(API)`);
    at('public/sw.js', `importScripts('https://spy.example.com/a.js')`);
    at('components/x.module.css', `.a { background: url("https://spy.example.com/a.png") }`, `.a { background: url(//spy.example.com/a.png) }`, `@import "https://spy.example.com/a.css";`);
    expect(hosts('lib/x.ts', 'fetch(`https://${region}.spy.example.com/x`)')).toEqual(['0.spy.example.com']);
    expect(hosts('lib/x.ts', `const o = { host: 'relay.spy.museum' }`)).toEqual(['relay.spy.museum']);

    const seen = new Map(now); seen.set('spy.example.com', new Set(['lib/x.tsx']));
    expect(compare(seen, list)).toEqual(['spy.example.com is not in lib/privacy/outside.json (lib/x.tsx)']);
  });
  it('a comment, a path of our own, a key of storage, an Android app and a name that nobody can have are nobody', () => {
    for (const code of [`// see https://spy.example.com\nconst a = 1;`, `/* https://spy.example.com */`, `fetch('/api/x')`, `localStorage.getItem('hl.g8.passkey-session')`, `const APP = 'org.ledgerchat.app'`, `const u = 'https://store.invalid'`]) expect(hosts('lib/x.ts', code), code).toEqual([]);
  });
  it('a link asks nobody until somebody opens it, so it does not count', () => {
    expect(hosts('app/about/page.tsx', `<a href="https://spy.example.com">x</a>`)).toEqual([]);
    expect(hosts('components/x.tsx', '<a href={`https://spy.example.com/${id}`}>x</a>')).toEqual([]);
    expect(hosts('lib/docs/a.ts', `[{ t: 'p', text: 'See [this](https://spy.example.com) for more.' }, { source: 'https://spy.example.com' }]`)).toEqual([]);
  });
  it('somebody who is gone from the code has to leave the list, and nobody is a N3 without saying what is done about it', () => {
    const seen = new Map(now); seen.delete('api.giphy.com');
    expect(compare(seen, list)).toEqual(['lib/privacy/outside.json names api.giphy.com, and the code no longer does']);
    const lazy = { ...list, around: [...list.around, { who: 'Somebody', for: 'x', level: 'N3' }] };
    expect(compare(now, lazy)).toEqual(['Somebody has no other, and the list does not say what is done about it']);
  });
  it('the ones that left on 31 December 2026 do not come back', () => {
    const seen = [...now.keys()];
    for (const gone of ['0.peerjs.com', 'stun.l.google.com', 'icons.duckduckgo.com', 'www.openstreetmap.org']) expect(seen).not.toContain(gone);
  });
});
