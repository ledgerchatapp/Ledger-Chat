/**
 * lib/support/letters.ts: what Ledger Chat answers to an email sent to help@ledgerchat.org, in the language it was written
 * in (1 Jan 2027). No I/O. Written on the letter of every email (lib/email-letter.ts, docs/design/BRAND.md).
 *
 * It promises what happens and nothing else: a person reads it and answers. It gives no time, because nobody keeps one.
 */
import type { Letter } from '@/lib/email-letter';

export const LETTER_LANGS = ['en', 'es', 'de', 'ru', 'zh'] as const;
export type LetterLang = (typeof LETTER_LANGS)[number];
export const isLetterLang = (v: unknown): v is LetterLang => (LETTER_LANGS as readonly unknown[]).includes(v);

interface Words {
  help: string; got: string; person: string; ticket: string; subject: string; received: string; none: string; add: string; never: string; secret: string;
  answer: string; about: string; again: string; legal: string;
}
const WORDS: Record<LetterLang, Words> = {
  en: {
    help: 'Help', got: 'We have your message', person: 'This note is automatic. The answer is not: a person reads what you wrote and replies from this same address.',
    ticket: 'Your ticket', subject: 'Subject', received: 'Received', none: 'No subject', add: 'Something to add? Reply to this email and it joins the same ticket.',
    never: 'We will never ask for your recovery phrase, a private key, your PIN or a pairing code. If somebody does in our name, do not answer, and tell us.',
    secret: 'Your message looked like it had a recovery phrase or a private key in it. We left it out of the ticket. Treat it as no longer secret: move what it protects to a new wallet, and delete the email you sent.',
    answer: 'Our answer', about: 'About', again: 'Is it not solved? Reply to this email and we go on from here.', legal: 'Legal notice',
  },
  es: {
    help: 'Ayuda', got: 'Ya tenemos tu mensaje', person: 'Este aviso es automático. La respuesta no: una persona lee lo que escribiste y te contesta desde esta misma dirección.',
    ticket: 'Tu ticket', subject: 'Asunto', received: 'Recibido', none: 'Sin asunto', add: '¿Quieres añadir algo? Responde a este correo y se une al mismo ticket.',
    never: 'Nunca te pediremos tu frase de recuperación, una clave privada, tu PIN ni un código de vinculación. Si alguien lo hace en nuestro nombre, no contestes y avísanos.',
    secret: 'Tu mensaje parecía llevar una frase de recuperación o una clave privada. No la hemos guardado en el ticket. Dala por descubierta: mueve lo que protege a una wallet nueva y borra el correo que enviaste.',
    answer: 'Nuestra respuesta', about: 'Sobre', again: '¿No está resuelto? Responde a este correo y seguimos desde aquí.', legal: 'Aviso legal',
  },
  de: {
    help: 'Hilfe', got: 'Deine Nachricht ist da', person: 'Diese Bestätigung kommt automatisch. Die Antwort nicht: Ein Mensch liest, was du geschrieben hast, und antwortet von dieser Adresse.',
    ticket: 'Dein Ticket', subject: 'Betreff', received: 'Eingegangen', none: 'Kein Betreff', add: 'Möchtest du etwas ergänzen? Antworte auf diese E-Mail, dann kommt es in dasselbe Ticket.',
    never: 'Wir fragen dich nie nach deiner Wiederherstellungsphrase, einem privaten Schlüssel, deiner PIN oder einem Kopplungscode. Wenn es jemand in unserem Namen tut, antworte nicht und sag uns Bescheid.',
    secret: 'Deine Nachricht schien eine Wiederherstellungsphrase oder einen privaten Schlüssel zu enthalten. Wir haben sie nicht im Ticket gespeichert. Betrachte sie als nicht mehr geheim: Verschiebe, was sie schützt, in eine neue Wallet und lösche die gesendete E-Mail.',
    answer: 'Unsere Antwort', about: 'Zu', again: 'Noch nicht gelöst? Antworte auf diese E-Mail, dann machen wir hier weiter.', legal: 'Impressum',
  },
  ru: {
    help: 'Помощь', got: 'Мы получили ваше сообщение', person: 'Это письмо отправлено автоматически. Ответ напишет человек: он прочитает ваше сообщение и ответит с этого же адреса.',
    ticket: 'Ваше обращение', subject: 'Тема', received: 'Получено', none: 'Без темы', add: 'Хотите что-то добавить? Ответьте на это письмо, и оно добавится к тому же обращению.',
    never: 'Мы никогда не просим фразу восстановления, приватный ключ, PIN или код сопряжения. Если кто-то просит их от нашего имени, не отвечайте и сообщите нам.',
    secret: 'Похоже, в вашем сообщении была фраза восстановления или приватный ключ. Мы не сохранили их в обращении. Считайте их раскрытыми: переведите средства на новый кошелёк и удалите отправленное письмо.',
    answer: 'Наш ответ', about: 'Тема', again: 'Вопрос не решён? Ответьте на это письмо, и мы продолжим.', legal: 'Правовая информация',
  },
  zh: {
    help: '帮助', got: '我们已收到你的消息', person: '这封邮件是自动发送的，但回复不是：会有人阅读你写的内容，并用这个地址回复你。',
    ticket: '你的工单', subject: '主题', received: '收到时间', none: '无主题', add: '想补充内容？直接回复这封邮件，就会加入同一个工单。',
    never: '我们绝不会索要你的助记词、私钥、PIN 或配对码。如果有人以我们的名义索要，请不要回复，并告诉我们。',
    secret: '你的消息里似乎有助记词或私钥。我们没有把它存入工单。请视其为已经泄露：把它保护的资产转到新的钱包，并删除你发出的邮件。',
    answer: '我们的回复', about: '关于', again: '问题还没解决？直接回复这封邮件，我们继续处理。', legal: '法律声明',
  },
};
const DATES: Record<LetterLang, string> = { en: 'en-GB', es: 'es-ES', de: 'de-DE', ru: 'ru-RU', zh: 'zh-CN' };

