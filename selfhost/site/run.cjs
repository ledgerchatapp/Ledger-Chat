/**
 * The first program of the app of ledgerchat.org when it lives here (selfhost/site.yml): it takes what production was told out of SITE, puts over
 * it what this machine says, which are the names in OVER, and starts the app as always (start.sh), or what comes after it. SITE goes no further.
 */
'use strict';
const { spawn } = require('node:child_process');
const { SITE, OVER = '', ...here } = process.env;
if (!SITE) { console.error('[site] SITE is not here: ./ledgerchat bring'); process.exit(1); }
const over = Object.fromEntries(OVER.split(/\s+/).filter((k) => k in here).map((k) => [k, here[k]]));
const [what, ...rest] = process.argv.length > 2 ? process.argv.slice(2) : ['sh', '/app/start.sh'];
const app = spawn(what, rest, { stdio: 'inherit', env: { ...here, ...JSON.parse(Buffer.from(SITE, 'base64').toString('utf8')), ...over } });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => app.kill(s));
app.on('exit', (code) => process.exit(code ?? 1));
