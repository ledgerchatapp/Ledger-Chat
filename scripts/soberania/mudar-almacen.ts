/**
 * Moves the encrypted files from one store to another (lib/storage/move.ts, docs/runbooks/mudar-almacen.md).
 *
 *   npx tsx scripts/soberania/mudar-almacen.ts           only counts what there is in each. Changes nothing
 *   npx tsx scripts/soberania/mudar-almacen.ts --move    copies. It can be stopped and started again
 *   … --to-disk <folder> [--move]                        to the disk of a server of ours, where the app looks for them (./ledgerchat files-home). With
 *                                                        --until-still <seconds>, again and again until nothing new comes after that time
 *
 * It reads the same variables as the app: R2_* is where they go, R2_OLD_* where they come from. It never prints a key, and
 * it ends in 1 while something is left to move, and when there was nothing to move at all.
 *
 * `.mudanza-en-vuelo`, next to where it is run, has the names of what it was writing if it was killed. Do not delete it: the next time it
 * looks at those first.
 */
import { existsSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bytesOn, moveStore, moveUntilStill, onDisk, PREFIXES, type Flight } from '../../lib/storage/move';
import { oldStoreFromEnv, r2ConfigFromEnv, r2List, storeName, storeProblem, type R2Config } from '../../lib/storage/r2';

const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

async function count(c: R2Config): Promise<{ text: string; all: number }> {
  const said: string[] = []; let all = 0;
  for (const p of PREFIXES) {
    let n = 0, bytes = 0, next: string | undefined;
    do { const page = await r2List(c, p, next); n += page.items.length; bytes += page.items.reduce((a, x) => a + x.size, 0); next = page.next; } while (next);
    said.push(`${p} ${n} · ${mb(bytes)}`); all += bytes;
  }
  return { text: said.join('   '), all };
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
  const there = await count(from);
  console.log(`De ${storeName(from)}\n   ${there.text}\nA ${to ? `${storeName(to)}\n   ${(await count(to)).text}` : disk}`);
  if (disk) {
    // The database of the app is on this disk too, and it stops when there is no room left.
    const { bavail, bsize } = statfsSync(disk), free = bavail * bsize, left = Math.max(0, there.all - await bytesOn(disk)), margin = Number(process.env.MUDANZA_MARGEN_MB || 5_000) * 1e6;
    if (free - left < margin) { console.error(`No caben: vienen ${mb(left)}, y en este disco quedan ${mb(free)}. Tienen que sobrar ${mb(margin)}.`); return 2; }
  }
  if (!process.argv.includes('--move')) { console.log('No se ha copiado nada. Para copiar: --move'); return 0; }
  const once = () => moveStore(from, to ?? onDisk(disk), { flight: flightOn(disk ? path.join(disk, '..', '.mudanza-en-vuelo') : '.mudanza-en-vuelo'), said: (x) => console.log(`${x.seen} vistos · ${x.copied} copiados (${mb(x.bytes)}) · ${x.same} ya estaban · ${x.gone} borrados mientras tanto · ${x.bad.length} mal`) });
  const at = process.argv.indexOf('--until-still'), seconds = at < 0 ? -1 : Number(process.argv[at + 1]);
  if (at >= 0 && !(seconds >= 0)) { console.error('--until-still pide un número de segundos.'); return 2; }
  const { still, last: m } = at < 0 ? { still: true, last: await once() } : await moveUntilStill(once, { settleMs: seconds * 1_000 });
  if (!still && !m.bad.length) { console.error('Siguen llegando archivos al antiguo. Repite la orden.'); return 1; }
  for (const b of m.bad.slice(0, 20)) console.error(`MAL ${b.key}: ${b.why}`);
  if (m.other) console.log(`${m.other} con un nombre que no es de Ledger Chat. Se quedan donde están.`);
  if (m.bad.length) { console.log('Queda algo por copiar. Repite la misma orden.'); return 1; }
  if (!m.seen && !disk) { console.error('El antiguo no tiene ningún archivo. Comprueba que es ese antes de borrar nada.'); return 1; }
  console.log(`Los ${m.seen} archivos del antiguo están en el nuevo, comprobados uno a uno.`);
  return 0;
}
main().then((code) => { process.exitCode = code; }, (e) => {
  const why = (e as { cause?: { code?: string } })?.cause?.code;
  console.error(why ? `Un almacén no contesta (${why}). Mira su dirección.` : e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