/** The day and the hour in UTC, said so: we do not know where the person is. */
export const saidWhen = (at: Date, lang: LetterLang): string =>
  `${new Intl.DateTimeFormat(DATES[lang], { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(at)} UTC`;

/** What the panel shows when an email came without a subject. In a letter it is said in the language of the person. */
export const NO_SUBJECT = '(no subject)';

export interface AboutTicket { ref: string; subject: string; at: Date; lang: LetterLang }

/** Sent at once: we have it, this is its number. `secret`: what they wrote had a phrase or a key, and it was not kept. */
export function receivedLetter(t: AboutTicket, secret = false): Letter {
  const w = WORDS[t.lang];
  return {
    lang: t.lang, logo: true, label: w.help, title: w.got, preview: `${w.ticket}: ${t.ref}`,
    body: [...(secret ? [w.secret] : []), w.person],
    ticket: { label: w.ticket, ref: t.ref },
    rows: [[w.subject, t.subject || w.none], [w.received, saidWhen(t.at, t.lang)]],
    notes: [w.add, w.never], legal: w.legal,
  };
}

/** What the operator wrote, sent to the person's email. */
export function answerLetter(t: Omit<AboutTicket, 'at'>, text: string): Letter {
  const w = WORDS[t.lang];
  return {
    lang: t.lang, logo: true, label: t.ref, title: w.answer, preview: text.replace(/\s+/g, ' ').slice(0, 110),
    body: [], said: text, rows: [[w.about, t.subject || w.none]], notes: [w.again, w.never], legal: w.legal,
  };
}

/** The subject carries the reference: with it a reply finds its ticket (refIn in inbound.ts). */
export const letterSubject = (ref: string, subject: string): string => {
  const bare = subject.replace(/\s*\[LC-[A-Z0-9]{6}\]\s*/g, ' ').replace(/^\s*((re|rv|aw|fwd?|ответ|回复)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return `Re: ${bare ? `${bare} ` : ''}[${ref}]`;
};
