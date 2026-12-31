/** /compare/<app>: one page for each app, each written for the person who uses that one (31 Dec 2026). The table is lib/seo/compare.ts. */
import { say, type ReadingPage } from './types';

const UPDATED = '2026-12-31';

export const COMPARE_PAGES: readonly ReadingPage[] = [
  {
    path: '/compare/whatsapp', against: 'whatsapp', updated: UPDATED,
    title: say('WhatsApp alternative without a phone number', 'Alternativa a WhatsApp sin número de teléfono'),
    description: say(
      'Both encrypt private messages. WhatsApp needs a phone number; Ledger Chat opens with a passkey in the browser. What you gain, what you lose, with sources.',
      'Los dos cifran los mensajes privados. WhatsApp pide un teléfono; Ledger Chat se abre con una llave de acceso en el navegador. Qué ganas, qué pierdes, con fuentes.'),
    h1: say('WhatsApp or Ledger Chat', 'WhatsApp o Ledger Chat'),
    answer: [
      say('Both encrypt private messages end to end without you doing anything. **The difference is the account.** WhatsApp needs a phone number, also if you choose a username. Ledger Chat opens with a passkey, in the browser, with no number and no address book.',
        'Los dos cifran los mensajes privados de extremo a extremo sin que hagas nada. **La diferencia es la cuenta.** WhatsApp necesita un teléfono, también si eliges un nombre de usuario. Ledger Chat se abre con una llave de acceso, en el navegador, sin número y sin agenda.'),
      say('WhatsApp has the people you know. Ledger Chat is new and you will have to bring yours, so the sensible way is to use both and move one conversation first.',
        'En WhatsApp está la gente que conoces. Ledger Chat es nuevo y tendrás que traer a la tuya, así que lo sensato es usar los dos y mudar primero una conversación.'),
    ],
    sections: [
      { id: 'number', title: say('Usernames do not remove the number', 'Los nombres de usuario no quitan el número'), blocks: [
        { t: 'p', text: say('In 2026 WhatsApp added usernames. They let you decide who sees your number, and [its own page](https://www.whatsapp.com/usernames-faq) says that you still need one to register.',
          'En 2026 WhatsApp añadió los nombres de usuario. Te dejan decidir quién ve tu número, y [su propia página](https://www.whatsapp.com/usernames-faq) dice que sigues necesitando uno para registrarte.') },
        { t: 'p', text: say('In Ledger Chat there is no number to hide. Your face, your finger or the PIN of your device opens a passkey that lives on it. People find you by the @username you choose, or by a code that you show them.',
          'En Ledger Chat no hay número que esconder. Tu cara, tu dedo o el PIN de tu dispositivo abren una llave de acceso que vive en él. La gente te encuentra por el @nombre que elijas, o por un código que le enseñas.') },
      ] },
      { id: 'computer', title: say('On a computer, without the phone', 'En el ordenador, sin el teléfono'), blocks: [
        { t: 'p', text: say('WhatsApp Web is a linked device: a phone has to register the account and link it. A Ledger Chat account can be made on the computer itself, and the phone can come later or never. [How to link devices](/docs/devices).',
          'WhatsApp Web es un dispositivo vinculado: un teléfono tiene que registrar la cuenta y vincularlo. Una cuenta de Ledger Chat se puede crear en el propio ordenador, y el teléfono puede llegar después o nunca. [Cómo se vinculan los dispositivos](/docs/devices).') },
      ] },
      { id: 'backup', title: say('Backups', 'Copias de seguridad'), blocks: [
        { t: 'p', text: say('WhatsApp can encrypt its cloud backup with a password or a 64-digit key, [if you turn it on](https://blog.whatsapp.com/end-to-end-encrypted-backups-on-whatsapp). Check yours today, whichever app you use: a backup without it is the weak point of an encrypted chat.',
          'WhatsApp puede cifrar su copia en la nube con una contraseña o una clave de 64 cifras, [si lo activas](https://blog.whatsapp.com/end-to-end-encrypted-backups-on-whatsapp). Mira hoy la tuya, uses la app que uses: una copia sin cifrar es el punto débil de un chat cifrado.') },
        { t: 'p', text: say('The Ledger Chat backup is a file that you keep, closed with your password. If you forget the password, nobody can open it, not even us.',
          'La copia de Ledger Chat es un archivo que guardas tú, cerrado con tu contraseña. Si la olvidas, nadie puede abrirlo, tampoco nosotros.') },
      ] },
    ],
    notFor: { title: say('Stay with WhatsApp if…', 'Quédate con WhatsApp si…'), items: [
      say('your family, your school or your doctor write to you there and will not move;', 'tu familia, el colegio o tu médico te escriben ahí y no se van a mudar;'),
      say('you want calls encrypted end to end with everybody, in groups too, in an app from the store;', 'quieres llamadas cifradas de extremo a extremo con todo el mundo, también en grupo, en una app de la tienda;'),
      say('losing your devices worries you more than giving your number: with a number the account comes back, and with a lost passkey it does not.', 'te preocupa más perder tus dispositivos que dar tu número: con un número la cuenta vuelve, y con una llave perdida no.'),
    ] },
    faq: [
      { q: say('Can I write to my WhatsApp contacts from Ledger Chat?', '¿Puedo escribir a mis contactos de WhatsApp desde Ledger Chat?'),
        a: say('No. Each app only reaches the people who use it. Send them an invitation link: it opens in their browser.', 'No. Cada app solo llega a quien la usa. Envíales un enlace de invitación: se abre en su navegador.') },
      { q: say('Can I bring my old chats?', '¿Puedo traer mis chats antiguos?'),
        a: say('No, there is no importer. Keep WhatsApp for the history and start the new conversation from zero.', 'No, no hay importador. Conserva WhatsApp por el historial y empieza de cero la conversación nueva.') },
      { q: say('Does it ask for my passport?', '¿Me pide el pasaporte?'),
        a: say('Not to chat. A document is only read, on your own phone, if you want the verified seal or take part in the payments beta.', 'Para chatear, no. Un documento solo se lee, en tu propio teléfono, si quieres el sello de verificado o participas en la beta de pagos.') },
    ],
    related: ['/guides/private-messenger-without-phone-number', '/guides/move-a-group-to-a-private-app', '/compare/signal'],
  },
  {
    path: '/compare/telegram', against: 'telegram', updated: UPDATED,
    title: say('Telegram alternative with encrypted groups', 'Alternativa a Telegram con grupos cifrados'),
    description: say(
      'Telegram encrypts end to end only in Secret Chats between two people. In Ledger Chat every private group is encrypted on your device. Compared, with sources.',
      'Telegram solo cifra de extremo a extremo los chats secretos entre dos. En Ledger Chat cada grupo privado se cifra en tu dispositivo. Comparados, con fuentes.'),
    h1: say('Telegram or Ledger Chat', 'Telegram o Ledger Chat'),
    answer: [
      say('**In Telegram, groups are not encrypted end to end.** Only Secret Chats are, they are for two people and they stay on the device where they began. Everything else is kept in its cloud, as [its own FAQ](https://telegram.org/faq) explains.',
        '**En Telegram, los grupos no van cifrados de extremo a extremo.** Solo lo están los chats secretos, que son de dos personas y se quedan en el dispositivo donde empezaron. Lo demás se guarda en su nube, como explican [sus preguntas frecuentes](https://telegram.org/faq).'),
      say('In Ledger Chat each private chat and each private group is encrypted on your device, and our server has no messages to search. What you lose is what the cloud gives: channels with a huge public, bots, and your whole history on any new phone at once.',
        'En Ledger Chat cada chat privado y cada grupo privado se cifra en tu dispositivo, y nuestro servidor no tiene mensajes en los que buscar. Pierdes lo que da la nube: canales con muchísimo público, bots y todo tu historial en un teléfono nuevo al momento.'),
    ],
    sections: [
      { id: 'cloud', title: say('What the cloud gives, and what it costs', 'Lo que da la nube y lo que cuesta'), blocks: [
        { t: 'p', text: say('A chat in the cloud is comfortable: you sign in on a new computer and everything is there. It is there because the service can give it to you, and what a service can give to you it can also read.',
          'Un chat en la nube es cómodo: entras en un ordenador nuevo y está todo. Está porque el servicio puede dártelo, y lo que un servicio puede darte también lo puede leer.') },
        { t: 'p', text: say('With end-to-end encryption your history lives on your devices. In Ledger Chat you link the new one with a code, or you open your encrypted backup on it.',
          'Con el cifrado de extremo a extremo, tu historial vive en tus dispositivos. En Ledger Chat vinculas el nuevo con un código, o abres en él tu copia cifrada.') },
      ] },
      { id: 'groups', title: say('Private group or public community', 'Grupo privado o comunidad pública'), blocks: [
        { t: 'table', head: [say('In Ledger Chat', 'En Ledger Chat'), say('Who can read it', 'Quién puede leerlo')], rows: [
          [say('A private chat or group', 'Un chat o grupo privado'), say('The people in it', 'Quienes están dentro')],
          [say('A private community', 'Una comunidad privada'), say('Its members', 'Sus miembros')],
          [say('A public community', 'Una comunidad pública'), say('Anyone on Ledger Chat, and our server, which keeps the posts', 'Cualquiera en Ledger Chat, y nuestro servidor, que guarda las publicaciones')],
          [say('A Status', 'Un estado'), say('Your contacts, and our server for one day', 'Tus contactos, y nuestro servidor durante un día')],
        ] },
        { t: 'p', text: say('The app says which one you are in. If something must not leave the group, do not write it in a public one, here or anywhere.',
          'La app te dice en cuál estás. Si algo no debe salir del grupo, no lo escribas en uno público, ni aquí ni en ningún sitio.') },
      ] },
      { id: 'account', title: say('The account', 'La cuenta'), blocks: [
        { t: 'p', text: say('Telegram ties the account to a mobile number, which by default only your contacts see. Ledger Chat has no number: a passkey on your device is the account.',
          'Telegram une la cuenta a un móvil, que por defecto solo ven tus contactos. Ledger Chat no tiene número: la cuenta es una llave de acceso en tu dispositivo.') },
      ] },
    ],
    notFor: { title: say('Stay with Telegram if…', 'Quédate con Telegram si…'), items: [
      say('you follow or run big public channels;', 'sigues o llevas canales públicos grandes;'),
      say('you live on bots, or you need your history on any device without linking it;', 'vives de los bots, o necesitas tu historial en cualquier dispositivo sin vincularlo;'),
      say('you want group calls encrypted end to end for up to 200 people.', 'quieres llamadas de grupo cifradas de extremo a extremo de hasta 200 personas.'),
    ] },
    faq: [
      { q: say('Is Telegram encrypted?', '¿Telegram está cifrado?'),
        a: say('Yes, between you and its server. End to end, so that not even the service can read it, only Secret Chats and calls.', 'Sí, entre tú y su servidor. De extremo a extremo, para que ni el servicio pueda leerlo, solo los chats secretos y las llamadas.') },
      { q: say('Can a private group in Ledger Chat have channels?', '¿Puede tener canales un grupo privado en Ledger Chat?'),
        a: say('A private community has them, with roles, announcements, polls and invitation links that you can cancel. Its posts are encrypted like a private message.', 'Una comunidad privada los tiene, con roles, anuncios, encuestas y enlaces de invitación que puedes anular. Sus publicaciones van cifradas como un mensaje privado.') },
      { q: say('What does the server of Ledger Chat know about a group?', '¿Qué sabe de un grupo el servidor de Ledger Chat?'),
        a: say('For a community, the list of members, their roles and the channels. Not the posts of a private one.', 'De una comunidad, la lista de miembros, sus roles y los canales. No las publicaciones de una privada.') },
    ],
    related: ['/guides/what-a-messenger-can-see', '/guides/move-a-group-to-a-private-app', '/compare/discord'],
  },
  {
    path: '/compare/signal', against: 'signal', updated: UPDATED,
    title: say('Signal or Ledger Chat: which one to choose', 'Signal o Ledger Chat: cuál elegir'),
    description: say(
      'Signal is the most proven private messenger and knows less about you. Ledger Chat opens in a browser, with no number and no payment, and sends files of up to 32 GB.',
      'Signal es la mensajería privada más probada y sabe menos de ti. Ledger Chat se abre en el navegador, sin número ni pago, y envía archivos de hasta 32 GB.'),
    h1: say('Signal or Ledger Chat', 'Signal o Ledger Chat'),
    answer: [
      say('**If your safety depends on it, choose Signal.** Its messages and calls are always encrypted end to end, it has years of review behind it, and when courts have asked for a user’s data [it has published what it could give](https://signal.org/bigbrother): the day the account was made and the day it last connected.',
        '**Si tu seguridad depende de ello, elige Signal.** Sus mensajes y llamadas van siempre cifrados de extremo a extremo, tiene años de revisión detrás y, cuando un juzgado le ha pedido datos de alguien, [ha publicado lo que pudo dar](https://signal.org/bigbrother): el día en que se creó la cuenta y el último en que se conectó.'),
      say('Ledger Chat is for what Signal does not do: open in a browser with nothing installed, make the account with no number and no payment, send files of more than 100 MB, and keep a community with channels in the same place.',
        'Ledger Chat es para lo que Signal no hace: abrirse en un navegador sin instalar nada, crear la cuenta sin número y sin pagar, enviar archivos de más de 100 MB y tener en el mismo sitio una comunidad con canales.'),
    ],
    sections: [
      { id: 'number', title: say('Signal without a phone number: how it is today', 'Signal sin número de teléfono: cómo está hoy'), blocks: [
        { t: 'p', text: say('For years Signal needed a number. In September 2026 it began to offer Signal Login, an account with two keys and no number. According to [AboutSignal](https://aboutsignal.com/news/signal-registration-without-a-phone-number-now-available/), which is independent of Signal, at the end of December it can be bought on Android, once, for about 3 dollars through Google Play; on iPhone you can use an account made that way, and not make it yet.',
          'Durante años Signal necesitó un número. En septiembre de 2026 empezó a ofrecer Signal Login, una cuenta con dos claves y sin número. Según [AboutSignal](https://aboutsignal.com/news/signal-registration-without-a-phone-number-now-available/), que es independiente de Signal, a finales de diciembre se puede comprar en Android, una sola vez, por unos 3 dólares a través de Google Play; en iPhone se puede usar una cuenta hecha así, pero todavía no crearla.') },
        { t: 'p', text: say('If you lose both keys, [Signal cannot recover the account](https://support.signal.org/hc/en-us/articles/11197884108826-Phone-Numberless-Registration-for-Android-beta). The same happens here with a passkey that you lose on every device.',
          'Si pierdes las dos claves, [Signal no puede recuperar la cuenta](https://support.signal.org/hc/en-us/articles/11197884108826-Phone-Numberless-Registration-for-Android-beta). Aquí pasa lo mismo con una llave de acceso que pierdes en todos tus dispositivos.') },
      ] },
      { id: 'server', title: say('What each server knows', 'Qué sabe cada servidor'), blocks: [
        { t: 'p', text: say('Here Signal wins. Our server cannot read your private messages, your files or your calls, and it does keep your username, your contact list, your settings and your IP address in security records. We publish [each thing it sees and why](/guides/what-a-messenger-can-see).',
          'Aquí gana Signal. Nuestro servidor no puede leer tus mensajes privados, tus archivos ni tus llamadas, pero sí guarda tu nombre de usuario, tu lista de contactos, tus ajustes y tu dirección IP en los registros de seguridad. Publicamos [cada cosa que ve y por qué](/guides/what-a-messenger-can-see).') },
      ] },
      { id: 'browser', title: say('The browser: easier to open, and one more thing to trust', 'El navegador: más fácil de abrir, y una cosa más en la que confiar'), blocks: [
        { t: 'p', text: say('A web app is downloaded again when it changes, so you trust that we serve the code that we publish. A signed app from a store changes less often and more people look at it. That is a real advantage of Signal, and [we explain the rest here](/guides/encrypted-chat-in-the-browser).',
          'Una web se vuelve a descargar cuando cambia, así que confías en que servimos el código que publicamos. Una app firmada de una tienda cambia menos y la mira más gente. Es una ventaja real de Signal, y [aquí explicamos el resto](/guides/encrypted-chat-in-the-browser).') },
      ] },
    ],
    notFor: { title: say('Choose Signal if…', 'Elige Signal si…'), items: [
      say('you are a journalist, an activist or anybody with somebody powerful against you;', 'eres periodista, activista o alguien poderoso va contra ti;'),
      say('you want calls encrypted end to end, one to one and in groups;', 'quieres llamadas cifradas de extremo a extremo, entre dos y en grupo;'),
      say('you want the service to know as little as possible about who talks to whom.', 'quieres que el servicio sepa lo mínimo sobre quién habla con quién.'),
    ] },
    faq: [
      { q: say('Can I use Signal in a browser?', '¿Puedo usar Signal en un navegador?'),
        a: say('No. It has a program for the computer, and [you link it to a phone](https://support.signal.org/hc/en-us/articles/360007320551-Linked-Devices).', 'No. Tiene un programa para el ordenador, y [se vincula a un teléfono](https://support.signal.org/hc/en-us/articles/360007320551-Linked-Devices).') },
      { q: say('Is Ledger Chat safer than Signal?', '¿Es Ledger Chat más seguro que Signal?'),
        a: say('We do not say that. It has no external audit yet, and Signal has been looked at for years.', 'No decimos eso. Todavía no tiene una auditoría externa, y a Signal lo llevan mirando años.') },
      { q: say('What is the largest file in Signal?', '¿Cuál es el archivo más grande en Signal?'),
        a: say('100 MB, according to [the code of its desktop app](https://github.com/signalapp/Signal-Desktop/blob/main/ts/types/AttachmentSize.std.ts). In Ledger Chat, 32 GB.', '100 MB, según [el código de su app de escritorio](https://github.com/signalapp/Signal-Desktop/blob/main/ts/types/AttachmentSize.std.ts). En Ledger Chat, 32 GB.') },
    ],
    related: ['/guides/private-messenger-without-phone-number', '/guides/send-large-files-encrypted', '/compare/simplex'],
  },
  {
    path: '/compare/discord', against: 'discord', updated: UPDATED,
    title: say('Discord alternative with encrypted text', 'Alternativa a Discord con texto cifrado'),
    description: say(
      'Discord encrypts calls end to end, not text. In a private Ledger Chat community every post is encrypted on the devices. What changes, with sources.',
      'Discord cifra las llamadas de extremo a extremo, el texto no. En una comunidad privada de Ledger Chat cada mensaje va cifrado. Qué cambia para un grupo, con fuentes.'),
    h1: say('Discord or Ledger Chat', 'Discord o Ledger Chat'),
    answer: [
      say('**Discord encrypts what you say and not what you write.** Since March 2026 its voice and video calls are encrypted end to end, and [in the same announcement](https://discord.com/blog/every-voice-and-video-call-on-discord-is-now-end-to-end-encrypted) it said that it has no plans to do the same with text.',
        '**Discord cifra lo que dices, no lo que escribes.** Desde marzo de 2026 sus llamadas de voz y vídeo van cifradas de extremo a extremo, y [en el mismo anuncio](https://discord.com/blog/every-voice-and-video-call-on-discord-is-now-end-to-end-encrypted) dijo que no tiene planes de hacer lo mismo con el texto.'),
      say('In a private Ledger Chat community, only its members can read the posts. For a big public server, with bots, games and voice rooms that are always open, Discord is far better.',
        'En una comunidad privada de Ledger Chat, solo sus miembros pueden leer lo que se publica. Para un servidor público grande, con bots, juegos y salas de voz siempre abiertas, Discord es mucho mejor.'),
    ],
    sections: [
      { id: 'which', title: say('Which groups it makes sense to move', 'Qué grupos tiene sentido mudar'), blocks: [
        { t: 'ul', items: [
          say('**The one of friends or family**, where people say what they would not say in public.', '**El de amigos o familia**, donde se dice lo que no se diría en público.'),
          say('**The team of a project**, with files that are too large for Discord: 20 MB without paying there, 32 GB here.', '**El equipo de un proyecto**, con archivos que no caben en Discord: 20 MB sin pagar allí, 32 GB aquí.'),
          say('**The moderators’ channel** of a server that stays on Discord.', '**El canal de moderadores** de un servidor que se queda en Discord.'),
        ] },
        { t: 'p', text: say('The public server, with hundreds of people who come and go, has no reason to move: its text is public anyway.',
          'El servidor público, con cientos de personas que van y vienen, no tiene por qué mudarse: su texto es público de todos modos.') },
      ] },
      { id: 'missing', title: say('What you will miss', 'Lo que echarás de menos'), blocks: [
        { t: 'ul', items: [
          say('Voice rooms: a community has no calls inside. Private groups do.', 'Las salas de voz: una comunidad no tiene llamadas dentro. Los grupos privados sí.'),
          say('Bots and game integrations.', 'Los bots y las integraciones con juegos.'),
          say('Moderation by the server. In an encrypted community the slow mode and the spam filter are applied by each member’s app, because the server cannot read the posts.', 'La moderación del servidor. En una comunidad cifrada, el modo lento y el filtro de spam los aplica la app de cada miembro, porque el servidor no puede leer lo que se publica.'),
        ] },
      ] },
      { id: 'age', title: say('Age checks', 'La comprobación de edad'), blocks: [
        { t: 'p', text: say('In September 2026 Discord [began to sort accounts by age all over the world](https://respawn.outlookindia.com/gaming/gaming-news/discord-launches-new-age-checks-for-teen-safety), and it can ask for a check when it cannot tell. [Discord says](https://support.discord.com/hc/en-us/articles/38332670254231) that most people will never go through one.',
          'En septiembre de 2026 Discord [empezó a clasificar las cuentas por edad en todo el mundo](https://respawn.outlookindia.com/gaming/gaming-news/discord-launches-new-age-checks-for-teen-safety), y puede pedir una comprobación cuando no lo sabe. [Discord dice](https://support.discord.com/hc/en-us/articles/38332670254231) que la mayoría nunca pasará por ella.') },
        { t: 'p', text: say('Ledger Chat asks for no document to chat. Its terms ask you to be 16 or older, and these are [our child safety standards](/child-safety).',
          'Ledger Chat no pide ningún documento para chatear. Sus condiciones piden tener 16 años o más, y estas son [nuestras normas de seguridad infantil](/child-safety).') },
      ] },
    ],
    notFor: { title: say('Stay with Discord if…', 'Quédate con Discord si…'), items: [
      say('your group plays together and lives in voice rooms;', 'tu grupo juega junto y vive en las salas de voz;'),
      say('the server is public and wants to be found;', 'el servidor es público y quiere que lo encuentren;'),
      say('you depend on bots or on roles with fine permissions.', 'dependes de bots o de roles con permisos muy finos.'),
    ] },
    faq: [
      { q: say('Can Discord read my messages?', '¿Puede Discord leer mis mensajes?'),
        a: say('Text on Discord is not encrypted end to end, so the service has it. It does not mean that somebody is reading yours.', 'El texto en Discord no va cifrado de extremo a extremo, así que el servicio lo tiene. No significa que alguien esté leyendo el tuyo.') },
      { q: say('How do I move a group?', '¿Cómo mudo un grupo?'),
        a: say('One channel first, two weeks with both, and a date. [The steps, with a message to send](/guides/move-a-group-to-a-private-app).', 'Un canal primero, dos semanas con los dos, y una fecha. [Los pasos, con un mensaje para enviar](/guides/move-a-group-to-a-private-app).') },
      { q: say('Are public communities in Ledger Chat encrypted?', '¿Van cifradas las comunidades públicas de Ledger Chat?'),
        a: say('No. Our server keeps their posts and anyone on Ledger Chat can read them. Private ones are.', 'No. Nuestro servidor guarda lo que se publica y cualquiera en Ledger Chat puede leerlo. Las privadas sí.') },
    ],
    related: ['/guides/move-a-group-to-a-private-app', '/guides/send-large-files-encrypted', '/compare/telegram'],
  },
  {
    path: '/compare/session', against: 'session', updated: UPDATED,
    title: say('Session alternative that opens in a browser', 'Alternativa a Session que se abre en el navegador'),
    description: say(
      'Session and Ledger Chat open an account with no phone and no email. Session has an outside review; Ledger Chat needs no install and sends files of up to 32 GB.',
      'Session y Ledger Chat abren una cuenta sin teléfono ni correo. Session tiene una revisión externa; Ledger Chat no se instala y envía archivos de hasta 32 GB.'),
    h1: say('Session or Ledger Chat', 'Session o Ledger Chat'),
    answer: [
      say('Neither asks for a phone number or an email address. **Session is the older one, and its apps were reviewed by an outside firm, Quarkslab.** Ledger Chat has no external audit yet.',
        'Ninguno pide teléfono ni correo. **Session es el más veterano, y una empresa externa, Quarkslab, revisó sus apps.** Ledger Chat todavía no tiene una auditoría externa.'),
      say('Ledger Chat is easier to begin with: it opens in a browser, people find you by a name, files can be 32 GB instead of 10 MB, and its private communities are encrypted.',
        'Con Ledger Chat es más fácil empezar: se abre en un navegador, la gente te encuentra por un nombre, los archivos llegan a 32 GB en vez de a 10 MB y sus comunidades privadas van cifradas.'),
    ],
    sections: [
      { id: 'communities', title: say('Groups and communities', 'Grupos y comunidades'), blocks: [
        { t: 'p', text: say('In Session a group has up to 100 people and is encrypted end to end; for more people there are communities, which [are not](https://getsession.org/faq). In Ledger Chat a private community is encrypted and a public one is not: what decides is whether it is private, not its size.',
          'En Session un grupo tiene hasta 100 personas y va cifrado de extremo a extremo; para más gente están las comunidades, que [no lo van](https://getsession.org/faq). En Ledger Chat una comunidad privada va cifrada y una pública no: lo que decide es si es privada, no su tamaño.') },
      ] },
      { id: 'ip', title: say('Your IP address in a call', 'Tu dirección IP en una llamada'), blocks: [
        { t: 'p', text: say('A call from device to device shows your network address to the other person, in Session and in almost any app. In Ledger Chat a setting sends your calls through a relay, so that the other person does not learn it; a group call never shows it.',
          'Una llamada de dispositivo a dispositivo enseña tu dirección de red a la otra persona, en Session y en casi cualquier app. En Ledger Chat un ajuste manda tus llamadas por un repetidor para que no la conozca; una llamada de grupo nunca la enseña.') },
      ] },
      { id: 'name', title: say('Found by a name, or by nobody', 'Que te encuentren por un nombre, o que no te encuentren'), blocks: [
        { t: 'p', text: say('In Session you give people a long account ID. In Ledger Chat you can choose an @username, which is public by design. If you do not want to be found, do not choose one, and share a code in person.',
          'En Session das un identificador de cuenta muy largo. En Ledger Chat puedes elegir un @nombre, que es público a propósito. Si no quieres que te encuentren, no lo elijas y enseña un código en persona.') },
      ] },
    ],
    notFor: { title: say('Choose Session if…', 'Elige Session si…'), items: [
      say('you want apps that an outside firm has reviewed;', 'quieres apps que haya revisado una empresa externa;'),
      say('you install from F-Droid, without Google;', 'instalas desde F-Droid, sin Google;'),
      say('you do not want any name of yours on a server.', 'no quieres ningún nombre tuyo en un servidor.'),
    ] },
    faq: [
      { q: say('Does Session work in a browser?', '¿Funciona Session en un navegador?'),
        a: say('Its page lists apps for computer, Android and iPhone, and no browser version.', 'Su página enumera apps para ordenador, Android y iPhone, y ninguna versión para navegador.') },
      { q: say('Do both lose the account if I lose the key?', '¿Se pierde la cuenta en los dos si pierdo la clave?'),
        a: say('Yes: with no number and no email, nobody can prove for you that the account is yours. In Ledger Chat, keep the passkey in a manager that copies it, such as iCloud Keychain or Google Password Manager, and link a second device.', 'Sí: sin número ni correo, nadie puede demostrar por ti que la cuenta es tuya. En Ledger Chat, guarda la llave en un gestor que la copie, como el Llavero de iCloud o el Gestor de contraseñas de Google, y vincula un segundo dispositivo.') },
    ],
    related: ['/compare/simplex', '/guides/private-messenger-without-phone-number', '/guides/send-large-files-encrypted'],
  },
  {
    path: '/compare/simplex', against: 'simplex', updated: UPDATED,
    title: say('SimpleX or Ledger Chat, two chats without a phone', 'SimpleX o Ledger Chat, dos chats sin teléfono'),
    description: say(
      'SimpleX has no user identifiers and outside reviews of its design. Ledger Chat has a name people can find, works in a browser and on several devices. Compared.',
      'SimpleX no tiene identificadores de usuario y su diseño tiene revisiones externas. Ledger Chat tiene un nombre que se puede buscar y va en el navegador. Comparados.'),
    h1: say('SimpleX or Ledger Chat', 'SimpleX o Ledger Chat'),
    answer: [
      say('**SimpleX goes further than anybody in one thing: it has no user identifiers.** Nobody can look you up; you connect with a link or a code that you give. Trail of Bits reviewed it in [2022](https://simplex.chat/blog/20221108-simplex-chat-v4.2-security-audit-new-website.html) and in [2024](https://simplex.chat/blog/20241014-simplex-network-v6-1-security-review-better-calls-user-experience.html).',
        '**SimpleX llega más lejos que nadie en una cosa: no tiene identificadores de usuario.** Nadie puede buscarte; te conectas con un enlace o un código que tú das. Trail of Bits lo revisó en [2022](https://simplex.chat/blog/20221108-simplex-chat-v4.2-security-audit-new-website.html) y en [2024](https://simplex.chat/blog/20241014-simplex-network-v6-1-security-review-better-calls-user-experience.html).'),
      say('Ledger Chat gives up part of that to be easier: you can have a name, use the same account on several devices, and open it in any browser.',
        'Ledger Chat renuncia a una parte de eso para ser más fácil: puedes tener un nombre, usar la misma cuenta en varios dispositivos y abrirla en cualquier navegador.'),
    ],
    sections: [
      { id: 'devices', title: say('One phone or several devices', 'Un teléfono o varios dispositivos'), blocks: [
        { t: 'p', text: say('In SimpleX the profile lives on one device. You can use it from the computer while both are on the same network, and [its FAQ](https://simplex.chat/faq/) explains why it does not go further: it will not lower the security for it.',
          'En SimpleX el perfil vive en un dispositivo. Puedes usarlo desde el ordenador mientras los dos estén en la misma red, y [sus preguntas frecuentes](https://simplex.chat/faq/) explican por qué no va más allá: no quiere bajar la seguridad por ello.') },
        { t: 'p', text: say('In Ledger Chat you link each device with a code, you see the whole list and you can remove any of them.',
          'En Ledger Chat vinculas cada dispositivo con un código, ves la lista entera y puedes quitar cualquiera.') },
      ] },
      { id: 'files', title: say('Files', 'Archivos'), blocks: [
        { t: 'p', text: say('SimpleX sends files of up to 1 GB, and the other person has two days to receive them. Ledger Chat sends up to 32 GB. [How it does it](/guides/send-large-files-encrypted).',
          'SimpleX envía archivos de hasta 1 GB, y la otra persona tiene dos días para recibirlos. Ledger Chat envía hasta 32 GB. [Cómo lo hace](/guides/send-large-files-encrypted).') },
      ] },
      { id: 'quantum', title: say('Quantum computers', 'Los ordenadores cuánticos'), blocks: [
        { t: 'p', text: say('Both already mix a key that resists them into the encryption of messages, so that nobody can keep today’s traffic and read it in ten years. In Ledger Chat that covers the secrets of each conversation, and not yet its signatures or the payments: [which parts, one by one](/docs/post-quantum).',
          'Los dos mezclan ya una clave que los resiste en el cifrado de los mensajes, para que nadie pueda guardar el tráfico de hoy y leerlo dentro de diez años. En Ledger Chat eso cubre los secretos de cada conversación, y todavía no sus firmas ni los pagos: [qué partes, una por una](/docs/post-quantum).') },
      ] },
    ],
    notFor: { title: say('Choose SimpleX if…', 'Elige SimpleX si…'), items: [
      say('you want nobody to be able to find you, or to know that two chats are yours;', 'quieres que nadie pueda encontrarte ni saber que dos chats son tuyos;'),
      say('you want to run the servers that carry your messages;', 'quieres llevar tú los servidores por los que pasan tus mensajes;'),
      say('you use one phone and that is enough for you.', 'usas un solo teléfono y te basta.'),
    ] },
    faq: [
      { q: say('Can I open SimpleX in a browser?', '¿Puedo abrir SimpleX en un navegador?'),
        a: say('No: it is an app for phone and computer. A link opens in the browser to take you to the app.', 'No: es una app para teléfono y ordenador. El enlace se abre en el navegador para llevarte a la app.') },
      { q: say('Do I have to choose a username in Ledger Chat?', '¿Tengo que elegir un nombre de usuario en Ledger Chat?'),
        a: say('No. It is optional, and without it people reach you with your code.', 'No. Es opcional, y sin él la gente llega a ti con tu código.') },
    ],
    related: ['/compare/session', '/compare/signal', '/guides/what-a-messenger-can-see'],
  },
];
