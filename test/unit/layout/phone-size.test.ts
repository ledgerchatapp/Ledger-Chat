/**
 * The size of everything on a phone (1 January 2027). Older people could not read the app: on the operator's iPhone it was laid out at
 * 780 px on a screen of 390, half its size, and at its normal size a name was 15 px where Signal has 17. This runs the inline script
 * of app/layout.tsx itself in a small browser that works out the width as WebKit does (ViewportConfiguration.cpp: layoutWidth,
 * updateMinimumLayoutSize and updateConfiguration), with Safari's page zoom in it. It is a model: a real iPhone has the last word.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';

const layout = fs.readFileSync('app/layout.tsx', 'utf8');
const script: string = (() => {
  const from = layout.indexOf('`(function(){try{\nvar ua=');
  // The text of the template literal, with its escapes resolved as the page gets it.
  return vm.runInNewContext(layout.slice(from, layout.indexOf('`', from + 1) + 1)) as string;
})();

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0 Mobile Safari/537.36';
const METAMASK = `${ANDROID} MetaMaskMobile`;

const NEXT = 'width=device-width, initial-scale=1, minimum-scale=1, viewport-fit=cover';
type Tag = { style: object; getAttribute: (n: string) => string | null; setAttribute: (n: string, v: string) => void };
type Phone = { ua: string; w: number; h: number; pageZoom?: number; letters?: number; flat?: boolean; ignoresTag?: boolean; cropsTag?: boolean; framed?: number; touch?: boolean };

function open(phone: Phone) {
  const ios = /iPhone|iPad/.test(phone.ua);
  const state = { pageZoom: phone.pageZoom ?? 1, letters: phone.letters ?? 17, flat: !!phone.flat, hidden: false, lost: 0 };
  /** The tags of the page, and the one that rules: the last that was put or written, as in WebKit and Blink. */
  const tag = { content: NEXT, writes: 0 };
  const tags: Tag[] = [];
  const view = () => (phone.framed ? phone.framed : state.flat ? phone.h : phone.w);
  /** WebKit: the layout width and the scale on screen, from the tag and the page zoom. */
  const page = () => {
    if (phone.framed) return { laid: phone.framed, scale: 1 };
    if (phone.ignoresTag) return { laid: 980, scale: view() / 980 };
    if (state.lost) return { laid: state.lost, scale: view() / state.lost };
    const min = view() / state.pageZoom, asked = /width=([\w-]+)/.exec(tag.content)![1], k = Number(/initial-scale=([\d.]+)/.exec(tag.content)![1]);
    const w = asked === 'device-width' ? min : Number(asked);
    const laid = Math.round(w * k < min ? min / k : w);
    return { laid: phone.cropsTag && asked !== 'device-width' ? laid * 2 : laid, scale: k * state.pageZoom };
  };
  type Listener = (e?: unknown) => void;
  const heard: Record<string, Listener[]> = {};
  const listen = (on: string) => (name: string, f: Listener) => { (heard[`${on}:${name}`] ??= []).push(f); };
  const attributes: Record<string, string> = {};
  const rule = (v: string) => { tag.content = v; tag.writes++; state.lost = 0; };
  const newTag = (content?: string): Tag => { const has: Record<string, string> = content ? { name: 'viewport', content } : {}; const el: Tag = { style: {}, getAttribute: (n) => has[n] ?? null, setAttribute: (n, v) => { has[n] = v; if (n === 'content' && tags.includes(el)) rule(v); } }; return el; };
  const head = { appendChild: (el: Tag) => { if (tags.includes(el)) tags.splice(tags.indexOf(el), 1); tags.push(el); rule(el.getAttribute('content')!); } };
  tags.push(newTag(NEXT));
  const observers: { f: () => void; on?: unknown }[] = [];
  const timers: { at: number; f: () => void }[] = [];
  let now = 0;
  const de = {
    get clientWidth() { return page().laid; },
    getAttribute: (n: string) => attributes[n] ?? null,
    setAttribute: (n: string, v: string) => { attributes[n] = v; },
    appendChild: () => {}, removeChild: () => {},
  };
  const window: Record<string, unknown> = {
    addEventListener: listen('window'), matchMedia: () => ({ matches: phone.touch !== false }),
    visualViewport: { addEventListener: listen('vv'), get width() { return view() / page().scale; } },
    get outerWidth() { return view(); },
    get orientation() { return state.flat ? 90 : 0; },
  };
  window.parent = phone.framed ? {} : window;
  const sandbox = {
    window, navigator: { userAgent: phone.ua, maxTouchPoints: phone.touch === false ? 0 : 5 },
    // An iPhone gives its screen upright whatever way it is held; Android turns it.
    screen: { get width() { return state.flat && !ios ? phone.h : phone.w; }, get height() { return state.flat && !ios ? phone.w : phone.h; } },
    get innerWidth() { return page().laid; },
    matchMedia: window.matchMedia,
    document: {
      documentElement: de, head, activeElement: null, get hidden() { return state.hidden; },
      querySelector: () => tags.find((t) => t.getAttribute('data-hl') === null) ?? null, querySelectorAll: () => tags, addEventListener: listen('document'),
      createElement: () => newTag(),
    },
    getComputedStyle: () => ({ fontSize: `${state.letters}px` }),
    MutationObserver: class { me: { f: () => void; on?: unknown }; constructor(f: () => void) { this.me = { f }; observers.push(this.me); } observe(on: unknown) { this.me.on = on; } disconnect() { this.me.on = undefined; } },
    requestAnimationFrame: (f: () => void) => timers.push({ at: now + 16, f }),
    setTimeout: (f: () => void, ms = 0) => timers.push({ at: now + ms, f }), clearTimeout: () => {},
    Math, parseFloat, String, Number,
  };
  vm.runInNewContext(script, sandbox);
  const settle = () => {
    for (let n = 0; timers.length && n < 400; n++) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers.shift()!; now = t.at; t.f();
    }
    expect(timers.length, 'it never stops').toBe(0);
  };
  const fire = (name: string, e?: unknown) => { for (const f of heard[name] ?? []) f(e); settle(); };
  fire('document:DOMContentLoaded'); fire('window:load');
  /** Another script writes the tag: what the observers do before anything is drawn, and only then the rest. */
  const rewrite = (content: string) => { head.appendChild(newTag(content)); tag.writes = 0; for (const o of observers) if (o.on === sandbox.document.head) o.f(); const at = { laid: page().laid, writes: tag.writes }; settle(); return at; };
  return { state, tag, theirs: () => tags[0].getAttribute('content'), fire, rewrite, laid: () => page().laid, scale: () => page().scale, seen: () => view() / page().scale, device: () => attributes['data-hl-device'] };
}

