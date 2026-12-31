/**
 * lib/seo/compare.ts: Ledger Chat next to the apps people already use, fact by fact (31 Dec 2026).
 *
 * The rules, because a comparison written by one of the compared is worth what it admits:
 *  - Each cell says what the other app's own pages say, with the address where it was read and the day that copy was from (`asOf`). When
 *    the source is somebody else, the text says who.
 *  - The words are ours. Nothing is quoted, and no app is said to be unsafe.
 *  - A topic where Ledger Chat loses stays. What it lacks and has no row (an external audit, the app stores, people) is BEHIND, and every
 *    page that compares shows it.
 *  - A fact that nobody has read again in 90 days is stale: scripts/seo/facts-age.mjs says so once a week (.github/workflows/expiries.yml).
 *
 * /compare, /compare/<app>, the guides and /compare/data.json read it from here.
 */
import { say, type AppId, type Reading, type Said, type TopicId } from './pages/types';

export type Is = 'yes' | 'partly' | 'no';
export interface Fact { is: Is; text: Said; source: string; asOf: string }

export const TOPICS: readonly { id: TopicId; name: Said; wish: Said }[] = [
  { id: 'signup', name: say('To open an account', 'Para abrir una cuenta'), wish: say('I do not want to give a phone number', 'No quiero dar mi teléfono') },
  { id: 'private', name: say('Private chats and groups', 'Chats y grupos privados'), wish: say('Chats and groups encrypted end to end without asking for it', 'Chats y grupos cifrados de extremo a extremo sin tener que activarlo') },
  { id: 'calls', name: say('Calls', 'Llamadas'), wish: say('Calls encrypted end to end', 'Llamadas cifradas de extremo a extremo') },
  { id: 'browser', name: say('In a browser', 'En el navegador'), wish: say('It opens in a browser, with no phone beside it', 'Que se abra en el navegador, sin un teléfono al lado') },
  { id: 'files', name: say('Largest file', 'Archivo más grande'), wish: say('I send files of more than 2 GB', 'Envío archivos de más de 2 GB') },
];

export interface App { id: AppId; name: string; facts: Readonly<Record<TopicId, Fact>> }

const TELEGRAM = 'https://telegram.org/faq';
const WHATSAPP = 'https://www.whatsapp.com/download/mobile';
const SESSION = 'https://getsession.org/faq';
const SITE = 'https://ledgerchat.org';
const TODAY = '2026-12-31';

