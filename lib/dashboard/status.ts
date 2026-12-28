/**
 * lib/dashboard/status.ts — the live status board at the top of the dashboard (fifth version,
 * 28 Dec 2026): one tile per thing that can be up or down for this account right now, each with a
 * word for its state, a sign drawn by CSS (never colour alone), one line of detail and the age of
 * what it shows. Pure: the page hands it what it read; tested in test/unit/dashboard/status.test.ts.
 */
import { ageText, type LiveState } from './live';
import type { IdentityFacts, ServiceFacts } from './account';

/** ok: working. wait: in progress or needs a step. bad: down or failed. off: not running here. id: verified identity (gold). */
export type Tone = 'ok' | 'wait' | 'bad' | 'off' | 'id';

export interface Phrase {
  key: string;
  vars?: Record<string, string | number>;
}

export interface Tile {
  id: 'service' | 'account' | 'wallet' | 'node' | 'notes' | 'fee' | 'device';
  label: string;
  state: Phrase;
  tone: Tone;
  detail?: Phrase[];
}

export interface NodeRead {
  blockNumber?: number;
  provenBlockNumber?: number;
}

export interface BoardInput {
  now: number;
  online: boolean;
  service: LiveState<ServiceFacts>;
  identity: LiveState<IdentityFacts>;
  /** WalletSnapshot.phase, and whether it is open for this account in this tab. */
  phase: string;
  walletOpen: boolean;
  busy: boolean;
  step?: string;
  node: LiveState<NodeRead>;
  notes: LiveState<number>;
  fee: LiveState<unknown>;
  mainnet: boolean;
  /** Fee Juice balance against what one transaction needs; undefined when not known. */
  feeEnough?: boolean;
}

const age = (okAt: number | undefined, now: number): Phrase => {
  const a = ageText(okAt, now);
  return { key: a.key, vars: a.vars };
};

/** "read 12 s ago" as one phrase with the age inside it. */
function readAge(okAt: number | undefined, now: number, key = 'read {age}'): Phrase {
  const a = age(okAt, now);
  return { key, vars: { age: `@@${a.key}`, ...(a.vars ?? {}) } };
}

/** The state of a read that is not answering, with when it last did. */
function failing(st: LiveState<unknown>, word: string, now: number): { state: Phrase; tone: Tone; detail: Phrase[] } {
  const detail: Phrase[] = [];
  if (st.nextAt) detail.push({ key: 'next try in {n} s', vars: { n: Math.max(0, Math.ceil((st.nextAt - now) / 1000)) } });
  if (st.okAt) detail.push(readAge(st.okAt, now, 'last read {age}'));
  return { state: { key: word }, tone: 'bad', detail };
}

const SERVICE: Record<ServiceFacts['overall'], { key: string; tone: Tone }> = {
  operational: { key: 'Working normally', tone: 'ok' },
  limited: { key: 'Limited', tone: 'wait' },
  degraded: { key: 'Degraded', tone: 'bad' },
  outage: { key: 'Not working', tone: 'bad' },
};

