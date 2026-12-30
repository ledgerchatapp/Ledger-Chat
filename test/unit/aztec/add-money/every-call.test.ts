/**
 * A deposit is some dozens of questions to Ethereum, Shield, Aztec, the wallet and this device. Here every one of them fails, one
 * by one: once, from there on, with its answer lost, and with the page closed at that very moment. Whatever the moment, the laws
 * of the money hold (docs/plan/PROMPT_ANADIR_DINERO.md, Part 2; stage.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/aztec/add-money/claim', async (real) => ({ ...(await real<typeof import('@/lib/aztec/add-money/claim')>()), checkBridge: vi.fn(async (h: any) => { await h.node.ask(); }), claimOutcome: vi.fn(async () => 'claimable'), messageArrived: vi.fn(async () => true), claimInteraction: vi.fn(async (_w, _p, c) => ({ claim: c })) }));
import { found, onceOnly, openStage, quickMinutes, truthful, type Plan } from './stage';

beforeEach(quickMinutes);
afterEach(() => { vi.restoreAllMocks(); });

const MODES: Array<[string, (at: number) => Plan]> = [
  ['once', (at) => (n) => (n === at ? 'fails' : null)],
  ['from there on', (at) => (n) => (n >= at ? 'fails' : null)],
  ['done, and the answer is lost', (at) => (n) => (n === at ? 'lost' : null)],
  ['answered with nothing at all', (at) => (n) => (n === at ? 'garbage' : null)],
];
const questions = async (o = {}) => {
  const s = await openStage(o);
  expect(await s.deposit(s.open())).toBeNull();
  expect(s.count()).toBeGreaterThan(25);
  return s.count();
};

const SERVERS = [['', {}], [', and the server of the app refuses every search', { refused: true }]] as const;
describe('every question of a deposit fails, by turns', () => {
  it.each(SERVERS.flatMap(([also, o]) => MODES.map(([mode, plan]) => [mode + also, plan, o] as const)))('%s', async (mode, plan, o) => {
    const count = await questions(o);
    for (let at = 1; at <= count; at++) {
      const s = await openStage(o);
      const wallet = s.open();
      s.fail(plan(at));
      const error = await s.deposit(wallet);
      const where = `${mode}, question ${at} (${s.names[at - 1]})`;
      truthful(error, await s.left(), where);
      await found(s, [wallet], where);
      await onceOnly(s, where);
    }
  }, 600_000);

  it('the page is closed at that moment, and opened again', async () => {
    /** What a page has in memory begins again with each one. */
    const load = async () => {
      vi.resetModules();
      return { AddMoneyWallet: (await import('@/lib/aztec/add-money/wallet')).AddMoneyWallet as any, ShieldApi: (await import('@/lib/aztec/add-money/shield-api')).ShieldApi as any };
    };
    const count = await questions();
    for (let at = 1; at <= count; at++) {
      const s = await openStage();
      await s.newPage(load);
      s.fail((n) => (n >= at ? 'never' : null));
      void s.deposit(s.open());
      await vi.waitFor(() => expect(s.count()).toBeGreaterThanOrEqual(at), { timeout: 10_000, interval: 2 });
      const where = `closed at question ${at} (${s.names[at - 1]})`;
      s.fail(() => null);
      await s.newPage(load);
      await found(s, [], where);
      await onceOnly(s, where);
    }
  }, 600_000);
});
