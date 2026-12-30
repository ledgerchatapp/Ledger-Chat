/**
 * The last step, from Aztec to the private balance, with one or two of its questions failing (docs/plan/PROMPT_ANADIR_DINERO.md,
 * Part 2). The money has left Ethereum and waits on Aztec: nothing that is said may put it back in the Ethereum wallet, nothing says
 * that it is in the balance when it is not, trying again ends it, and its fee is paid once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async () => {}), claimOutcome: vi.fn((h: any) => h.node.outcome()), messageArrived: vi.fn((node: any) => node.arrived()), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { ADD_MONEY_MESSAGES, type AddMoneyReason } from '@/lib/aztec/add-money/errors';
import { CLAIM_AGAIN_MS } from '@/lib/aztec/add-money/wallet';
import { openStage, quickMinutes, type Fault } from './stage';
import { memory } from './world';

beforeEach(quickMinutes);
afterEach(() => { vi.restoreAllMocks(); });
const FAULTS: Fault[] = ['fails', 'lost', 'never', 'garbage'];
/** Making the proof takes minutes and has no limit of time; and it is our own code, so it never answers with nothing. */
const possible = (name: string | undefined, f: Fault): Fault => (name === 'claim' && (f === 'never' || f === 'garbage') ? 'lost' : name === 'disk' ? 'fails' : f);

async function last(faults: Array<[number, Fault]>) {
  const s = await openStage();
  const wallet = s.open();
  expect(await s.deposit(wallet)).toBeNull();
  const id = JSON.parse(s.storage.getItem(`hl.addmoney.deposits.${wallet.account.toLowerCase()}`)!)[0].id;
  const from = s.count();
  s.fail((n) => { const f = faults.find(([at]) => n === from + at)?.[1]; return f ? possible(s.names[n - 1], f) : null; });
  const error: any = await wallet.finish(id).then(() => null, (e) => e);
  const where = `${faults.map(([at, f]) => `${at} ${f} (${s.names[from + at - 1]})`).join(', ')} -> ${error?.reason ?? error}`;
  const asked = s.count() - from;
  if (error) {
    expect(error.name, where).toBe('AddMoneyError');
    expect(ADD_MONEY_MESSAGES[error.reason as AddMoneyReason], where).not.toMatch(/still in your Ethereum|still there|Nothing was moved|was not made/);
  } else expect(s.aztec.claimed, where).toBe(true);
  // It was done, and only its answer got lost: Aztec is asked, and says so.
  if (s.aztec.claimed && faults.length === 1) expect(error, where).toBeNull();
  s.fail(() => null);
  const phases = async (w = wallet) => (await w.deposits()).map((d) => d.phase);
  if (!s.aztec.claimed) {
    expect(['ready', 'sending'], where).toContain((await phases())[0]);
    s.later(CLAIM_AGAIN_MS + 1);
    expect((await wallet.finish(id)).state, where).toBe('claimed');
  }
  s.later(31_000);
  for (const w of [wallet, s.open(), s.open(memory())]) expect(await phases(w), where).toEqual(['done']);
  expect(s.aztec.paid, where).toBe(1);
  return asked;
}

describe('the last step', () => {
  it('each of its questions fails, in every way', async () => {
    const count = await last([]);
    expect(count).toBeGreaterThan(4);
    for (let at = 1; at <= count + 1; at++) for (const f of FAULTS) await last([[at, f]]);
  }, 600_000);

  it('another device did it a moment ago, and this one still offers it: it is done, and not paid again', async () => {
    const s = await openStage();
    const [here, there] = [s.open(), s.open(memory())];
    expect(await s.deposit(here)).toBeNull();
    const [d] = await there.deposits();
    expect(d.phase).toBe('ready');
    await here.finish((await here.deposits())[0].id);
    expect((await there.finish(d.id)).state).toBe('claimed');
    expect(s.aztec.paid).toBe(1);
  });

  it('two of them fail', async () => {
    const all: Array<[number, Fault][]> = [];
    for (let a = 1; a <= 7; a++) for (let b = a + 1; b <= 8; b++) for (const x of FAULTS) for (const y of FAULTS) all.push([[a, x], [b, y]]);
    // One of every few here, all of them with PAIRS=1000.
    const step = Math.max(1, Math.floor(all.length / Number(process.env.PAIRS ?? 20)));
    for (let i = 0; i < all.length; i += step) await last(all[i]);
    expect(all.length).toBe(448);
  }, 3_000_000);
});
