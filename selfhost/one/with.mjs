/** Runs a program of ours with what the app of this server is told: node with.mjs scripts/selfhost/invite.mjs 1 7 */
import { spawnSync } from 'node:child_process';
import { read } from '../setup.mjs';
import { STATE, told } from './run.mjs';

const v = read(STATE);
if (!v.HOST) { console.error('Nothing has started here yet'); process.exit(1); }
process.exit(spawnSync(process.execPath, process.argv.slice(2), { stdio: 'inherit', env: { PATH: process.env.PATH, HOME: '/tmp', DATA: process.env.DATA ?? '/data', ...told('app', v) } }).status ?? 1);