export const APPS: readonly App[] = [
  {
    id: 'ledger-chat', name: 'Ledger Chat', facts: {
      signup: { is: 'yes', text: say('A passkey on your device. No phone number, no email.', 'Una llave de acceso en tu dispositivo. Sin teléfono y sin correo.'), source: `${SITE}/docs/identity`, asOf: TODAY },
      private: { is: 'yes', text: say('Always, with MLS. Public communities and Status are not.', 'Siempre, con MLS. Las comunidades públicas y los estados, no.'), source: `${SITE}/docs/communities`, asOf: TODAY },
      calls: { is: 'partly', text: say('One to one: from device to device, encrypted in transit. In a group: each device encrypts before sending.', 'Entre dos: de dispositivo a dispositivo, cifradas en tránsito. En grupo: cada dispositivo cifra antes de enviar.'), source: `${SITE}/docs/calls`, asOf: TODAY },
      browser: { is: 'yes', text: say('Yes: the account is made there and nothing else is needed.', 'Sí: la cuenta se crea ahí y no hace falta nada más.'), source: `${SITE}/docs/guide`, asOf: TODAY },
      files: { is: 'yes', text: say('32 GB', '32 GB'), source: `${SITE}/docs/guide`, asOf: TODAY },
    },
  },
  {
    id: 'whatsapp', name: 'WhatsApp', facts: {
      signup: { is: 'no', text: say('A phone number, also with a username.', 'Un número de teléfono, también con nombre de usuario.'), source: 'https://www.whatsapp.com/usernames-faq', asOf: '2026-10-26' },
      private: { is: 'yes', text: say('Always, in personal messages.', 'Siempre, en los mensajes personales.'), source: 'https://www.whatsapp.com/messaging', asOf: TODAY },
      calls: { is: 'yes', text: say('End to end, one to one and in groups.', 'De extremo a extremo, entre dos y en grupo.'), source: WHATSAPP, asOf: TODAY },
      browser: { is: 'partly', text: say('Yes, linked to a phone that has WhatsApp.', 'Sí, vinculado a un teléfono que tenga WhatsApp.'), source: WHATSAPP, asOf: TODAY },
      files: { is: 'no', text: say('2 GB', '2 GB'), source: 'https://faq.whatsapp.com/453914586839706', asOf: TODAY },
    },
  },
  {
    id: 'telegram', name: 'Telegram', facts: {
      signup: { is: 'no', text: say('A mobile number.', 'Un número de móvil.'), source: TELEGRAM, asOf: '2026-10-27' },
      private: { is: 'no', text: say('Only in Secret Chats, between two people. Groups and ordinary chats are kept in its cloud.', 'Solo en los chats secretos, entre dos personas. Los grupos y los chats normales se guardan en su nube.'), source: TELEGRAM, asOf: '2026-10-27' },
      calls: { is: 'yes', text: say('End to end, one to one and in groups of up to 200.', 'De extremo a extremo, entre dos y en grupos de hasta 200.'), source: TELEGRAM, asOf: '2026-10-27' },
      browser: { is: 'yes', text: say('Yes.', 'Sí.'), source: TELEGRAM, asOf: '2026-10-27' },
      files: { is: 'partly', text: say('2 GB, or 4 GB with Premium', '2 GB, o 4 GB con Premium'), source: TELEGRAM, asOf: '2026-10-27' },
    },
  },
  {
    id: 'signal', name: 'Signal', facts: {
      signup: { is: 'partly', text: say('A phone number. On Android, since autumn 2026, also without one for a single payment of about 3 dollars, according to AboutSignal.', 'Un número de teléfono. En Android, desde el otoño de 2026, también sin él con un pago único de unos 3 dólares, según AboutSignal.'), source: 'https://aboutsignal.com/news/signal-registration-without-a-phone-number-now-available/', asOf: '2026-12-30' },
      private: { is: 'yes', text: say('Always.', 'Siempre.'), source: 'https://signal.org/bigbrother', asOf: TODAY },
      calls: { is: 'yes', text: say('End to end.', 'De extremo a extremo.'), source: 'https://signal.org/bigbrother', asOf: TODAY },
      browser: { is: 'no', text: say('No: a desktop program linked to a phone.', 'No: un programa de escritorio vinculado a un teléfono.'), source: 'https://support.signal.org/hc/en-us/articles/360007320551-Linked-Devices', asOf: '2026-12-30' },
      files: { is: 'no', text: say('100 MB, in the code of its desktop app', '100 MB, según el código de su app de escritorio'), source: 'https://github.com/signalapp/Signal-Desktop/blob/main/ts/types/AttachmentSize.std.ts', asOf: TODAY },
    },
  },
  {
    id: 'discord', name: 'Discord', facts: {
      signup: { is: 'partly', text: say('An email address or a phone number. It can ask to verify a phone later.', 'Un correo o un teléfono. Después puede pedir que verifiques un teléfono.'), source: 'https://support.discord.com/hc/articles/360046618751-Getting-Started-on-Mobile', asOf: TODAY },
      private: { is: 'no', text: say('Not the text, and it has said that it has no plans for it.', 'El texto no, y ha dicho que no tiene planes de hacerlo.'), source: 'https://discord.com/blog/every-voice-and-video-call-on-discord-is-now-end-to-end-encrypted', asOf: TODAY },
      calls: { is: 'yes', text: say('End to end since March 2026, except Stage channels.', 'De extremo a extremo desde marzo de 2026, salvo los canales Stage.'), source: 'https://discord.com/blog/every-voice-and-video-call-on-discord-is-now-end-to-end-encrypted', asOf: TODAY },
      browser: { is: 'yes', text: say('Yes.', 'Sí.'), source: 'https://support.discord.com/hc/articles/360033931551', asOf: TODAY },
      files: { is: 'no', text: say('20 MB, more with Nitro', '20 MB, más con Nitro'), source: 'https://support.discord.com/hc/en-us/articles/25444343291031-File-Attachments-FAQ', asOf: TODAY },
    },
  },
  {
    id: 'session', name: 'Session', facts: {
      signup: { is: 'yes', text: say('Nothing: no phone number and no email.', 'Nada: ni teléfono ni correo.'), source: SESSION, asOf: TODAY },
      private: { is: 'yes', text: say('Always, in groups of up to 100. Its communities are not.', 'Siempre, en grupos de hasta 100. Sus comunidades, no.'), source: SESSION, asOf: TODAY },
      calls: { is: 'partly', text: say('From device to device. The other person learns your IP address.', 'De dispositivo a dispositivo. La otra persona ve tu dirección IP.'), source: SESSION, asOf: TODAY },
      browser: { is: 'no', text: say('No: apps for computer, Android and iPhone.', 'No: apps para ordenador, Android y iPhone.'), source: SESSION, asOf: TODAY },
      files: { is: 'no', text: say('10 MB', '10 MB'), source: SESSION, asOf: TODAY },
    },
  },
  {
    id: 'simplex', name: 'SimpleX', facts: {
      signup: { is: 'yes', text: say('Nothing: no phone number, no email, no user name.', 'Nada: ni teléfono, ni correo, ni nombre de usuario.'), source: 'https://apps.apple.com/app/id1605771084', asOf: TODAY },
      private: { is: 'yes', text: say('Always.', 'Siempre.'), source: 'https://apps.apple.com/app/id1605771084', asOf: TODAY },
      calls: { is: 'yes', text: say('End to end.', 'De extremo a extremo.'), source: 'https://apps.apple.com/app/id1605771084', asOf: TODAY },
      browser: { is: 'no', text: say('No: apps for phone and computer.', 'No: apps para teléfono y ordenador.'), source: 'https://simplex.chat/faq/', asOf: TODAY },
      files: { is: 'no', text: say('1 GB, to be received within two days', '1 GB, y hay que recibirlo en dos días'), source: 'https://simplex.chat/blog/20230422-simplex-chat-vision-funding-v5-videos-files-passcode.html', asOf: TODAY },
    },
  },
];

