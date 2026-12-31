/**
 * Moves the encrypted files from one store to another (lib/storage/move.ts, docs/runbooks/mudar-almacen.md).
 *
 *   npx tsx scripts/soberania/mudar-almacen.ts           only counts what there is in each. Changes nothing
 *   npx tsx scripts/soberania/mudar-almacen.ts --move    copies. It can be stopped and started again
 *   … --to-disk <folder> [--move]                        to the disk of a server of ours, where the app looks for them (./ledgerchat files-home)
 *
 * It reads the same variables as the app: R2_* is where they go, R2_OLD_* where they come from. It never prints a key, and
 * it ends in 1 while something is left to move, and when there was nothing to move at all.
 *
 * `.mudanza-en-vuelo`, next to where it is run, has the names of what it was writing if it was killed. Do not delete it: the next time it
 * looks at those first.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { moveStore, onDisk, PREFIXES, type Flight } from '../../lib/storage/move';
import { oldStoreFromEnv, r2ConfigFromEnv, r2List, storeName, storeProblem, type R2Config } from '../../lib/storage/r2';

const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

async function count(c: R2Config): Promise<string> {
  const said: string[] = [];
  for (const p of PREFIXES) {
    let n = 0, bytes = 0, next: string | undefined;
    do { const page = await r2List(c, p, next); n += page.items.length; bytes += page.items.reduce((a, x) => a + x.size, 0); next = page.next; } while (next);
    said.push(`${p} ${n} · ${mb(bytes)}`);
  }
  return said.join('   ');
}

function flightOn(file: string): Flight {
  const names = new Set(existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);
  const keep = () => (names.size ? writeFileSync(file, [...names].join('\n')) : rmSync(file, { force: true }));
  return { left: () => [...names], add: (k) => { names.add(k); keep(); }, done: (k) => { if (names.delete(k)) keep(); } };
}

async function main(): Promise<number> {
  const disk = process.argv.includes('--to-disk') ? path.resolve(process.argv[process.argv.indexOf('--to-disk') + 1] || '.') : '';
  if (disk && !existsSync(disk)) { console.error(`No existe la carpeta ${disk}.`); return 2; }
  const wrong = storeProblem(), to = disk ? null : r2ConfigFromEnv(), from = oldStoreFromEnv(disk ? { ...process.env, FILES_HERE: '1' } : process.env);
  if (wrong) { console.error(`${wrong}. Es https://… sin nada detrás.`); return 2; }
  if (!(to || disk) || !from) { console.error('Faltan variables: R2_* es el almacén nuevo y R2_OLD_* el antiguo (docs/runbooks/mudar-almacen.md).'); return 2; }
  if (to && storeName(to) === storeName(from)) { console.error('El nuevo y el antiguo son el mismo.'); return 2; }
  console.log(`De ${storeName(from)}\n   ${await count(from)}\nA ${to ? `${storeName(to)}\n   ${await count(to)}` : disk}`);
  if (!process.argv.includes('--move')) { console.log('No se ha copiado nada. Para copiar: --move'); return 0; }
  const m = await moveStore(from, to ?? onDisk(disk), { flight: flightOn(disk ? path.join(disk, '..', '.mudanza-en-vuelo') : '.mudanza-en-vuelo'), said: (s) => console.log(`${s.seen} vistos · ${s.copied} copiados (${mb(s.bytes)}) · ${s.same} ya estaban · ${s.gone} borrados mientras tanto · ${s.bad.length} mal`) });
  for (const b of m.bad.slice(0, 20)) console.error(`MAL ${b.key}: ${b.why}`);
  if (m.other) console.log(`${m.other} con un nombre que no es de Ledger Chat. Se quedan donde están.`);
  if (m.bad.length) { console.log('Queda algo por copiar. Repite la misma orden.'); return 1; }
  if (!m.seen) { console.error('El antiguo no tiene ningún archivo. Comprueba que es ese antes de borrar nada.'); return 1; }
  console.log(`Los ${m.seen} archivos del antiguo están en el nuevo, comprobados uno a uno.`);
  return 0;
}
main().then((code) => { process.exitCode = code; }, (e) => {
  const why = (e as { cause?: { code?: string } })?.cause?.code;
  console.error(why ? `Un almacén no contesta (${why}). Mira su dirección.` : e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
