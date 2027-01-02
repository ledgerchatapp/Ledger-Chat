/**
 * Figures read from the repository on the server, once per process, never typed by hand:
 * the number of test files and two library versions. Used by the phone landing
 * (components/landing/mobile); the desktop landing keeps its own copy in ImmersiveLanding.tsx,
 * which this change does not touch.
 */
import fs from 'node:fs';
import path from 'node:path';
import { wireConfig } from '@/lib/wire/config';


let VERSIONS: { xmtp: string; aztecNr: string } | null = null;
export function versions(): { xmtp: string; aztecNr: string } {
  if (VERSIONS) return VERSIONS;
  const read = (p: string) => { try { return fs.readFileSync(path.join(process.cwd(), p), 'utf8'); } catch { return ''; } };
  const xmtp = (JSON.parse(read('package.json') || '{}').dependencies ?? {})['@xmtp/browser-sdk'] ?? '';
  const aztecNr = /aztec-nr", tag = "(v[\d.]+)"/.exec(read('contracts/aztec/escrow/Nargo.toml'))?.[1] ?? '';
  // The version of their SDK, which is not the one of our engine.
  VERSIONS = { xmtp: wireConfig() ? '' : xmtp, aztecNr };
  return VERSIONS;
}