export const appOf = (id: AppId): App => APPS.find((a) => a.id === id)!;
export const OTHERS = APPS.filter((a) => a.id !== 'ledger-chat') as readonly (App & { id: Exclude<AppId, 'ledger-chat'> })[];

/** What Ledger Chat lacks and a table of functions does not say. Shown on every page that compares. */
export const BEHIND: readonly Said[] = [
  say('**No external audit.** Our reviews are internal, and [we say so](/docs/audits).', '**Sin auditoría externa.** Nuestras revisiones son internas, y [lo decimos](/docs/audits).'),
  say('**It is new.** Few people are on it yet, so you will have to bring yours.', '**Es nuevo.** Todavía hay poca gente, así que tendrás que traer a la tuya.'),
  say('**It is not in the app stores.** It opens in the browser; the Android app is in a closed beta and the iPhone one comes later.', '**No está en las tiendas de apps.** Se abre en el navegador; la app de Android está en beta cerrada y la de iPhone llegará después.'),
  say('**Our server knows more than Signal’s.** Your username, your contact list and your IP address, for example: [the whole list](/guides/what-a-messenger-can-see).', '**Nuestro servidor sabe más que el de Signal.** Tu nombre de usuario, tu lista de contactos y tu dirección IP, por ejemplo: [la lista entera](/guides/what-a-messenger-can-see).'),
];

/** The day of the oldest fact that is shown: what the pages say they were checked on. */
export const oldest = (apps: readonly App[] = APPS): string => apps.flatMap((a) => Object.values(a.facts).map((f) => f.asOf)).sort()[0];

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
/** The same table for whoever wants to use it, in English: one line for each app and topic. */
export function asRows(l: Reading = 'en') {
  return APPS.flatMap((a) => TOPICS.map((t) => ({ app: a.name, topic: t.name[l], meets: a.facts[t.id].is, says: a.facts[t.id].text[l], source: a.facts[t.id].source, read_on: a.facts[t.id].asOf })));
}
export const asCsv = (): string => [['app', 'topic', 'meets', 'says', 'source', 'read_on'], ...asRows().map((r) => Object.values(r))].map((r) => r.map(cell).join(',')).join('\n') + '\n';
