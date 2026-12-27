// @vitest-environment jsdom
/** The glass kit on every control (26 Dec 2026): which ones, how many, and what is never drawn. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { choose, HOSTS, isClear, kindOf, MOST, touches, type Candidate, type GlassKind } from '@/lib/ui/glass-hosts';
import { applyLessGlass, drawnBySoftware, HELD_MS, hidesItsName, LESS_ATTR, watchStart } from '@/lib/ui/glass-support';
import { glassKit, onGlassKit, setGlassKit, type GlassKit } from '@/lib/ui/glass-kit';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';

const el = (html: string): Element => { document.body.innerHTML = html; return document.body.querySelector('[data-me]') ?? document.body.firstElementChild!; };
const read = (p: string) => readFileSync(p, 'utf8');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(`${d}/${n}`).isDirectory() ? walk(`${d}/${n}`) : [`${d}/${n}`]));

describe('what a control is made of', () => {
  it.each<[string, GlassKind | null]>([
    ['<button class="lg-ink">Send</button>', 'ink'],
    ['<a class="ld-btn ld-btn--primary" href="/x">Open</a>', 'ink'],
    ['<button class="kit-ink bg-[#c0362c]">Delete</button>', 'ink'],
    ['<button class="ld-btn ld-btn--secondary">Cancel</button>', 'pearl'],
    ['<button class="lg-pill">1x</button>', 'pearl'],
    ['<button class="h-11 rounded-xl lg-card">Cancel</button>', 'pearl'],
    ['<button class="ld-icon-btn">x</button>', 'pearl'],
    ['<div class="lg-cluster"></div>', 'pearl'],
    ['<div class="lg-composer"></div>', 'field'],
    ['<div class="kit-bar"></div>', 'bar'],
    ['<button class="lg-smoke">x</button>', 'lens'],
    ['<button class="kit-pearl kit-lens">x</button>', 'lens'],
    ['<button class="ld-icon-btn text-white">x</button>', 'lens'],
    ['<div role="menu" class="lg-sheet"></div>', null],
    // Paint: a label, a card, a row, a field that cannot hold anything inside.
    ['<span class="lg-pill">3</span>', null],
    ['<div class="lg-card"></div>', null],
    ['<button class="lg-card">a whole card</button>', null],
    ['<textarea class="lg-composer"></textarea>', null],
  ])('%s is %s', (html, kind) => { expect(kindOf(el(html))).toBe(kind); });

  it('what says which one is chosen has glass of its own', () => {
    for (const role of ['switch', 'tab', 'radio', 'checkbox']) expect(kindOf(el(`<button role="${role}" class="lg-ink">x</button>`))).toBeNull();
    expect(kindOf(el('<a class="lg-ink" aria-current="page">x</a>'))).toBeNull();
  });

  it('never in a row of a list, in the PIN, in other glass, on the protected cards or where it is hidden', () => {
    for (const around of ['class="hl-row"', 'class="ledger-msg-row"', 'data-lg-secret', 'data-lg-plain', 'class="lg-tabs"', 'data-hl-dock', 'class="lg-cluster"', 'class="kit-bar"', 'aria-hidden="true"', 'class="WalletCard_card__a1"', 'class="IdentityCard_card__a1"', 'class="HumanIdCard_card__a1"']) {
      expect(kindOf(el(`<div ${around}><p><button data-me class="lg-ink">x</button></p></div>`)), around).toBeNull();
    }
    for (const around of ['ld-row', 'ld-card', 'lg-recessed']) expect(kindOf(el(`<div class="${around}"><button data-me class="ld-icon-btn">x</button></div>`)), around).toBeNull();
  });

  it('one selector finds them all', () => {
    document.body.innerHTML = '<button class="lg-ink"></button><button class="lg-orb"></button><div class="kit-bar"></div><p class="lg-ink"></p>';
    expect(document.querySelectorAll(HOSTS)).toHaveLength(3);
  });

  it('the PIN is marked where it is drawn, for the kit and for the pictures other glass takes', () => {
    const pin = read('components/chat/pin/PinPrompt.tsx');
    expect(pin.match(/data-lg-secret=""\s+data-glass-skip=""/g)).toHaveLength(2);
  });
});

describe('how many', () => {
  const list = (n: number, kind: GlassKind, mounted = false): Candidate<string>[] => Array.from({ length: n }, (_, i) => ({ host: `${kind}${i}`, kind, mounted }));
  it('no more than the level allows, and none on the last one', () => {
    expect(choose('full', list(60, 'pearl'))).toHaveLength(MOST.full);
    expect(choose('lite', list(60, 'pearl'))).toHaveLength(MOST.lite);
    expect(choose('solid', list(60, 'ink'))).toEqual([]);
  });
  it('the bar of a call and what is over the page come first, then primary actions; what is drawn stays', () => {
    const got = choose('full', [...list(20, 'pearl'), ...list(1, 'ink'), ...list(1, 'bar'), { host: 'kept', kind: 'pearl', mounted: true }]);
    expect(got.slice(0, 3).map((c) => c.host)).toEqual(['bar0', 'ink0', 'kept']);
  });
  it('what a sheet covers comes last: it gives its place up, and never takes one', () => {
    const under = list(5, 'ink', true).map((c) => ({ ...c, covered: true }));
    expect(choose('lite', [...under, ...list(3, 'pearl')]).map((c) => c.host)).toEqual(['pearl0', 'pearl1', 'pearl2', 'ink0', 'ink1']);
    expect(choose('full', [{ host: 'under', kind: 'ink', mounted: false, covered: true }])).toEqual([]);
  });
  it('on a modest device nothing pictures the page', () => {
    expect(choose('lite', [...list(2, 'lens'), ...list(1, 'bar'), ...list(1, 'ink')]).map((c) => c.kind)).toEqual(['bar', 'ink']);
  });
});

describe('over a video that is moving', () => {
  const box = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });
  it('only what is seen through gives way, and only where it touches the picture', () => {
    expect((['ink', 'pearl', 'field', 'bar', 'lens'] as GlassKind[]).filter(isClear)).toEqual(['lens']);
    const video = [box(0, 100, 390, 300)];
    expect(touches(box(10, 120, 44, 44), video)).toBe(true);
    expect(touches(box(10, 80, 44, 44), video)).toBe(true);
    expect(touches(box(10, 40, 44, 44), video)).toBe(false);
    expect(touches(box(10, 56, 44, 44), video)).toBe(false);
    expect(touches(box(10, 120, 44, 44), [])).toBe(false);
  });
  it('no glass of the app is drawn on every frame', () => {
    for (const f of walk('components/ui/glass').filter((x) => /\.tsx?$/.test(x))) expect(read(f), f).not.toMatch(/\blive(=|:\s*true)/);
  });
});

describe('when the processor would draw it', () => {
  it('the names of software drawing are known, and no graphics card is taken for one', () => {
    for (const n of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'Apple Software Renderer']) expect(drawnBySoftware(n), n).toBe(true);
    for (const n of ['Adreno (TM) 740', 'Mali-G78', 'PowerVR Rogue GE8320', 'Apple GPU', 'ANGLE (Samsung Xclipse 920)', 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620)', '', null]) expect(drawnBySoftware(n), String(n)).toBe(false);
  });
});

describe('where nobody has measured it', () => {
  it('Safari does not say who draws, so it keeps the glass of the stylesheet; Chrome on a Mac does say', () => {
    expect(hidesItsName('Apple GPU')).toBe(true);
    for (const n of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'Apple M1, or similar', 'Adreno (TM) 740', 'Mali-G78', '', null]) expect(hidesItsName(n), String(n)).toBe(false);
  });

  /** Plays these moments as frames and says whether it gave up. */
  const play = (gaps: number[]) => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => { frames.length = 0; });
    const from = 1000; let now = from;
    vi.spyOn(performance, 'now').mockReturnValue(from);
    const giveUp = vi.fn();
    const end = watchStart(giveUp);
    for (const g of gaps) { now += g; frames.shift()?.(now); }
    end();
    return { gaveUp: giveUp.mock.calls.length, left: frames.length };
  };
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

  it('one frame that holds the page while it starts is enough to give it up, once, and is remembered', () => {
    expect(play([16, 17, HELD_MS + 50, 16, 900])).toEqual({ gaveUp: 1, left: 0 });
    expect(Number(localStorage.getItem('hl.lg.slow'))).toBeGreaterThan(0);
  });
  it('a slow but steady device keeps it, and after the start nobody watches', () => {
    expect(play(Array(12).fill(HELD_MS - 50)).gaveUp).toBe(0);
    expect(play([...Array(170).fill(16), 5000]).gaveUp).toBe(0);
    expect(localStorage.getItem('hl.lg.slow')).toBeNull();
  });
  it('who asks for it by hand is not watched', () => {
    sessionStorage.setItem('hl.lg.kit', 'on');
    expect(play([900]).gaveUp).toBe(0);
  });
});