export function statusTiles(i: BoardInput): Tile[] {
  const { now } = i;
  const tiles: Tile[] = [];
  const offline = !i.online;

  // Ledger Chat itself, as /status sees it.
  {
    const st = i.service;
    const v = st.value;
    let t: Omit<Tile, 'id' | 'label'>;
    if (st.status === 'retrying') t = failing(st, 'Not answering', now);
    else if (!v) t = { state: { key: offline ? 'offline' : 'reading' }, tone: offline ? 'off' : 'wait' };
    else if (v.maintenance) t = { state: { key: 'In maintenance' }, tone: 'bad', detail: [readAge(st.okAt, now)] };
    else t = { state: { key: SERVICE[v.overall].key }, tone: SERVICE[v.overall].tone, detail: [readAge(st.okAt, now)] };
    tiles.push({ id: 'service', label: 'Ledger Chat', ...t });
  }

  // The account: signed in, and verified or not.
  {
    const st = i.identity;
    const v = st.value;
    let t: Omit<Tile, 'id' | 'label'>;
    if (!v) t = st.status === 'retrying' ? failing(st, 'Not answering', now) : { state: { key: 'Signed in' }, tone: 'ok', detail: [{ key: offline ? 'offline' : 'reading' }] };
    else if (v.verified && v.method === 'zkpassport') t = { state: { key: 'Verified' }, tone: 'id', detail: [{ key: 'Signed in, ZKPassport' }] };
    else if (v.verified) t = { state: { key: 'Document checked' }, tone: 'wait', detail: [{ key: 'Signed in, no gold tick' }] };
    else t = { state: { key: 'Not verified' }, tone: v.required ? 'wait' : 'ok', detail: [{ key: 'Signed in' }] };
    tiles.push({ id: 'account', label: 'Your account', ...t });
  }

  // The private wallet in this tab.
  {
    let t: Omit<Tile, 'id' | 'label'>;
    if (i.phase === 'error') t = { state: { key: 'Did not open' }, tone: 'bad' };
    else if (i.phase === 'signing' || i.phase === 'starting' || i.phase === 'deploying') t = { state: { key: 'Opening' }, tone: 'wait', detail: i.step ? [{ key: i.step }] : undefined };
    else if (!i.walletOpen) t = { state: { key: 'Closed' }, tone: 'off', detail: [{ key: 'Open it to read balances and payments' }] };
    else if (i.busy) t = { state: { key: 'Working' }, tone: 'wait', detail: [{ key: i.step || 'A transaction is being proven or sent' }] };
    else if (i.phase === 'needs-fee-juice') t = { state: { key: 'Wallet open' }, tone: 'wait', detail: [{ key: 'Needs Fee Juice to send' }] };
    else t = { state: { key: 'Wallet open' }, tone: 'ok', detail: [{ key: 'In this tab' }] };
    tiles.push({ id: 'wallet', label: 'Private wallet', ...t });
  }

  // What only the open wallet can read.
  const closed = (id: Tile['id'], label: string): Tile => ({ id, label, state: { key: 'Paused' }, tone: 'off', detail: [{ key: 'until the private wallet opens' }] });
  if (!i.walletOpen) {
    tiles.push(closed('node', 'Aztec node'), closed('notes', 'Private notes'));
    if (i.mainnet) tiles.push(closed('fee', 'Fee Juice'));
  } else {
    {
      const st = i.node;
      const v = st.value;
      let t: Omit<Tile, 'id' | 'label'>;
      if (st.status === 'retrying') t = failing(st, 'Not answering', now);
      else if (st.status === 'offline') t = { state: { key: 'offline' }, tone: 'off' };
      else if (v?.blockNumber === undefined) t = { state: { key: 'reading' }, tone: 'wait' };
      else {
        const detail: Phrase[] = [];
        if (v.provenBlockNumber !== undefined) detail.push({ key: 'proven {n}', vars: { n: v.provenBlockNumber.toLocaleString() } });
        detail.push(readAge(st.okAt, now));
        t = { state: { key: 'Block {n}', vars: { n: v.blockNumber.toLocaleString() } }, tone: 'ok', detail };
      }
      tiles.push({ id: 'node', label: 'Aztec node', ...t });
    }
    {
      const st = i.notes;
      let t: Omit<Tile, 'id' | 'label'>;
      if (i.busy) t = { state: { key: 'Waiting' }, tone: 'wait', detail: [{ key: 'waiting for the transaction to finish' }] };
      else if (st.status === 'retrying') t = failing(st, 'Sync failed', now);
      else if (st.status === 'offline') t = { state: { key: 'offline' }, tone: 'off' };
      else if (st.okAt === undefined) t = { state: { key: 'Syncing' }, tone: 'wait' };
      else {
        const a = age(st.okAt, now);
        t = { state: { key: 'Synced' }, tone: 'ok', detail: [{ key: a.key, vars: a.vars }] };
      }
      tiles.push({ id: 'notes', label: 'Private notes', ...t });
    }
    if (i.mainnet) {
      const st = i.fee;
      let t: Omit<Tile, 'id' | 'label'>;
      if (st.status === 'retrying') t = failing(st, 'Not answering', now);
      else if (i.feeEnough === true) t = { state: { key: 'Enough' }, tone: 'ok', detail: [{ key: 'for the next transaction' }] };
      else if (i.feeEnough === false) t = { state: { key: 'Not enough' }, tone: 'bad', detail: [{ key: 'for the next transaction' }] };
      else t = st.okAt === undefined ? { state: { key: 'reading' }, tone: 'wait' } : { state: { key: 'Not known' }, tone: 'wait', detail: [{ key: 'What one transaction needs is not known yet.' }] };
      tiles.push({ id: 'fee', label: 'Fee Juice', ...t });
    }
  }

  tiles.push(
    offline
      ? { id: 'device', label: 'This device', state: { key: 'Offline' }, tone: 'bad', detail: [{ key: 'Reading starts again when it reconnects' }] }
      : { id: 'device', label: 'This device', state: { key: 'Online' }, tone: 'ok', detail: [{ key: 'Reads only while this tab is visible' }] },
  );
  return tiles;
}

/** Ages are phrases inside phrases: "@@key" in a var means "translate this key with the same vars". */
export function phraseText(t: (k: string, v?: Record<string, string | number>) => string, p: Phrase): string {
  if (!p.vars) return t(p.key);
  const vars: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(p.vars)) vars[k] = typeof v === 'string' && v.startsWith('@@') ? t(v.slice(2), p.vars) : v;
  return t(p.key, vars);
}

/** One sentence for screen readers and the page title: how many things are not working. */
export function boardSummary(tiles: Tile[]): { key: string; vars?: Record<string, number> } {
  const bad = tiles.filter((x) => x.tone === 'bad').length;
  if (bad) return { key: '{n} not working', vars: { n: bad } };
  if (tiles.some((x) => x.tone === 'wait')) return { key: 'Working, with steps pending' };
  return { key: 'All working' };
}
