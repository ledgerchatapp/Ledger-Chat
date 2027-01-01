// Made from lib/wire/runner.ts by scripts/wire/agent.mjs. Do not change it here.
import { fromHex } from './core.js';
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 30_000;
/** An answer that takes longer than this is not coming: the connection is dead although nobody said so. */
const ANSWER_MS = 20_000;
export class Runner {
    o;
    socket = null;
    listeners = new Set();
    turn = Promise.resolve();
    again;
    wake;
    patience;
    failures = 0;
    stopped = false;
    signing = false;
    /** The first thing that the engine is told. If it does not take it there is no connection and no answer: never a chat without it. */
    ready;
    constructor(o) {
        this.o = o;
        this.ready = o.log ? this.alone(async () => { await o.core.call('trustLog', { key: o.log }); }) : this.turn;
        this.ready.catch(() => { }); // whoever asks is told
    }
    /** One thing at a time with the engine: a program answers later than WebAssembly does. */
    alone(f) {
        const mine = this.turn.then(f, f);
        this.turn = mine.catch(() => { });
        return mine;
    }
    start() {
        void this.open();
    }
    /** The browser says that there is a network again. */
    nudge() {
        if (this.socket || this.stopped)
            return;
        this.failures = 0;
        clearTimeout(this.again);
        void this.open();
    }
    async open() {
        clearTimeout(this.again);
        if (this.stopped || this.socket)
            return;
        let socket = null;
        try {
            await this.ready;
            const token = await this.o.token();
            if (this.stopped || this.socket)
                return;
            socket = this.o.connect();
            this.socket = socket;
            const mine = socket;
            const live = () => this.socket === mine;
            socket.binaryType = 'arraybuffer';
            socket.onopen = () => void this.alone(async () => { if (live())
                await this.o.core.opened(token); }).catch((e) => this.broke(mine, e));
            socket.onmessage = (e) => {
                clearTimeout(this.patience);
                void this.alone(async () => {
                    if (!live())
                        return;
                    await this.o.core.received(new Uint8Array(e.data));
                    await this.flush();
                }).catch((why) => this.broke(mine, why));
            };
            socket.onclose = () => this.broke(mine);
            socket.onerror = () => this.broke(mine);
        }
        catch (e) {
            this.o.report?.('connect', e);
            if (socket)
                this.broke(socket, e);
            else
                this.later();
        }
    }
    broke(socket, why) {
        if (this.socket !== socket)
            return;
        this.socket = null;
        clearTimeout(this.patience);
        if (why)
            this.o.report?.('connection', why);
        try {
            socket.close();
        }
        catch { /* it was closed */ }
        void this.alone(async () => { await this.o.core.closed(); });
        this.tell({ kind: 'off' });
        this.later();
    }
    later() {
        if (this.stopped)
            return;
        const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** Math.min(this.failures++, 10));
        // Half of it at random, or after a cut everybody would come back at the same instant.
        this.again = setTimeout(() => void this.open(), wait / 2 + Math.random() * (wait / 2));
    }
    /** Sends what the engine has to say, and passes on its news. Only from inside `alone`. */
    async flush() {
        const { core } = this.o;
        const socket = this.socket;
        const out = await core.outgoing();
        if (socket && this.socket === socket && out.length) {
            out.forEach((b) => socket.send(b));
            clearTimeout(this.patience);
            this.patience = setTimeout(() => this.broke(socket, new Error('no answer')), ANSWER_MS);
        }
        for (const n of await core.news())
            this.took(n);
        clearTimeout(this.wake);
        const at = await core.wakeAt();
        if (at !== null && !this.stopped) {
            this.wake = setTimeout(() => void this.alone(() => this.flush()).catch((e) => this.o.report?.('wake', e)), Math.max(50, Math.min(at - Date.now(), 2 ** 30)));
        }
    }
    took(n) {
        if (n.kind === 'on')
            this.failures = 0;
        if (n.kind === 'refused' && this.socket)
            this.broke(this.socket, new Error('refused'));
        if (n.kind === 'sign')
            void this.ask(n.text, n.at);
        this.tell(n);
    }
    tell(n) {
        for (const l of [...this.listeners]) {
            try {
                l(n);
            }
            catch (e) {
                this.o.report?.('listener', e);
            }
        }
    }
    /** One request at a time, however many times the connection comes and goes while the person decides. */
    async ask(text, at) {
        if (this.signing)
            return;
        this.signing = true;
        try {
            const signature = fromHex(await this.o.sign(text));
            // Wallets write the last byte as 27 or 28, and a few as 0 or 1. The engine takes both.
            await this.alone(async () => { await this.o.core.signed(signature, at); await this.flush(); });
        }
        catch (e) {
            this.o.report?.('signature', e);
            this.tell({ kind: 'declined', why: String(e?.message ?? e) });
        }
        finally {
            this.signing = false;
        }
    }
    call(name, args) {
        if (this.stopped)
            return Promise.reject(new Error('closed'));
        return this.alone(async () => {
            await this.ready;
            const said = await this.o.core.call(name, args);
            await this.flush();
            return said;
        });
    }
    onNote(listener) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    close() {
        this.stopped = true;
        [this.again, this.wake, this.patience].forEach(clearTimeout);
        const s = this.socket;
        this.socket = null;
        if (s) {
            s.onclose = s.onerror = s.onmessage = s.onopen = null;
            try {
                s.close();
            }
            catch { /* it was closed */ }
        }
        this.listeners.clear();
    }
}
/**
 * Resolves when the device is in its account, wherever its engine runs. The person signs once, the first time. Fails if they
 * do not sign, and if the account has ten devices already (WIRE_LIMIT_REACHED).
 */
export async function comeIn(link) {
    let off = () => { };
    const done = new Promise((resolve, reject) => {
        off = link.onNote((n) => {
            if (n.kind === 'in')
                resolve();
            if (n.kind === 'full')
                reject(Object.assign(new Error('WIRE_LIMIT_REACHED'), { devices: n.devices }));
            if (n.kind === 'declined')
                reject(Object.assign(new Error(n.why), { declined: true }));
        });
    });
    done.catch(() => { }); // it can fail before anybody waits for it
    try {
        if ((await link.call('me', {})).in)
            return;
        await link.call('signIn', {});
        await done;
    }
    finally {
        off();
    }
}
