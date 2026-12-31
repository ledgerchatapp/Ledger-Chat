#!/usr/bin/env node
/**
 * Who outside Ledger Chat the code can talk to, read from the code and held against lib/privacy/outside.json.
 *
 *   node scripts/soberania/dependencias.mjs           writes docs/plan/soberania/DEPENDENCIAS.md
 *   node scripts/soberania/dependencias.mjs --check   exit 1 when the code names somebody who is not in the list, when
 *                                                     the list names somebody the code no longer does, or when the page is old
 *
 * It reads the strings of each file with TypeScript's own parser, so a comment does not count. An address put together with
 * variables counts with a 0 in their place: `https://${a}.example.org` is 0.example.org.
 *
 * What it cannot see: an address that comes whole from a variable, from a message, from inside a library, or cut on purpose to
 * get past it. It keeps honest people from forgetting; it does not stop somebody who hides. For that there is the day with nobody
 * outside (scripts/soberania/sin-nadie.sh, in .github/workflows/selfhost.yml), which looks at what leaves.
 *
 * A link asks nobody until somebody opens it, so an address in an `href` of the page, in the words of a text or in the list of sources of
 * a document does not count. The same address in a picture, a frame, a stylesheet or a request does.
 *
 * It reads the app and what its pages load (public/*.js). Not the relay, the engine, the packages nor vendor/: they are other programs.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGE = 'docs/plan/soberania/DEPENDENCIAS.md', LIST = 'lib/privacy/outside.json';
const NAME = String.raw`([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+)`;
/** With its protocol, or with the one of the page (`//cdn.example.org/x`). */
const ADDRESS = new RegExp(String.raw`(?:\b(?:https?|wss?|ftp):|^|["'(=\s])\/\/(?:[^\s/@"'\x60]*@)?${NAME}|\b(?:stuns?|turns?):${NAME}`, 'gi');
/** A string that is nothing but the name of a server, as PeerJS and coturn take them: `relay.example.org`. `org.ledgerchat.app` is an Android app. */
const BARE = /^(?!(?:com|org)\.)((?:[a-z0-9-]+\.)+(?:org|com|net|io|xyz|dev|network|app|money|cloud|live|chat|finance|me|ai|eu|co|us|uk|tv|gg|sh|tech|site|online|pro|info|biz|link|page))(?::\d{1,5})?$/i;
/** Endings that nobody can have (RFC 2606, RFC 6761 and RFC 6762). */
const NOBODY = /\.(?:local|localhost|invalid|test|example)$/i;
/** Where a name is the name of a server, whatever it ends in. */
const SERVER = /^(?:host|hostname|server|domain|relay|endpoint|origin)$/i;
/** Data files and pages of text name their sources in fields like these. */
const LINK = /^(?:href|url|link|source|sources|src_url|cite|sameAs|license|more|site|page|see|proof|evidence|official|canonical|read|repo|doc|docs|@id|@context)$/i;
const TEXTS = /^(lib\/docs\/|lib\/seo\/|lib\/i18n\/|lib\/landing\/|app\/(?!api\/))/;