/** On screen, in points: what the app draws at `px`. */
const drawn = (p: ReturnType<typeof open>, px: number) => px * p.scale();

describe('a phone shows Ledger Chat at the size of Signal', () => {
  it('iPhone and Android: a name of 15 px is drawn at 17, and the whole width of the phone is used', () => {
    for (const ua of [IPHONE, ANDROID]) for (const [w, h] of [[375, 812], [390, 844], [393, 852], [412, 915], [430, 932], [440, 956]]) {
      const p = open({ ua, w, h });
      expect(drawn(p, 15), `${w}`).toBeGreaterThan(16.6);
      expect(drawn(p, 15), `${w}`).toBeLessThan(17.2);
      expect(Math.abs(p.seen() - p.laid()), `${w}: nothing is cut`).toBeLessThan(1);
      expect(p.device()).toBe('phone');
    }
  });

  it("the operator's iPhone: laid out at 780 px on a screen of 390, it comes out at its size and not at half", () => {
    const p = open({ ua: IPHONE, w: 390, h: 844, pageZoom: 0.5 });
    expect(p.laid()).toBe(348);
    expect(p.scale()).toBeCloseTo(1.12, 2);
    expect(p.seen()).toBeCloseTo(348, 0);
  });

  it('follows the text size of the iPhone, as Signal does, and never lays out under 300 px', () => {
    const sizes = [17, 19, 21, 23, 28, 53].map((letters) => open({ ua: IPHONE, w: 390, h: 844, letters }));
    expect(drawn(sizes[1], 15)).toBeGreaterThan(18.5); // Signal draws 19 there
    for (let i = 1; i < sizes.length; i++) expect(sizes[i].scale()).toBeGreaterThanOrEqual(sizes[i - 1].scale());
    for (const p of sizes) { expect(p.laid()).toBeGreaterThanOrEqual(300); expect(Math.abs(p.seen() - p.laid())).toBeLessThan(1); }
    // Smaller letters than the normal ones do not make the app smaller.
    expect(open({ ua: IPHONE, w: 390, h: 844, letters: 14 }).laid()).toBe(348);
  });

  it('whoever enlarges the page keeps what they chose', () => {
    for (const ua of [IPHONE, ANDROID]) {
      const p = open({ ua, w: 390, h: 844, pageZoom: 1.5 });
      expect(p.laid()).toBe(260);
      expect(p.scale()).toBeCloseTo(1.5, 2);
    }
  });

  it('small phones are never laid out under 320 px: there a channel had no room left for its posts', () => {
    expect(open({ ua: ANDROID, w: 320, h: 568 }).laid()).toBe(320);
    expect(open({ ua: IPHONE, w: 320, h: 568, letters: 21 }).laid()).toBe(300); // larger letters were asked for
    expect(open({ ua: ANDROID, w: 360, h: 740 }).laid()).toBe(321);
    expect(open({ ua: ANDROID, w: 280, h: 653 }).laid()).toBe(280);
  });

  it("a wallet's own browser draws larger by itself: 0.9 of the size there", () => {
    expect(open({ ua: METAMASK, w: 412, h: 915 }).scale()).toBeCloseTo(1.12 * 0.9, 1);
  });
});

