/**
 * The slim image (scripts/deploy/slim.mjs, docs/runbooks/imagen-ligera.md): what stays, what goes, and that nothing changes until the
 * operator asks for it. The real images are built and compared in .github/workflows/production-image.yml.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { BY_NAME, PROGRAMS, idle, packageOf, slim } from '../../../scripts/deploy/slim.mjs';

let root = '';
const put = (f: string, text = '') => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
const pkg = (at: string, dependencies: Record<string, string> = {}, more = {}) => { put(`${at}/package.json`, JSON.stringify({ name: at, dependencies, ...more })); put(`${at}/index.js`, 'x'.repeat(100)); };
const there = (f: string) => existsSync(join(root, f));

function app() {
  root = mkdtempSync(join(tmpdir(), 'slim-'));
  for (const n of ['react', 'react-dom', 'prisma', '@prisma/client', 'sharp', 'tsx', '@zkpassport/sdk']) pkg(`node_modules/${n}`);
  pkg('node_modules/next', { '@next/env': '1' }, { optionalDependencies: { '@next/swc-linux-x64-gnu': '1' } });
  pkg('node_modules/@next/env'); pkg('node_modules/@next/swc-linux-x64-gnu');
  pkg('node_modules/pg', { 'pg-types': '1' }); pkg('node_modules/pg-types'); pkg('node_modules/pg/node_modules/pg-types'); // Node takes the nearer one
  pkg('node_modules/traced'); put('node_modules/traced/index.js.map', '{}'); put('node_modules/traced/index.d.ts', 'x');
  pkg('node_modules/hardhat', { solc: '1' }); pkg('node_modules/solc'); pkg('node_modules/hardhat/node_modules/kept-inside');
  pkg('node_modules/later'); pkg('node_modules/commented');
  for (const p of PROGRAMS) if (/\.\w+$/.test(p)) put(p, '// asks for nothing\n');
  put('scripts/railway-pre-deploy.js', "const { Client } = require('pg');\n// const x = require('commented')\n * from 'commented'\n");
  put('.next/server/app/a/page.js', 'module.exports = require("@zkpassport/sdk"); module.exports = import("later/part");module.exports = require("node:fs")');
  put('.next/server/app/a/page.js.nft.json', JSON.stringify({ version: 1, files: ['../../../../node_modules/traced/index.js', '../../../../node_modules/hardhat/node_modules/kept-inside/index.js', '../../../../package.json'] }));
  mkdirSync(join(root, 'node_modules/.bin'), { recursive: true });
  symlinkSync('../hardhat/index.js', join(root, 'node_modules/.bin/hardhat')); symlinkSync('../prisma/index.js', join(root, 'node_modules/.bin/prisma'));
  put('node_modules/.prisma/client/engine.so.node', 'engine');
}
beforeAll(app); afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('slim.mjs', () => {
  it('only looking, it touches nothing', () => {
    const r = slim({ root, look: true });
    expect(r.out).toBeGreaterThan(0); expect(r.after).toBeLessThan(r.before);
    expect(there('node_modules/solc/index.js') && there('node_modules/traced/index.js.map')).toBe(true);
  });

  it('keeps what Next.js wrote down, what the server leaves to Node and what our programs ask for, and takes out the rest', () => {
    slim({ root });
    for (const n of ['traced', 'later', '@zkpassport/sdk', 'pg', 'pg/node_modules/pg-types', '@next/env', 'hardhat/node_modules/kept-inside', ...BY_NAME]) expect(there(`node_modules/${n}/index.js`), n).toBe(true);
    for (const n of ['hardhat/index.js', 'solc', 'commented', 'pg-types', '@next/swc-linux-x64-gnu', 'traced/index.js.map', 'traced/index.d.ts']) expect(there(`node_modules/${n}`), n).toBe(false);
    // The program that applies the migrations and the engine of the database stay; an order that leads nowhere does not.
    expect(there('node_modules/.bin/prisma') && there('node_modules/.prisma/client/engine.so.node')).toBe(true);
    expect(there('node_modules/.bin/hardhat')).toBe(false);
  });

  it('stops before touching anything if something that every start needs would go, or if there is no build', () => {
    rmSync(root, { recursive: true, force: true }); app();
    writeFileSync(join(root, 'scripts/railway-pre-deploy.js'), '// nothing');
    expect(() => slim({ root })).toThrow(/pg would have been taken out/);
    rmSync(join(root, '.next'), { recursive: true });
    expect(() => slim({ root })).toThrow(/build first/);
    expect(there('node_modules/solc/index.js')).toBe(true);
  });

  it('knows a package by its file, and a program for another machine', () => {
    expect([packageOf('node_modules/a/b.js'), packageOf('node_modules/@s/a/node_modules/@t/b/c.js'), packageOf('lib/a.ts'), packageOf('node_modules/.prisma/client/x')]).toEqual(['node_modules/a', 'node_modules/@s/a/node_modules/@t/b', null, null]);
    expect(idle('node_modules/@aztec/bb.js/build/arm64-macos/bb') && idle('node_modules/@img/sharp-linuxmusl-x64/lib/x.node')).toBe(true);
    const here = process.arch === 'arm64' ? 'arm64' : 'amd64';
    expect(idle(`node_modules/@aztec/bb.js/build/${here}-linux/bb`) || idle('node_modules/@img/sharp-linux-x64/lib/x.node') || idle('node_modules/a/map.js')).toBe(false);
  });

  it('every program of the list exists', () => { expect(PROGRAMS.filter((p: string) => !existsSync(p))).toEqual([]); });
});

describe('the image of production', () => {
  const docker = readFileSync('Dockerfile', 'utf8');

  it('is the whole one until LEDGER_IMAGE says slim', () => {
    expect(docker).toContain('FROM built-${LEDGER_IMAGE:-whole} AS built\n');
    expect(docker.slice(0, docker.indexOf('\nFROM '))).toMatch(/^ARG LEDGER_IMAGE$/m); // where it can choose a stage
    expect(docker).toMatch(/^FROM builder AS built-whole\nFROM builder AS built-slim\nRUN /m);
    expect(docker.split('AS runner')[1]).toContain('COPY --from=built /app ./');
  });

  it('is not published slim without having loaded every page', () => {
    expect(docker).toContain('RUN node scripts/deploy/slim.mjs && node scripts/deploy/loads.mjs && node scripts/ops/starts.mjs --only-packages\n');
  });
});
