// @vitest-environment jsdom
/**
 * 30 December 2026: an invitation to a community arrived in a chat and could not be opened: the address was only text. With previews off,
 * or for a page without one, that was so for every link. What opens, what does not, and that nothing hides behind other words.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { linkify } from '@/lib/chat/linkify';
import { LinkedText } from '@/components/chat/LinkedText';

const links = (t: string, ours: string[] = []) => linkify(t, ours).filter((p) => p.href);

describe('the addresses in a message', () => {
  it('are cut out without losing or changing a letter', () => {
    for (const t of ['hola', '', 'mira https://a.org, y https://b.org/x?y=1#z.', '(https://es.wikipedia.org/wiki/Garza_(ave))', 'https://a.org\nhttps://b.org', '«https://a.org»', 'http://', 'https://….']) {
      expect(linkify(t).map((p) => p.text).join('')).toBe(t);
    }
  });
  it('do not take the punctuation of the sentence with them', () => {
    expect(links('¿Has visto https://a.org/x?')[0].text).toBe('https://a.org/x');
    expect(links('(en https://a.org/x).')[0].text).toBe('https://a.org/x');
    expect(links('https://es.wikipedia.org/wiki/Garza_(ave)')[0].text).toBe('https://es.wikipedia.org/wiki/Garza_(ave)');
  });
  it.each(['https://bank.com@evil.org/x', 'https://аpple.com', 'https://ledgerchat。org', `java${'script'}:alert(1)`, 'data:text/html,x', 'https://intranet/x', `https://a.org/${'x'.repeat(2_100)}`])('stay text when they could pass for something else: %s', (t) => {
    expect(links(t)).toEqual([]);
  });
  it('open in this window only for an invitation or a message of ours', () => {
    const ours = (u: string) => !!links(u, ['ledgerchat.org'])[0].ours;
    expect(ours('https://ledgerchat.org/join/E96EE61348B1')).toBe(true);
    expect(ours(`https://ledgerchat.org/chat#m=${'a'.repeat(64)}`)).toBe(true);
    expect(ours('https://ledgerchat.org/api/auth/logout')).toBe(false);
    expect(ours('https://evil.org/join/E96EE61348B1')).toBe(false);
    expect(ours('https://ledgerchat.org.evil.org/join/E96EE61348B1')).toBe(false);
  });
  it('do not take long with a message made to be slow', () => {
    const t0 = performance.now();
    linkify('https://'.repeat(20_000)); linkify(`https://a.org/${')'.repeat(60_000)}`); linkify(`https://a.org/${')'.repeat(2_000)} `.repeat(60));
    expect(performance.now() - t0).toBeLessThan(1_000);
  });
  it('are drawn as they were written, and the site learns nothing of where it was opened', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const box = document.createElement('div'), root = createRoot(box);
    await act(async () => { root.render(React.createElement(LinkedText, null, 'entra: https://ledgerchat.org/join/E96EE61348B1 o mira https://a.org/<b>')); });
    const [inside, outside] = [...box.querySelectorAll('a')];
    expect(inside.textContent).toBe('https://ledgerchat.org/join/E96EE61348B1');
    expect(inside.target).toBe('');
    expect([outside.href, outside.target, outside.rel]).toEqual(['https://a.org/', '_blank', 'noopener noreferrer nofollow']);
    expect(box.querySelector('b')).toBeNull();
    await act(async () => root.unmount());
  });
});
