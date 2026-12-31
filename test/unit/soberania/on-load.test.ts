/**
 * No file of the server does anything outside by being loaded. Next.js loads every route when it starts, so what a file does then, each server
 * does for ever, with nobody asking. lib/priceHelper.ts did it with Binance (scripts/soberania/sin-nadie.sh found it, 31 Dec 2026).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const DOES = /^(?:setTimeout|setInterval|setImmediate|queueMicrotask|fetch|axios(?:\.\w+)?|WebSocket|EventSource|connect\w*|start[A-Z]\w*|(?:void )?\w*[cC]onnect)$/;
/** What a file does when it is loaded: calls that are not inside a function, a class or a method. */
function onLoad(file: string, source: string): string[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true), found: string[] = [];
  const look = (n: ts.Node) => {
    if (ts.isFunctionLike(n) || ts.isClassLike(n)) return;
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && DOES.test(n.expression.getText(tree))) found.push(`${file}: ${n.getText(tree).slice(0, 60).replace(/\s+/g, ' ')}`);
    ts.forEachChild(n, look);
  };
  look(tree);
  return found;
}
/** Only in the browser, and it asks nobody. */
const KNOWN = ['lib/activities/store.ts: setInterval(() => useActivities.getState().sweep(), 15_000)'];

describe('loading a file of the server', () => {
  it('starts nothing', () => {
    const files = execFileSync('git', ['ls-files', '--', 'lib', 'app/api', 'middleware.ts', 'instrumentation.ts'], { encoding: 'utf8', maxBuffer: 32e6 }).split('\n').filter((f) => /\.ts$/.test(f) && !/\.d\.ts$/.test(f));
    expect(files.length).toBeGreaterThan(500);
    expect(files.flatMap((f) => { const s = readFileSync(f, 'utf8'); return /setTimeout|setInterval|setImmediate|queueMicrotask|fetch|axios|WebSocket|EventSource|[cC]onnect|start[A-Z]/.test(s) ? onLoad(f, s) : []; })).toEqual(KNOWN);
  }, 60_000);
  it('and this would see it', () => {
    for (const s of ["if (typeof window === 'undefined') { setTimeout(connectBinanceWs, 2000); }", "const ws = new WebSocket('wss://x.example');", "export const price = fetch('https://x.example').then((r) => r.json());", 'startStream();', 'void connect();']) expect(onLoad('x.ts', s), s).toHaveLength(1);
    for (const s of ['export function a() { setTimeout(b, 1); }', 'export const a = () => fetch("/x");', 'class A { b = 1; c() { fetch("/x"); } }']) expect(onLoad('x.ts', s), s).toEqual([]);
  });
});
