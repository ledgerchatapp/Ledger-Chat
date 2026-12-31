// @vitest-environment jsdom
/**
 * A button that keeps its own failure to itself («Try again»), after a deploy took away the piece it needs (31 Dec 2026): the page hears of it
 * by the element that did not load, and is loaded again. The script is the one of app/layout.tsx, taken out of it.
 */
import fs from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const layout = fs.readFileSync('app/layout.tsx', 'utf8');
const from = layout.indexOf('  function pieceLost(el) {'), to = layout.indexOf("  }, true);", from) + '  }, true);'.length;
const again = vi.fn();
let stop: () => void;
beforeEach(() => {
  again.mockReset();
  // The listener of the page, on a window of its own that can be taken down.
  const heard: [string, EventListener, boolean][] = [];
  const real = window.addEventListener;
  window.addEventListener = ((n: string, f: EventListener, c: boolean) => { heard.push([n, f, c]); real.call(window, n, f, c); }) as never;
  // eslint-disable-next-line no-new-func
  new Function('clearCachesAndReload', 'isChunkError', layout.slice(from, to))(again, (m: string) => m.includes('Loading chunk'));
  window.addEventListener = real;
  stop = () => heard.forEach(([n, f, c]) => window.removeEventListener(n, f, c));
});
afterEach(() => { stop(); vi.unstubAllGlobals(); document.head.innerHTML = ''; });
const server = (f: () => Promise<Response>) => { const m = vi.fn(f); vi.stubGlobal('fetch', m); return m; };
const fails = async (at: string, tag = 'script') => {
  const el = document.createElement(tag) as HTMLScriptElement & HTMLLinkElement;
  if (tag === 'script') { el.type = 'x'; el.src = at; } else { el.rel = 'stylesheet'; el.href = at; }
  document.head.appendChild(el); el.dispatchEvent(new Event('error')); // it does not bubble: only a listener that captures hears it
  await new Promise((r) => setTimeout(r, 5));
};
const PIECE = `${location.origin}/_next/static/chunks/4521.abc.js`;

it('the piece is not there any more: the page is loaded again', async () => {
  const m = server(async () => new Response(null, { status: 404 }));
  await fails(PIECE);
  expect(m).toHaveBeenCalledWith(PIECE, { method: 'HEAD', cache: 'no-store' });
  expect(again).toHaveBeenCalledOnce();
  await fails(`${location.origin}/_next/static/css/a.css`, 'link');
  expect(again).toHaveBeenCalledTimes(2);
});
it('no connection, or a server that is busy: trying again is right, and nothing is lost', async () => {
  server(async () => { throw new TypeError('Load failed'); }); await fails(PIECE);
  server(async () => new Response(null, { status: 503 })); await fails(PIECE);
  server(async () => new Response(null, { status: 200 })); await fails(PIECE);
  expect(again).not.toHaveBeenCalled();
});
it('what is not a piece of the app says nothing: a picture, or a script of somebody else', async () => {
  const m = server(async () => new Response(null, { status: 404 }));
  await fails('https://example.org/_next/static/x.js'); await fails(`${location.origin}/other.js`);
  const img = document.createElement('img'); document.head.appendChild(img); img.dispatchEvent(new Event('error'));
  expect(m).not.toHaveBeenCalled(); expect(again).not.toHaveBeenCalled();
});
it('a failure that nobody catches is heard as before', () => {
  window.dispatchEvent(new ErrorEvent('error', { message: 'Loading chunk 7 failed.' }));
  expect(again).toHaveBeenCalledOnce();
});
