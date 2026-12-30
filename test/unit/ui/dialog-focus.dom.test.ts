// @vitest-environment jsdom
/**
 * 30 December 2026: seven people with a keyboard or a screen reader opened a box and stayed outside it: the safety number, the backup,
 * Guess me, the history request, Settings, a call. Tab went on through the chat behind. The real piece, over a page like the app's.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { watchDialogs } from '@/lib/ui/dialog-focus';

const shown = (el: Element) => el.isConnected && !el.closest('[data-hidden]');
let stop: () => void;
const $ = (id: string) => document.getElementById(id)!;
const settle = () => new Promise((r) => setTimeout(r, 5));
const tab = (shiftKey = false) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); (document.activeElement ?? document.body).dispatchEvent(e); return e.defaultPrevented; };
const open = async (html: string) => { const d = document.createElement('div'); d.innerHTML = html; const el = d.firstElementChild!; document.body.append(el); await settle(); return el as HTMLElement; };
const BOX = '<div id="box" role="dialog" aria-modal="true"><button id="one">1</button><button disabled>no</button><button data-hidden="">no</button><input id="two"></div>';

beforeEach(async () => { document.body.innerHTML = '<main><button id="opener">abrir</button><button id="behind">detrás</button></main>'; stop = watchDialogs(document, shown); await settle(); $('opener').focus(); });
afterEach(() => stop());

describe('a box that covers the rest', () => {
  it('takes the focus when it opens, without picking a field that would open the keyboard of a phone', async () => {
    await open(BOX);
    expect(document.activeElement).toBe($('box'));
  });
  it('leaves the focus where the box itself has put it', async () => {
    const d = document.createElement('div'); d.innerHTML = BOX; document.body.append(d); $('two').focus(); await settle();
    expect(document.activeElement).toBe($('two'));
  });
  it('keeps Tab inside, both ways', async () => {
    await open(BOX);
    expect(tab()).toBe(false); // from the box, the browser goes to its first button by itself
    $('two').focus(); expect(tab()).toBe(true); expect(document.activeElement).toBe($('one'));
    expect(tab(true)).toBe(true); expect(document.activeElement).toBe($('two'));
    $('behind').focus(); tab(); expect(document.activeElement).toBe($('one'));
  });
  it('gives the focus back to what opened it', async () => {
    const box = await open(BOX); box.remove(); await settle();
    expect(document.activeElement).toBe($('opener'));
  });
  it('one over another: Tab stays in the last, and each gives back its own', async () => {
    await open(BOX); $('one').focus();
    const over = await open('<div id="sure" role="alertdialog" aria-modal="true"><button id="yes">sí</button></div>');
    expect(document.activeElement).toBe($('sure'));
    $('two').focus(); tab(); expect(document.activeElement).toBe($('yes'));
    $('one').focus(); $('yes').focus(); over.remove(); await settle();
    expect($('box').contains(document.activeElement)).toBe(true);
  });
  it('does not pull the focus out of a menu that opens over it', async () => {
    await open(BOX); await open('<div role="menu"><button id="item">copiar</button></div>');
    $('item').focus(); expect(tab()).toBe(false); expect(document.activeElement).toBe($('item'));
  });
  it('does not take the focus back if the person is already somewhere else', async () => {
    const box = await open(BOX); $('behind').focus(); box.remove(); await settle();
    expect(document.activeElement).toBe($('behind'));
  });
  it('with nothing to press inside, Tab does not leave it', async () => {
    await open('<div id="box" role="dialog" aria-modal="true">espera…</div>');
    expect(tab()).toBe(true); expect(document.activeElement).toBe($('box'));
  });
});

it('a screen that says «data-takes-focus» takes it and gives it back, and Tab is free', async () => {
  const s = await open('<section id="settings" data-takes-focus=""><button id="last">x</button></section>');
  expect(document.activeElement).toBe($('settings'));
  $('last').focus(); expect(tab()).toBe(false);
  s.remove(); await settle(); expect(document.activeElement).toBe($('opener'));
});
