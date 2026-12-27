// Made from lib/wire/core.ts by scripts/wire/agent.mjs. Do not change it here.
/**
 * lib/wire/core.ts: what the message engine offers to whoever runs it (engine/crates/wire-app).
 *
 * In a browser it is WebAssembly in a worker (lib/wire/worker.ts). In the tests, and in the agent, it is the same engine as
 * a program. Both are asked in the same way, so everything above this line is the same code.
 */
export const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function fromHex(s) {
    const t = s.replace(/^0x/, '');
    if (!/^([0-9a-f]{2})*$/i.test(t))
        throw new Error('not hexadecimal');
    return Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16));
}