describe('it stays right while the app is used', () => {
  it('an installed web app that wakes up at half size (WebKit 262207) is put back', () => {
    const p = open({ ua: IPHONE, w: 390, h: 844 });
    p.state.hidden = true; p.fire('document:visibilitychange');
    p.state.lost = 980; p.state.hidden = false;
    expect(p.laid()).toBe(980);
    p.fire('document:visibilitychange');
    expect(p.laid()).toBe(348);
    expect(p.seen()).toBeCloseTo(348, 0);
  });

  it('the tag of Next.js is never touched: React knows it when it starts, and the page is laid out once', () => {
    for (const ua of [IPHONE, ANDROID, METAMASK]) expect(open({ ua, w: 390, h: 844 }).theirs()).toBe(NEXT);
  });

  it('if another tag comes, ours rules again before anything is drawn, and nothing is measured again', () => {
    for (const ua of [IPHONE, ANDROID]) {
      const p = open({ ua, w: 390, h: 844 });
      expect(p.rewrite(NEXT)).toEqual({ laid: 348, writes: 1 });
      expect(p.tag.writes).toBe(1);
    }
  });

  it('turning the phone and back', () => {
    for (const ua of [IPHONE, ANDROID]) {
      const p = open({ ua, w: 390, h: 844 });
      p.state.flat = true; p.fire('window:orientationchange'); p.fire('window:resize');
      expect(Math.abs(p.seen() - p.laid())).toBeLessThan(1);
      expect(390 / p.scale(), 'room in height').toBeGreaterThanOrEqual(359);
      expect(p.device()).toBe('phone');
      p.state.flat = false; p.fire('window:orientationchange'); p.fire('window:resize');
      expect(p.laid()).toBe(348);
    }
  });

  it('a change of the text size or of the zoom is taken without opening the app again', () => {
    const p = open({ ua: IPHONE, w: 390, h: 844 });
    p.state.letters = 21; p.fire('document:visibilitychange');
    expect(p.laid()).toBe(300);
    p.state.letters = 17; p.fire('document:visibilitychange');
    expect(p.laid()).toBe(348);
    for (const pageZoom of [0.5, 0.75, 1]) {
      p.state.pageZoom = pageZoom; p.fire('vv:resize');
      expect([p.laid(), Math.round(p.seen())], `${pageZoom}`).toEqual([348, 348]);
    }
  });

  it('a page enlarged with two fingers is left alone', () => {
    const p = open({ ua: IPHONE, w: 390, h: 844 });
    p.fire('document:touchstart', { touches: [{}, {}], target: {} });
    const { writes } = p.tag; p.state.pageZoom = 2; // stands for any visible part narrower than the page
    p.fire('vv:resize');
    expect(p.tag.writes).toBe(writes);
  });
});

describe('what looks at the screens sees what a phone shows', () => {
  it('the pictures and the checks of CI say that they are a phone: without it the page is the one of a narrow computer', () => {
    for (const f of ['screenshots', 'alcance', 'large-text']) expect(fs.readFileSync(`scripts/ui/${f}.mjs`, 'utf8'), f).toMatch(/Android 16; Pixel 9\) [^'\n]* Mobile Safari/);
  });
});

describe('where it must do nothing', () => {
  it('a browser that does not obey keeps the page as it gives it, and it stops trying', () => {
    expect(open({ ua: IPHONE, w: 390, h: 844, ignoresTag: true }).laid()).toBe(980);
    const cut = open({ ua: IPHONE, w: 390, h: 844, cropsTag: true });
    expect(cut.tag.content).toContain('width=device-width');
    expect(cut.laid()).toBe(390);
  });

  it('tablets, computers and a page inside another keep their size', () => {
    expect(open({ ua: IPHONE.replace('iPhone;', 'iPad;'), w: 820, h: 1180 }).laid()).toBe(820);
    expect(open({ ua: IPHONE, w: 390, h: 844, framed: 348 }).tag.content).toContain('width=device-width');
    const pc = open({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/147.0', w: 1440, h: 900, touch: false });
    expect(pc.tag.writes).toBe(0);
  });

  it('the cap that stops the focus zoom is the scale itself on iPhone, and is absent on Android until a field is used', () => {
    const [, k] = /initial-scale=([\d.]+)/.exec(open({ ua: IPHONE, w: 390, h: 844 }).tag.content)!;
    expect(open({ ua: IPHONE, w: 390, h: 844 }).tag.content).toContain(`minimum-scale=${k}, viewport-fit=cover, maximum-scale=${k}`);
    expect(open({ ua: ANDROID, w: 390, h: 844 }).tag.content).not.toContain('maximum-scale');
  });
});