/** The hosts that one file could ask. */
export function hostsOf(file, source) {
  const found = new Set();
  const keep = (host) => { if (!NOBODY.test(host)) found.add(host.toLowerCase()); };
  const add = (s) => { for (const m of s.matchAll(ADDRESS)) keep(m[1] ?? m[2]); };
  if (file.endsWith('.json')) { if (!TEXTS.test(file)) add(source); return found; }
  if (file.endsWith('.css')) { for (const m of source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:url\(|@import)\s*['"]?([^'")\s]+)/gi)) add(m[1]); return found; }
  const K = ts.SyntaxKind, texts = TEXTS.test(file), asks = /\b(?:fetch|axios|WebSocket|EventSource|sendBeacon|importScripts|XMLHttpRequest)\b/.test(source);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : /\.m?js$/.test(file) ? ts.ScriptKind.JS : undefined);
  const nameOf = (n) => n?.name?.getText?.(tree)?.replace(/['"]/g, '') ?? '';
  /** The field or the attribute that a string is the value of, through the lists and the choices that hold it. */
  const holder = (n) => {
    let p = n.parent;
    while (p && (ts.isArrayLiteralExpression(p) || ts.isParenthesizedExpression(p) || ts.isConditionalExpression(p) || ts.isJsxExpression(p) || ts.isAsExpression(p) || (ts.isBinaryExpression(p) && [K.BarBarToken, K.QuestionQuestionToken, K.PlusToken].includes(p.operatorToken.kind)) || (ts.isCallExpression(p) && /^(?:say|t|tr|__t)$/.test(p.expression.getText(tree))))) p = p.parent;
    return p;
  };
  /** Only a link: whoever reads has to open it. */
  const onlyLink = (n, text) => {
    const h = holder(n);
    if (h && ts.isJsxAttribute(h)) return nameOf(h) === 'href' && !/^link$/i.test(h.parent.parent.tagName?.getText(tree) ?? '');
    if (!texts) return false;
    if (h && ts.isVariableDeclaration(h) && !file.startsWith('app/') && !asks) return true;
    return (h && ts.isPropertyAssignment(h) && LINK.test(nameOf(h))) || /\]\(https?:|\s\S*\s/.test(text.trim());
  };
  /** The name of a server, alone. */
  const bareOf = (n, text) => {
    const h = holder(n), server = h && (ts.isPropertyAssignment(h) || ts.isVariableDeclaration(h)) && SERVER.test(nameOf(h));
    const bare = BARE.exec(text) ?? (server ? /^((?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*)(?::\d{1,5})?$/i.exec(text) : null);
    if (bare && (server || !texts)) keep(bare[1]);
  };
  const visit = (n) => {
    if (ts.isTemplateExpression(n)) {
      // After a whole name comes its path; anywhere else, a piece of the name.
      const text = n.templateSpans.reduce((a, s) => `${a}${/:\/\/[^/\s]+\.[a-z]{2,}$/i.test(a) ? '/' : '0'}${s.literal.text}`, n.head.text);
      if (!onlyLink(n, text)) { add(text); bareOf(n, text); }
      n.templateSpans.forEach((s) => visit(s.expression));
      return;
    }
    if (ts.isJsxText(n) && !texts) add(n.text);
    if (ts.isStringLiteralLike(n) && !onlyLink(n, n.text)) {
      add(n.text); bareOf(n, n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(tree);
  return found;
}

const covers = (pattern, host) => (pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern);
/** An exact name wins over a pattern. */
export function ownerOf(host, list) {
  return list.in_code.find((e) => e.hosts.includes(host)) ?? list.in_code.find((e) => e.hosts.some((h) => covers(h, host)));
}

/** `seen`: host -> files. Gives what is wrong, in words. */
export function compare(seen, list) {
  const wrong = [];
  for (const [host, files] of [...seen].sort()) if (!ownerOf(host, list)) wrong.push(`${host} is not in ${LIST} (${[...files].slice(0, 3).join(', ')})`);
  const all = list.in_code.flatMap((e) => e.hosts);
  for (const h of all) if (![...seen.keys()].some((s) => covers(h, s))) wrong.push(`${LIST} names ${h}, and the code no longer does`);
  for (const h of new Set(all.filter((x, i) => all.indexOf(x) !== i))) wrong.push(`${h} is twice in ${LIST}`);
  for (const e of [...list.in_code, ...list.around]) {
    if (!/^(ours|N[0-3])$/.test(e.level)) wrong.push(`${e.who}: there is no level ${e.level}`);
    if (e.level === 'N3' && !e.instead) wrong.push(`${e.who} has no other, and the list does not say what is done about it`);
  }
  for (const e of list.in_code) if (!['chat', 'use', 'server', 'link', 'name'].includes(e.asked)) wrong.push(`${e.who}: asked is ${e.asked}`);
  return wrong;
}

export function readCode(root = ROOT) {
  const files = execFileSync('git', ['ls-files', '--', 'app', 'lib', 'components', 'hooks', 'context', 'config', 'public/*.js', 'middleware.ts', 'next.config.js', 'instrumentation.ts'], { cwd: root, encoding: 'utf8', maxBuffer: 64e6 })
    .split('\n').filter((f) => /\.(tsx?|jsx?|mjs|json|css)$/.test(f) && !/\.d\.ts$/.test(f) && f !== LIST && existsSync(path.join(root, f)));
  const seen = new Map();
  for (const f of files) for (const h of hostsOf(f, readFileSync(path.join(root, f), 'utf8'))) seen.set(h, (seen.get(h) ?? new Set()).add(f));
  return seen;
}

const ASKED = { chat: 'Sola, con el chat abierto', use: 'Al usar esa función', server: 'Nuestro servidor', link: 'Si la persona abre el enlace', name: 'Nunca' };
export function page(seen, list) {
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');
  const places = (e) => { const f = new Set(); for (const [h, files] of seen) if (ownerOf(h, list) === e) for (const x of files) f.add(x); const all = [...f].sort(); return all.slice(0, 3).map((x) => `\`${x}\``).join(', ') + (all.length > 3 ? ` y ${all.length - 3} más` : ''); };
  const count = (es) => ['N3', 'N2', 'N1', 'N0'].map((l) => `${l}: ${es.filter((e) => e.level === l).length}`).join(' · ');
  return `# De quién depende Ledger Chat

Lo escribe \`node scripts/soberania/dependencias.mjs\` leyendo el código. **No lo edites a mano:** quién es cada uno y su nivel están en \`${LIST}\`.

| Nivel | Si esa empresa desaparece esta noche |
|---|---|
| N0 | No pasa nada |
| N1 | El chat sigue. Se pierde un extra |
| N2 | Se sustituye en menos de una hora, con un ensayo hecho |
| N3 | No hay otro, o nadie lo ha ensayado |

## A quién nombra el código

${count(list.in_code)}

| Quién | Para qué | Quién le pregunta | Nivel | En su lugar | Dónde |
|---|---|---|---|---|---|
${list.in_code.filter((e) => e.asked !== 'name').map((e) => `| ${cell(e.who)} | ${cell(e.for)} | ${ASKED[e.asked]} | ${e.level === 'ours' ? 'Nuestro' : e.level} | ${cell(e.instead ?? '')} | ${places(e)} |`).join('\n')}

## Lo que sostiene la app y no se ve en el código

${count(list.around)}

| Quién | Para qué | Nivel | En su lugar |
|---|---|---|---|
${list.around.map((e) => `| ${cell(e.who)} | ${cell(e.for)} | ${e.level} | ${cell(e.instead ?? '')} |`).join('\n')}
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = JSON.parse(readFileSync(path.join(ROOT, LIST), 'utf8')), seen = readCode();
  const wrong = compare(seen, list), text = page(seen, list), at = path.join(ROOT, PAGE);
  if (process.argv.includes('--check')) {
    if (!existsSync(at) || readFileSync(at, 'utf8') !== text) wrong.push(`${PAGE} is old: node scripts/soberania/dependencias.mjs`);
  } else writeFileSync(at, text);
  if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
  console.log(`${seen.size} addresses in the code, all of them known: ${list.in_code.length} outsiders, and ${list.around.length} more around it.`);
}
