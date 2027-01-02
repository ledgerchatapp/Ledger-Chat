/**
 * What the app says of the network of the messages, the day it is ours (lib/i18n/network.ts). Each text that names XMTP has its pair in
 * five languages, no pair names XMTP, and while the messages go through XMTP nothing changes.
 */
import { describe, expect, it } from 'vitest';
import { readDictionary } from '@/lib/i18n/fragments';
import { LOCALES } from '@/lib/i18n/locales';
import { onOurNetwork, withNetwork, type NetworkTexts } from '@/lib/i18n/network';
import wire from '@/lib/i18n/messages/wire.json';

const texts = wire as NetworkTexts;
/** They are about what happened when XMTP carried the messages, and that does not change. */
const PAST = ['Until 29 October 2026, when XMTP was unavailable, a message could go through our server, not end to end encrypted. That path is closed; those old messages are still marked in the chat.'];
/** They do not name XMTP, and would not be true that day: what goes inside a message is smaller, and the encrypted messages do go through a server of ours. */
const ALSO = ['File storage is unavailable, so files are limited to 700 KB right now. Photos are reduced automatically; this file could not be.', 'Your profile, community memberships, public community posts and contact list, as a JSON file. Private messages are not on our server.'];
const holes = (s: string) => [...s.matchAll(/\{[a-zA-Z0-9]+\}/g)].map((m) => m[0]).sort().join();

describe('the texts of our own network', () => {
  it('has a pair for each text of the app that names XMTP', () => {
    const all = Object.entries(readDictionary('es')).filter(([k, v]) => /xmtp/i.test(k + v)).map(([k]) => k);
    expect(all.length).toBeGreaterThan(60);
    expect(all.filter((k) => !(k in texts) && !PAST.includes(k))).toEqual([]);
    // And none for a text that the app no longer has.
    expect(Object.keys(texts).filter((k) => !all.includes(k) && !ALSO.includes(k))).toEqual([]);
    expect(ALSO.filter((k) => !(k in texts) || !(k in readDictionary('es')))).toEqual([]);
  });

  it('in the five languages, without naming it, with the same holes, and without calling our network what it is not', () => {
    for (const [k, says] of Object.entries(texts)) {
      expect(Object.keys(says).sort(), k).toEqual([...LOCALES].sort());
      for (const l of LOCALES) {
        expect(says[l], `${l}: ${k}`).not.toMatch(/xmtp|decentrali|descentraliz|dezentral|децентрал|去中心化|audited|auditad/i);
        expect(says[l].trim(), `${l}: ${k}`).not.toBe('');
        expect(holes(says[l]), `${l}: ${k}`).toBe(holes(k));
      }
    }
  });

  it('is there only in a build for our network, also in English', async () => {
    const es = readDictionary('es'), none = {};
    expect(await onOurNetwork('es', es, false)).toBe(es);
    expect(await onOurNetwork('en', none, false)).toBe(none);
    const key = 'Direct messages encrypted with MLS through XMTP';
    const now = await onOurNetwork('es', es, true);
    expect([now[key], now['Check again']]).toEqual(['Mensajes directos cifrados con MLS', es['Check again']]);
    // Made once: the file that the browser keeps has the name of what is inside.
    expect(await onOurNetwork('es', es, true)).toBe(now);
    expect((await onOurNetwork('en', none, true))[key]).toBe('Direct messages encrypted with MLS');
    expect(withNetwork({}, texts, 'de')[key]).toBe('Direktnachrichten, verschlüsselt mit MLS');
  });
});
