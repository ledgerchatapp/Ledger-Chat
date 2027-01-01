/** Reading an email (lib/support/inbound.ts) and the letters of support (lib/support/letters.ts). */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addressOf, langOf, newWords, readEmail, refIn, robot, wordsOf, type ReceivedEmail } from '@/lib/support/inbound';
import { LETTER_LANGS, answerLetter, letterSubject, receivedLetter } from '@/lib/support/letters';
import { letterHtml, letterText } from '@/lib/email-letter';
import { alertText } from '@/lib/support/alert';
import { plain } from '@/lib/ops/sms';

describe('what an email says', () => {
  it('one address, or none', () => {
    expect(addressOf('"Ruiz, Ana" <Ana+help@Mail.Example.org>')).toBe('ana+help@mail.example.org'); expect(addressOf('ana@example.org')).toBe('ana@example.org');
    for (const bad of ['', 'ana', 'a@b', 'a@example.org, b@example.org', 'x <a@example.org>\r\nBcc: b@example.org', '<a b@example.org>', null, {}]) expect(addressOf(bad)).toBeNull();
  });
  it('the new words, without the mail they answer', () => {
    for (const cut of ['On Fri, 1 Jan 2027 at 10:04, Ledger Chat <help@ledgerchat.org> wrote:', 'On Fri, 1 Jan 2027 at 10:04, Ledger Chat\n<help@ledgerchat.org> wrote:', 'El vie, 1 ene 2027 a las 10:04, Ledger Chat (<help@ledgerchat.org>) escribió:', 'Am Fr., 1. Jan. 2027 um 10:04 Uhr schrieb Ledger Chat <help@ledgerchat.org>:', 'пт, 1 янв. 2027 г. в 10:04, Ledger Chat <help@ledgerchat.org> пишет:', '-----Original Message-----'])
      expect(newWords(`Gracias.\nYa va.\n\n${cut}\n> antes\n> más`)).toBe('Gracias.\nYa va.');
    expect(newWords('> only quoted')).toBe('> only quoted'); expect(newWords('On my phone it fails: why?\nThanks')).toBe('On my phone it fails: why?\nThanks');
  });
  it('the words of an HTML one, and never its tags', () => {
    expect(wordsOf('<style>p{}</style><p>Hola&nbsp;&amp; gracias</p><script>alert(1)</script><div>1 &lt; 2<br>fin &#x1F44B;</div>')).toBe('Hola & gracias\n1 < 2\nfin 👋');
  });
  it('an email made to be slow is read at once', () => { const t = Date.now(); wordsOf('<style>'.repeat(50_000)); wordsOf('<'.repeat(400_000)); newWords(`On ${'x '.repeat(90_000)}`); newWords('On a\n'.repeat(40_000)); newWords(`${'> a\n'.repeat(50_000)}b`); expect(Date.now() - t).toBeLessThan(1_000); });
  it('its reference and its language', () => {
    expect(refIn('Re: Re: x [lc-7kq2md]')).toBe('LC-7KQ2MD'); expect(refIn('LC-000000')).toBeNull(); expect(refIn(null)).toBeNull();
    expect(['No puedo entrar en mi cuenta', 'I can not sign in with my account', 'Ich kann mich nicht anmelden', 'Не могу войти', '我无法登录我的账户', '???'].map(langOf)).toEqual(['es', 'en', 'de', 'ru', 'zh', 'en']);
  });
});

describe('the letters', () => {
  const t = { ref: 'LC-7KQ2MD', subject: '<img src=x onerror=1>', at: new Date('2027-01-01T08:04:00Z') };
  it.each(LETTER_LANGS)('%s: the reference, the warning about secrets, and what a person typed only as text', (lang) => {
    const l = receivedLetter({ ...t, lang }, true), html = letterHtml(l);
    expect(html).toContain(`<html lang="${lang}">`); expect(html).toContain(t.ref); expect(letterText(l)).toContain(t.ref); expect(html).not.toContain('<img src=x'); expect(l.notes).toHaveLength(2); expect(l.body).toHaveLength(2);
    expect(html.length).toBeLessThan(20_000); // Gmail cuts a letter at 102 KB.
    expect(letterHtml(answerLetter({ ...t, lang }, 'a\n<b>'))).toContain('a<br>&lt;b&gt;');
  });
  it('it promises no time', () => { for (const lang of LETTER_LANGS) expect(letterText({ ...receivedLetter({ ...t, lang }), rows: [] })).not.toMatch(/\d+\s*(h\b|hour|hora|stund|час|小时|day|día|tag|дн|天)/i); });
  it('the subject does not grow with each answer', () => {
    expect(letterSubject('LC-7KQ2MD', 'Re: RE: Aw: Mi móvil [LC-7KQ2MD]')).toBe('Re: Mi móvil [LC-7KQ2MD]'); expect(letterSubject('LC-7KQ2MD', '')).toBe('Re: [LC-7KQ2MD]');
  });
});

