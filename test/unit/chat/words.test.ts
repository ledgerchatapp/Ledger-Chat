import { describe, expect, it } from 'vitest';
import { canEdit, mayEdit } from '@/lib/chat/message-authority';
import { isWords } from '@/lib/chat/words';
import { isControlContent } from '@/lib/xmtp/message-kind';

const NOW = Date.UTC(2026, 11, 31, 18);

describe('words, and everything else that travels as text', () => {
  it.each([
    'hello', '10 €', '__init__ is a method of Python', '[x] done', '{ "a": 1 }', '```js\nconst a = {"type":"module"}\n```', 'https://ledgerchat.org/g/abc',
    '__REPLY__id__SNIPPET__hi__::and you?', '__THREAD__id__::__REPLY__id__::yes', '__BURN_10__::gone soon', '__URGENT__::call me', '[Forwarded] news',
    'the old Telegram group is inactive', 'what is addedInboxes in XMTP?',
  ])('words: %s', (t) => expect(isWords(t)).toBe(true));

  it.each([
    '', '   ', undefined, null, 7, { type: 'x' },
    '{"type":"hl.payment_request","version":1}', '{"type":"hl.payment"', '{ "v": 1, "type" : "hl.attachment", "key":"k" }', '{"type":"ledger.record","v":2}', '{"type":"hl.of_a_version_to_come"}',
    '__REVOKED__', '__POLL__id__::q', '__CALL_OFFER__:video', '__CALL_HANGUP__', '__SIGNAL_GCALL_V2__', '__AUDIO__x', '__MEDIA__:{}', '__STICKER__x', '__CONTACT__::ana', '__MEETING__::{}', '__ZK_INVOICE__:{}',
    '__HLSYNC1__{}', '__HL_HIST_CAP__::{}', '__EDIT__id__::x', '[GIF]https://x', '[LOCATION]1,2', '[LIVELOCATION]1,2', '[ATTACHMENT:x]', '[PREMIUM:x]',
    '__REPLY__id__::{"type":"hl.payment_request"}', '__URGENT__::__POLL__id__::q', '[Forwarded] {"type":"hl.attachment"}', '__REPLY__id__::', 'group is inactive',
  ])('not words: %j', (t) => expect(isWords(t)).toBe(false));

  it('an edit goes from words to words, and the menu offers it only there', () => {
    const m = (content: unknown) => ({ senderInboxId: 'ben', sentAtNs: NOW - 1000, content });
    const card = '{"type":"hl.payment_request","version":1}';
    expect(mayEdit(m('hello'), 'ben', NOW, 'hello, Ana')).toBe(true);
    expect(mayEdit(m(card), 'ben', NOW, card)).toBe(false);
    expect(mayEdit(m(card), 'ben', NOW, 'words')).toBe(false);
    expect(mayEdit(m('hello'), 'ben', NOW, card)).toBe(false);
    expect(mayEdit(m('hello'), 'ben', NOW, '  ')).toBe(false);
    expect(mayEdit(m(undefined), 'ben', NOW, 'x')).toBe(false);
    const now = { senderInboxId: 'ben', sentAtNs: Date.now() - 1000 };
    expect([canEdit({ ...now, content: 'hello' }), canEdit({ ...now, content: card }), canEdit({ ...now, content: '__POLL__id__::q' }), canEdit(undefined)]).toEqual([true, false, false, false]);
  });

  it('what the network says of itself is hidden whole, and never for a few words in the middle of a sentence', () => {
    for (const noise of [
      'group is inactive', 'GroupError: Group is inactive', 'GroupInactive',
      'synced 1 messages, 0 failed 1 succeeded from cursor Some(Cursor { sequence_id: 173542333, originator_id: 0 })',
      'SyncFailedToWait(synced 0 messages, 0 failed 0 succeeded from cursor None)',
    ]) expect(isControlContent(noise), noise).toBe(true);
    for (const said of ['the old Telegram group is inactive', 'group is inactive since May', 'I moved from Cursor', 'sequence_id and originator_id are columns', 'we synced 3 messages'])
      expect(isControlContent(said), said).toBe(false);
  });

  it('the size of a message does not hold the page', () => {
    const at = performance.now();
    for (const t of ['__REPLY__x__::'.repeat(20_000), '{"type":"'.repeat(30_000), 'synced 1 messages, '.repeat(15_000), '[Forwarded] '.repeat(20_000)]) { isWords(t); isControlContent(t); }
    expect(performance.now() - at).toBeLessThan(500);
  });
});
