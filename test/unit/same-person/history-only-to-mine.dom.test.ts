// @vitest-environment jsdom
/**
 * 30 December 2026: somebody said «It is not mine» and «Remove it», and the application asked them to send their chats to that same device,
 * at once and again after signing out and in. Here two devices of one account over an invented network: this one with the real sync,
 * service, hook and sheets; the other one says what a device that has no history says.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { encodeRequest, DEVHIST_CAP_PREFIX } from '@/lib/sync/history-relay';
import { SYNC_GROUP_NAME } from '@/lib/sync/xmtpSyncChannel';
import { BETWEEN_MS } from '@/lib/chat/sheet-turn';
import { UNSETTLED_KEY } from '@/lib/same-person/unsettled';

const ME = `0x${'a'.repeat(40)}`, INBOX = '1'.repeat(64), MINE = 'Is this new device yours?', NO = 'It is not mine', SEND = 'Send your chat history to your other device?';
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock('@/lib/same-person/document-check', () => ({ exchangeTicket: async () => null, checkDocument: async () => false }));
vi.mock('@/lib/chat/indexeddb', () => ({ chatDB: { getAll: async () => [{ id: 'e'.repeat(64), conversationId: `dm-0x${'4'.repeat(40)}`, senderAddress: `0x${'a'.repeat(40)}`, senderInboxId: '', content: 'hola', sentAtNs: Date.now() - 60_000, status: 'sent', isMe: true }], earliestNativeAt: async () => 0, saveMessagesIfAbsent: async () => [] } }));

const device = () => { const key = ed25519.utils.randomPrivateKey(); return { key, id: bytesToHex(ed25519.getPublicKey(key)) }; };
let ids: string[], here: ReturnType<typeof device>, sent: string[], client: any, rt: typeof import('@/lib/sync/runtime'), n = 0, close: () => Promise<void>, act: typeof import('react').act;

const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const sheets = () => [...document.body.querySelectorAll('[role="dialog"], [role="alertdialog"]')].map((d) => d.querySelector('h2')!.textContent);
const press = async (name: string) => { const b = [...document.body.querySelectorAll('button')].find((x) => x.textContent === name); if (!b) throw new Error(`no «${name}» in: ${document.body.textContent}`); await act(async () => { b.click(); }); await wait(BETWEEN_MS * 2); };
/** The other device asks for the earlier messages, as it does every ten minutes. */
const asks = async (inst: string) => { n++; rt.handleDeviceSyncMessage({ id: `m${n}`, content: encodeRequest({ rid: n.toString(16).padStart(32, '0'), inst, at: Date.now() }), conversationId: 'own', senderInboxId: INBOX }); await wait(BETWEEN_MS * 2); };
const capsules = () => sent.filter((t) => t.startsWith(DEVHIST_CAP_PREFIX)).length;