describe('when it is not wanted', () => {
  it('Less glass is a synced setting, off by default, and only a real true turns it on', () => {
    expect(DEFAULT_PXE_SETTINGS.reduce_glass).toBe(false);
    const html = document.documentElement;
    for (const v of ['true', 1, null, undefined]) { applyLessGlass(html, v); expect(html.hasAttribute(LESS_ATTR)).toBe(false); }
    applyLessGlass(html, true); expect(html.hasAttribute(LESS_ATTR)).toBe(true);
    applyLessGlass(html, false); expect(html.hasAttribute(LESS_ATTR)).toBe(false);
    expect(read('app/liquid-glass.css')).toContain('html:is([data-lg-tier="solid"], [data-lg-less])');
  });
  it('those who ask are told when it starts and when it stops', () => {
    const heard = vi.fn();
    const end = onGlassKit(heard);
    const kit = { drop: () => null } as GlassKit;
    setGlassKit(kit); setGlassKit(kit); expect(glassKit()).toBe(kit); expect(heard).toHaveBeenCalledTimes(1);
    setGlassKit(null); expect(heard).toHaveBeenCalledTimes(2);
    end(); setGlassKit(kit); expect(heard).toHaveBeenCalledTimes(2); setGlassKit(null);
  });
});

describe('the kit is a copy, and one door leads to it', () => {
  const dir = 'components/liquid-glass';
  const vendored = JSON.parse(read(`${dir}/VENDORED.json`)) as { commit: string; files: Array<{ sha256: string; path: string }> };
  it('byte for byte the files of the commit it names', () => {
    expect(vendored.commit).toMatch(/^[0-9a-f]{40}$/);
    const here = walk(dir).map((f) => f.slice(dir.length + 1)).filter((f) => f !== 'VENDORED.json' && f !== 'README.md').sort();
    expect(here).toEqual(vendored.files.map((f) => f.path).sort());
    for (const f of vendored.files) expect(createHash('sha256').update(readFileSync(`${dir}/${f.path}`)).digest('hex'), f.path).toBe(f.sha256);
  });
  it('only components/ui/glass imports it, and nothing the page starts with imports that', () => {
    const files = ['app', 'components', 'lib'].flatMap(walk).filter((f) => /\.tsx?$/.test(f) && !f.startsWith(dir));
    const kit = files.filter((f) => /from '@\/components\/liquid-glass\//.test(read(f)));
    expect(kit.length).toBeGreaterThan(2);
    expect(kit.filter((f) => !f.startsWith('components/ui/glass/'))).toEqual([]);
    expect(files.filter((f) => !f.startsWith('components/ui/glass/') && /^import[^\n]*from '@\/components\/ui\/glass\//m.test(read(f)))).toEqual([]);
  });
  it('sends nothing: no request, no worker, no picture turned into a file', () => {
    for (const f of [...walk(dir), ...walk('components/ui/glass')].filter((x) => /\.tsx?$/.test(x))) expect(read(f), f).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|toDataURL|toBlob\(|new Worker|localStorage|indexedDB/);
  });
  it('what is secret is left out of its pictures: the PIN, link codes, pairing codes; what is typed never enters them', () => {
    for (const f of ['components/chat/pin/PinPrompt.tsx', 'components/link/PhoneLinkQr.tsx', 'components/connect/ConnectView.tsx', 'components/connect/AddThisDevice.tsx', 'components/link/DeviceKeyApprover.tsx']) expect(read(f), f).toMatch(/data-lg-secret="" data-glass-skip=""/);
    expect(read(`${dir}/dom-snapshot.ts`)).not.toMatch(/\.value\b/);
  });
  it('its licences are in NOTICE and in the app', () => {
    const notice = read('NOTICE');
    expect(notice).toContain('bilalgursen/liquid-glass');
    expect(notice).toContain('unzoid');
    expect(existsSync(`${dir}/LICENSE`)).toBe(true);
  });
});
