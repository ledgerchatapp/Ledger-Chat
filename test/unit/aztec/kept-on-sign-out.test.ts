/**
 * Signing out removes what Ledger Chat keeps on this device, except the wallet's record (lib/aztec/wallet/history.ts). Every key that the
 * wallet writes is on one side or the other here, with its reason: a new one fails this test until somebody decides.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWalletRecordKey } from '@/lib/aztec/wallet/history';
import { forgetGiftNotes } from '@/lib/gifts/forget';

/** What a person would lose, or do twice, without it. */
const KEPT: Record<string, string> = {
  'hl_aztec_activity_v1_': 'what the wallet did: most of it cannot be read again from the network',
  'hl_aztec_balance_baseline_v1_': 'what the balance was: how a payment that came while signed out is noticed',
  'hl_aztec_firstseen_v1_': 'when each thing was first seen',
  'hl.payments.paidRequests.': 'which requests were paid: they would be paid twice',
  'hl.payments.noticeOutbox.': 'whom a payment has to be told to',
  'hl.payments.announced.': 'which payments were told already: without it, those that come while signed out are taken for old ones',
  'hl.payments.limits.': 'receive only, and the most for each payment: a device set to receive only must stay so',
  'hl.gifts.outbox': 'a gift that was paid and whose message did not go out',
  'hl.addmoney.deposits.': 'USDC on its way from Ethereum',
  'hl.aztec.feejuice.': 'AZTEC on its way from Ethereum, for this account and for others',
  'hl.aztec.privatefees.': 'the same, in the list of before 30 December 2026',
  'hl.oxide.deposits.': 'DAI on its way from Ethereum',
  'hl.oxide.journal.': 'a payment that was sent and not confirmed: it would be made again with other notes',
  'hl_portal_withdrawals_': 'a withdrawal: its second half cannot be done without what is written here',
  'hl.portal.': 'which receiving addresses were given out, and what was claimed from them',
};
/** What says who the person is or whom they talk to, or can be set again in a moment. */
const REMOVED: Record<string, string> = {
  'hl.passkeys.': 'which passkey opens the wallet: asked again when signing in',
  'hl.payments.senders.': 'who paid this wallet: found again from the chats',
  'hl.aztec_peer.': 'the Aztec addresses of the chat contacts',
  'hl.aztec.node_url': 'a node chosen by hand',
  'hl.wallet.oxide_consent': 'a consent is given again',
  'hl.wallet.hide_amounts': 'a setting of the screen',
  'hl.gifts.opened': 'which gifts were opened with their animation',
  'hl.agreement.accepted.': 'which agreements were seen accepted: read again from the chain',
  'hl_community_treasury_link_v1_': 'an address of a community, written by hand',
  'hl_alpha_banner_dismissed_v1': 'a notice that was closed',
};

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
/** Names of keys, and not of messages, events or locks: those that somewhere in the same file go to or come from a storage. */
const NOT_KEYS = /^(hl\.((addmoney|feejuice|oxide)\.)?$|hl\.(payment|payment_request|address_request|aztec_address|escrow_invite|stream_invite|gift)$|hl[.:-].*:v\d|hl-|hl:)/;

describe('what signing out keeps on this device', () => {
  const found = new Map<string, string>();
  for (const f of ['lib/aztec', 'lib/payments', 'lib/portal', 'lib/gifts', 'components/zk', 'components/gifts'].flatMap(files)) {
    const src = fs.readFileSync(f, 'utf8');
    if (!/Storage|storage|\bstore\b/.test(src)) continue;
    for (const [, key] of src.matchAll(/['"`]((?:hl)[._][A-Za-z0-9._-]*(?::)?)(?=['"`$])/g)) if (!NOT_KEYS.test(key)) found.set(key, f);
  }
  it('every key of the wallet is on one side, and on one side only', () => {
    expect(found.size).toBeGreaterThan(20);
    const on = (side: Record<string, string>, key: string) => Object.keys(side).some((p) => key.toLowerCase().startsWith(p.toLowerCase()));
    expect([...found].filter(([key]) => on(KEPT, key) === on(REMOVED, key)).map(([key, f]) => `${key} (${f})`)).toEqual([]);
    expect([...found].filter(([key]) => isWalletRecordKey(key) !== on(KEPT, key)).map(([key]) => key)).toEqual([]);
  });
  it('the lists hold nothing that is not there any more', () => {
    const src = ['lib/aztec', 'lib/payments', 'lib/portal', 'lib/gifts', 'components/zk', 'components/gifts', 'components/chat'].flatMap(files).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect([...Object.keys(KEPT), ...Object.keys(REMOVED)].filter((k) => !src.includes(k))).toEqual([]);
  });
  it('a gift whose message did not go out stays, without the words written with it', () => {
    const data = new Map([['hl.gifts.outbox', JSON.stringify([{ kind: 'give', gift: '7', note: 'for your birthday' }])]]);
    const at = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    forgetGiftNotes(at);
    expect(JSON.parse(data.get('hl.gifts.outbox')!)).toEqual([{ kind: 'give', gift: '7' }]);
    data.set('hl.gifts.outbox', 'for your birthday'); // it cannot be read, and may hold words
    forgetGiftNotes(at);
    expect(data.size).toBe(0);
    expect(fs.readFileSync('hooks/useSystemSignOut.ts', 'utf8')).toMatch(/forgetGiftNotes\(\);[\s\S]*if \(isWalletRecordKey\(key\)\) return;/);
  });
});