it('an SMS is one SMS: no accents, no link', () => {
  for (const category of ['abuse', 'child_safety', 'account', 'payments', 'bug', 'appeal', 'other']) for (const priority of ['normal', 'high', 'urgent']) {
    const m = alertText('SUPPORT_REPLY', { ref: 'LC-7KQ2MD', category, priority, byEmail: true }); const s = plain(`Ledger Chat. ${m.title} (${m.body}). Abre el panel del operador.`);
    expect(s).toMatch(/^[\x20-\x7e]{20,159}$/); expect(s).not.toMatch(/https?:|\.org/);
  }
  expect(alertText('CHILD_SAFETY_TICKET', { ref: 'LC-7KQ2MD', category: 'child_safety', priority: 'urgent' }).title).toBe('URGENTE: Nuevo ticket LC-7KQ2MD');
});

describe('the headers as Resend gives them (seen in our own inbox on 1 Jan 2027)', () => {
  const twice = (a: string) => [{ value: [{ address: a, name: '' }], html: `<span>${a}</span>`, text: a }, { value: [{ address: a, name: '' }], html: `<span>${a}</span>`, text: a }];
  const from = (address: string, headers: Record<string, unknown>) => robot({ id: 'x', from: address, to: [], subject: 's', text: 't', html: null, message_id: null, headers } as ReceivedEmail, address);
  it('a person: one return-path as text, or two as a list', () => {
    expect(from('ana@example.org', { 'return-path': 'ana@example.org', 'content-type': 'multipart/alternative' })).toBeNull();
    expect(from('ana@example.org', { 'return-path': twice('ana@example.org') })).toBeNull(); expect(from('ana@example.org', {})).toBeNull();
    expect(from('ana@example.org', { 'return-path': 'ana@example.org', 'auto-submitted': 'no' })).toBeNull();
  });
  it('a campaign, a service, and a bounce in each shape', () => {
    expect(from('market@example.cn', { 'return-path': twice('market@example.cn'), 'feedback-id': 'default:market:batch:1' })).toBe('feedback-id'); expect(from('noreply@example.com', { 'return-path': twice('noreply@example.com') })).toBe('address');
    for (const empty of ['', '<>', ' < > ', null, [], [{ value: [{ address: '', name: '' }], html: '', text: '' }]]) expect(from('ana@example.org', { 'return-path': empty })).toBe('bounce');
    expect(from('ana@example.org', { 'return-path': 'ana@example.org', 'content-type': 'multipart/report; report-type=delivery-status' })).toBe('report'); expect(from('ana@example.org', { 'auto-submitted': ['auto-replied', 'auto-replied'] })).toBe('auto-submitted');
  });
});

describe('whatever arrives', () => {
  const any = fc.record({
    id: fc.constant('x'), from: fc.oneof(fc.string(), fc.emailAddress(), fc.emailAddress().map((a) => `"A, B" <${a}>`)), to: fc.constant([]), subject: fc.option(fc.string({ unit: 'binary' })), text: fc.option(fc.string({ unit: 'binary', maxLength: 6_000 })), html: fc.option(fc.string({ maxLength: 500 }).map((x) => `<p>${x}<style>${x}</p>`)),
    message_id: fc.option(fc.string()), headers: fc.option(fc.dictionary(fc.constantFrom('precedence', 'Auto-Submitted', 'list-id', 'return-path', '__proto__', 'x'), fc.oneof(fc.string(), fc.constant(null), fc.array(fc.dictionary(fc.string(), fc.string()))))), attachments: fc.option(fc.array(fc.constant({}))), authentication: fc.option(fc.record({ spf: fc.string(), dkim: fc.string(), dmarc: fc.constantFrom('pass', 'fail', 'gray') })),
  });
  it('it never throws, and what goes into the ticket fits and can be stored', () => {
    fc.assert(fc.property(any, (e) => {
      const r = readEmail(e as never); if (!r.ok) return; const { mail } = r;
      expect(mail.subject.length).toBeLessThanOrEqual(120); expect(mail.body.length).toBeLessThanOrEqual(4000); expect(`${mail.subject}${mail.body}`).not.toContain('\u0000');
      expect(mail.address).toMatch(/^[^\s<>,;"]+@[^\s<>,;"]+$/); expect(mail.messageId ?? '<a>').toMatch(/^<[^<>\s]+>$/); expect(LETTER_LANGS).toContain(mail.lang);
      if (e.authentication?.dmarc === 'fail' || !e.authentication) expect(mail.proved).toBe(false);
      const s = letterSubject('LC-7KQ2MD', mail.subject); expect(s).toMatch(/^Re: .*\[LC-7KQ2MD\]$/); expect(s).not.toMatch(/[\r\n]/); expect(refIn(s)).not.toBeNull();
    }), { numRuns: 3_000 });
  });
});