/** The page loads: nothing in memory from before, only what is on the disk. */
async function open() {
  vi.resetModules();
  const React = await import('react');
  act = React.act;
  const [{ createRoot }, { useSamePerson }, { SamePersonLayer }, { HistoryRequestSheet }, { SamePersonCard }] = await Promise.all([import('react-dom/client'), import('@/hooks/useSamePerson'), import('@/components/chat/same-person/SamePersonSheets'), import('@/components/link/HistoryRequestSheet'), import('@/components/link/SamePersonCard')]);
  rt = await import('@/lib/sync/runtime');
  const box = document.body.appendChild(document.createElement('div')), root = createRoot(box);
  const Screen = () => React.createElement(React.Fragment, null, React.createElement(HistoryRequestSheet), React.createElement(SamePersonCard, { address: ME }),
    React.createElement(SamePersonLayer, { person: useSamePerson(client, ME, null, (a) => a), nameOf: (a: string) => a, asking: null, onAsked: () => {}, onCompare: () => {}, unlock: async () => {} }));
  await act(async () => { root.render(React.createElement(Screen)); await rt.startDeviceSync(client, ME); });
  await wait(BETWEEN_MS);
  close = async () => { rt.stopDeviceSync(); await act(async () => root.unmount()); box.remove(); await wait(BETWEEN_MS); };
}
/** What signing out leaves on the disk (hooks/useSystemSignOut.ts; test/unit/connect/device-databases.dom.test.ts presses the button). */
const signOut = async () => { await close(); for (const k of Object.keys(localStorage)) if (k !== UNSETTLED_KEY) localStorage.removeItem(k); };
/** This device knows itself and `mine`, and then another one appears in the account. */
async function withNew(...mine: string[]) {
  ids.push(...mine); await open(); await close();
  const { id } = device();
  ids.push(id); await open();
  return id;
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(1_798_600_000_000);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); here = device(); ids = [here.id]; sent = [];
  const own = { id: 'own', name: SYNC_GROUP_NAME, createdAtNs: 1n, members: async () => [{ inboxId: INBOX, installationIds: [...ids] }], send: async (t: string) => { sent.push(t); return `s${sent.length}`; }, sync: async () => {}, messages: async () => [] };
  client = {
    inboxId: INBOX, installationId: here.id,
    signWithInstallationKey: async (t: string) => ed25519.sign(utf8ToBytes(t), here.key),
    verifySignedWithPublicKey: async (t: string, sig: Uint8Array, k: Uint8Array) => ed25519.verify(sig, utf8ToBytes(t), k),
    preferences: { inboxState: async () => ({ installations: ids.map((id) => ({ id, clientTimestampNs: 1n })) }) },
    revokeInstallations: vi.fn(async (gone: Uint8Array[]) => { ids = ids.filter((i) => !gone.some((g) => bytesToHex(g) === i)); }),
    conversations: { sync: async () => {}, syncAll: async () => {}, list: async () => [], listDms: async () => [], listGroups: async () => [own], getDmByInboxId: async () => null },
  };
});
afterEach(async () => { await close(); document.body.innerHTML = ''; vi.useRealTimers(); });
it('without a yes nothing is offered, not even after «Not now»; after the yes, the history is asked about and goes', async () => {
  const id = await withNew();
  await asks(id);
  expect(sheets()).toEqual([MINE]);
  await press('Not now'); await wait(120_000);
  expect(sheets()).toEqual([]);
  const { answerFor } = await import('@/lib/same-person/service');
  await act(async () => { await answerFor(client, ME, id, true); }); await wait(BETWEEN_MS * 2);
  expect([sheets(), capsules()]).toEqual([[SEND], 0]);
  await press('Send'); await wait(5_000);
  expect(capsules()).toBe(1);
});
it('after «Not now» it is still in Linked devices, with the same question; every place says the same number, and this device its own', async () => {
  const id = await withNew(), card = () => document.querySelector('[data-testid="same-person-self"]')!.textContent;
  expect(document.querySelector('[data-testid="same-person-mine"]')!.textContent).toContain(`…${id.slice(-6)}`);
  await press('Not now');
  expect(card()).toContain(`This device · …${here.id.slice(-6)}`);
  expect(card()).toContain(`${MINE}Device …${id.slice(-6)}`);
  await press('Answer now');
  expect(sheets()).toEqual([MINE]);
  await press('Yes, it is mine'); await wait(3_000);
  expect(card()).not.toContain(MINE);
  await asks(id);
  expect(document.querySelector('[data-testid="history-request"]')!.textContent).toContain(`…${id.slice(-6)}`);
});
it('one that was removed gets a no: at once, ten minutes later, and after signing out and in', async () => {
  const id = await withNew();
  await asks(id);
  await press(NO); await press('Remove it');
  expect(ids).toEqual([here.id]);
  const nothing = async () => { await asks(id); await wait(60_000); expect(sheets()).toEqual([]); expect(capsules()).toBe(0); };
  await nothing(); await wait(600_000); await nothing();
  await signOut(); await open(); await nothing();
});
it('one that could not be removed is still not mine after signing out and in: it is asked about again, and is offered nothing', async () => {
  const id = await withNew();
  client.revokeInstallations.mockRejectedValueOnce(new Error('user rejected'));
  await press(NO); await press('Remove it'); await signOut(); await open();
  expect(sheets()).toEqual([NO]);
  await asks(id); await press('Not now'); await wait(60_000);
  expect([sheets(), capsules()]).toEqual([[], 0]);
});
it('one nobody has answered about is asked about again after signing out and in, and does not count as mine', async () => {
  const id = await withNew();
  await press('Not now'); await signOut(); await open();
  expect(sheets()).toEqual([MINE]);
  await asks(id); await press('Not now'); await wait(60_000);
  expect(sheets()).toEqual([]);
});
it('what goes to a device of mine is read by all of them: it waits while another one has no answer', async () => {
  const tablet = device().id, id = await withNew(tablet);
  await press('Not now'); await asks(tablet); await wait(60_000);
  expect(sheets()).toEqual([]);
  const { answerFor } = await import('@/lib/same-person/service');
  await act(async () => { await answerFor(client, ME, id, false); }); await wait(62_000);
  expect(sheets()).toEqual([SEND]);
});
it('a yes said before does not hold for a device that is gone from the account', async () => {
  const tablet = device().id;
  await withNew(tablet); await press('Yes, it is mine');
  const { noteHistoryConsent } = await import('@/lib/sync/history-consent');
  noteHistoryConsent(ME, [tablet], true);
  ids = ids.filter((i) => i !== tablet);
  await asks(tablet); await wait(5_000);
  expect(capsules()).toBe(0);
});
