// The message engine of Ledger Chat (engine/crates/wire-wasm), the same program that the app runs in the browser, in this
// process. It has no network and no wallet: it is given bytes and gives bytes (runner.js), and its database is one encrypted
// file in the agent's folder (files.js).
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { lockFolder, withFiles } from './files.js';
import { fromHex } from './core.js';

const PLACE = new URL('../../engine/', import.meta.url);
let times = 0;

export const hasEngine = (place = PLACE) => existsSync(new URL('wire_wasm_bg.wasm', place));

/** For the installer: whether the engine came with this copy, and starts here. */
export async function checkEngine(place = PLACE) {
  if (!hasEngine(place)) return false;
  const wasm = await import(new URL('wire_wasm.js', place).href);
  await wasm.default({ module_or_path: readFileSync(new URL('wire_wasm_bg.wasm', place)) });
  return typeof wasm.Wire === 'function';
}

/** `key`: the 32 bytes that close the database. `address`: whose device this is. */
export async function openEngine({ folder, name, key, address, place = PLACE }) {
  if (!hasEngine(place)) throw new Error('This copy of ledgerchat-agent came without its message engine. Install it again from Ledger Chat (Settings → Ledger Chat Agent).');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const letGo = lockFolder(folder);
  let disk = null, wire = null, shut = () => {};
  try {
    // Each one has a program of its own: opening it again after closing it starts from nothing.
    const wasm = await import(`${new URL('wire_wasm.js', place).href}?${++times}`);
    await wasm.default({ module_or_path: readFileSync(new URL('wire_wasm_bg.wasm', place)) });
    [disk, shut] = await withFiles(folder, () => wasm.Disk.open('.wire'));
    wire = new wasm.Wire(disk, name, key, fromHex(address));
  } catch (e) {
    disk?.free();
    shut();
    letGo();
    throw e;
  }
  const core = {
    opened: (token) => wire.opened(token),
    closed: () => wire.closed(),
    received: (bytes) => wire.received(bytes, Date.now()),
    outgoing: () => wire.outgoing(Date.now()),
    wakeAt: () => wire.wakeAt() ?? null,
    news: () => JSON.parse(wire.news()),
    signed: (signature, at) => wire.signed(signature, at),
    call: (what, args) => JSON.parse(wire.call(what, JSON.stringify(args), Date.now())),
  };
  let over = false;
  return { core, close: () => { if (over) return; over = true; wire.free(); disk.free(); shut(); letGo(); } };
}
