/** /guides/<name>: answers to what people look for before they choose a messenger (31 Dec 2026). They help also whoever does not choose this one. */
import { say, type ReadingPage } from './types';

const UPDATED = '2026-12-31';

export const GUIDES: readonly ReadingPage[] = [
  {
    path: '/guides/private-messenger-without-phone-number', updated: UPDATED,
    title: say('Private messenger without a phone number', 'Mensajería privada sin número de teléfono'),
    description: say(
      'Which messengers let you open an account without a phone number, what each one uses instead, and what happens if you lose your device. Checked one by one.',
      'Qué apps de mensajería te dejan abrir una cuenta sin teléfono, qué usa cada una en su lugar y qué pasa si pierdes el dispositivo. Comprobado una por una.'),
    h1: say('A private messenger without a phone number', 'Mensajería privada sin número de teléfono'),
    answer: [
      say('Four private messengers open an account without your number at the end of 2026: **Ledger Chat, Session, SimpleX** and, on Android and for a single payment, **Signal**. WhatsApp and Telegram still ask for it.',
        'Cuatro apps de mensajería privada abren una cuenta sin tu número a finales de 2026: **Ledger Chat, Session, SimpleX** y, en Android y con un pago único, **Signal**. WhatsApp y Telegram lo siguen pidiendo.'),
      say('Ledger Chat is the one that opens in the browser: a passkey on your device is the account, and there is nothing to install or to pay.',
        'Ledger Chat es la que se abre en el navegador: la cuenta es una llave de acceso en tu dispositivo, y no hay nada que instalar ni que pagar.'),
    ],
    sections: [
      { id: 'why', title: say('What a phone number says about you', 'Lo que tu número dice de ti'), blocks: [
        { t: 'ul', items: [
          say('**It has your name behind it.** In many countries you cannot buy a line without a document.', '**Detrás está tu nombre.** En muchos países no se puede comprar una línea sin un documento.'),
          say('**It joins your accounts.** The same number is in your bank, your shops and your networks, and it lasts for years.', '**Une tus cuentas.** El mismo número está en tu banco, tus tiendas y tus redes, y dura años.'),
          say('**Somebody else can take it.** Whoever convinces your operator to move your line to another card receives your codes.', '**Te lo pueden quitar.** Quien convence a tu operador de pasar tu línea a otra tarjeta recibe tus códigos.'),
        ] },
      ] },
      { id: 'apps', title: say('What each app asks for', 'Qué pide cada app'), blocks: [{ t: 'topic', topic: 'signup' }] },
      { id: 'how', title: say('How to open one in Ledger Chat', 'Cómo abrir una en Ledger Chat'), blocks: [
        { t: 'steps', items: [
          { title: say('Open the chat', 'Abre el chat'), text: say('Go to [ledgerchat.org/chat](/chat) in the browser you already use, on a phone or a computer.', 'Entra en [ledgerchat.org/chat](/chat) con el navegador que ya usas, en un teléfono o un ordenador.') },
          { title: say('Confirm with your face, your finger or your PIN', 'Confirma con tu cara, tu dedo o tu PIN'), text: say('The device creates a passkey. That is the account: no form, no code by SMS.', 'El dispositivo crea una llave de acceso. Esa es la cuenta: sin formulario y sin código por SMS.') },
          { title: say('Tell somebody where you are', 'Dile a alguien dónde estás'), text: say('Send your link, show your code or choose an @username. Only whoever knows the exact name finds you.', 'Envía tu enlace, enseña tu código o elige un @nombre. Solo te encuentra quien sabe el nombre exacto.') },
        ] },
      ] },
      { id: 'lose', title: say('What the number was good for, and what replaces it', 'Para qué servía el número y qué lo sustituye'), blocks: [
        { t: 'p', text: say('A number does one thing well: if you lose the phone, the operator gives you the line back and with it your account. Without a number that is your job, in any of these apps.',
          'Un número hace bien una cosa: si pierdes el teléfono, el operador te devuelve la línea y, con ella, la cuenta. Sin número eso es cosa tuya, en cualquiera de estas apps.') },
        { t: 'ul', items: [
          say('Keep the passkey in a manager that copies it: iCloud Keychain or Google Password Manager do it by themselves.', 'Guarda la llave en un gestor que la copie: el Llavero de iCloud o el Gestor de contraseñas de Google lo hacen solos.'),
          say('Link a second device while you still have the first.', 'Vincula un segundo dispositivo mientras tienes el primero.'),
          say('Save an encrypted backup of your chats, and its password somewhere else.', 'Guarda una copia cifrada de tus chats, y su contraseña en otro sitio.'),
        ] },
        { t: 'p', text: say('If you lose every device and the passkey, nobody can open that account again, us included.', 'Si pierdes todos los dispositivos y la llave, nadie puede volver a abrir esa cuenta, tampoco nosotros.') },
      ] },
    ],
    notFor: { title: say('When an app with a number suits you better', 'Cuándo te conviene más una app con número'), items: [
      say('You want your contacts to appear by themselves. Without a number, each one has to be invited.', 'Quieres que tus contactos aparezcan solos. Sin número, hay que invitar a cada uno.'),
      say('You change or lose devices often and do not keep copies.', 'Cambias o pierdes dispositivos a menudo y no guardas copias.'),
      say('It is for somebody who will not know what to do if the account is lost.', 'Es para alguien que no sabrá qué hacer si se pierde la cuenta.'),
    ] },
    faq: [
      { q: say('Does it ask for an email address?', '¿Pide un correo?'), a: say('No. Ledger Chat asks for no phone number, no email and no password.', 'No. Ledger Chat no pide teléfono, correo ni contraseña.') },
      { q: say('Does no number mean that nobody knows who I am?', '¿Sin número nadie sabe quién soy?'), a: say('No. Our server sees your IP address, like any site, and keeps your username and your contact list. [Everything it sees](/guides/what-a-messenger-can-see).', 'No. Nuestro servidor ve tu dirección IP, como cualquier web, y guarda tu nombre de usuario y tu lista de contactos. [Todo lo que ve](/guides/what-a-messenger-can-see).') },
      { q: say('Can I have two accounts?', '¿Puedo tener dos cuentas?'), a: say('To chat, yes: each passkey opens one. The verified seal is for one account per person.', 'Para chatear, sí: cada llave abre una. El sello de verificado es para una cuenta por persona.') },
      { q: say('Is it free?', '¿Es gratis?'), a: say('Yes: opening the account, chatting, calling and sending files.', 'Sí: abrir la cuenta, chatear, llamar y enviar archivos.') },
    ],
    related: ['/compare', '/guides/encrypted-chat-in-the-browser', '/compare/signal', '/compare/whatsapp'],
  },
  {
    path: '/guides/encrypted-chat-in-the-browser', updated: UPDATED,
    title: say('Encrypted chat in the browser, no install', 'Chat cifrado en el navegador, sin instalar nada'),
    description: say(
      'How a chat encrypted end to end works inside a web page, which apps have one, and the honest weak points of the browser, with what to do about each.',
      'Cómo funciona un chat cifrado de extremo a extremo dentro de una página web, qué apps lo tienen y los puntos débiles del navegador, con qué hacer ante cada uno.'),
    h1: say('Encrypted chat in the browser', 'Chat cifrado en el navegador'),
    answer: [
      say('Yes, a chat in a web page can be encrypted end to end: the page itself encrypts each message before it leaves your device. **Ledger Chat works like that**, in Safari, Chrome, Edge and Firefox, and the account is made there too.',
        'Sí, un chat en una página web puede ir cifrado de extremo a extremo: la propia página cifra cada mensaje antes de que salga de tu dispositivo. **Ledger Chat funciona así**, en Safari, Chrome, Edge y Firefox, y la cuenta también se crea ahí.'),
      say('The browser has two weak points that an app from a store has less: you trust the site each time that it sends its code, and what is stored in it is protected by the lock of your device. Both are explained below.',
        'El navegador tiene dos puntos débiles que una app de una tienda tiene menos: confías en la web cada vez que te manda su código, y lo que guarda lo protege el bloqueo de tu dispositivo. Los dos se explican más abajo.'),
    ],
    sections: [
      { id: 'apps', title: say('Which ones open in a browser', 'Cuáles se abren en el navegador'), blocks: [
        { t: 'topic', topic: 'browser' },
        { t: 'p', text: say('Opening in a browser and being encrypted are two different things: Telegram and Discord open there, and their groups are not encrypted end to end.',
          'Abrirse en el navegador y estar cifrado son cosas distintas: Telegram y Discord se abren ahí, y sus grupos no van cifrados de extremo a extremo.') },
      ] },
      { id: 'how', title: say('What happens when you press send', 'Qué pasa cuando pulsas enviar'), blocks: [
        { t: 'steps', items: [
          { title: say('Your page closes the message', 'Tu página cierra el mensaje'), text: say('With MLS, the IETF standard for groups (RFC 9420), and keys that were made on your device.', 'Con MLS, el estándar del IETF para grupos (RFC 9420), y claves creadas en tu dispositivo.') },
          { title: say('The network carries it closed', 'La red lo lleva cerrado'), text: say('It knows that something passes and when, and not what it says.', 'Sabe que pasa algo y cuándo, pero no qué dice.') },
          { title: say('The other person’s page opens it', 'La página de la otra persona lo abre'), text: say('With a key that only their devices have. You can both compare a safety number to know that nobody is in between.', 'Con una clave que solo tienen sus dispositivos. Los dos podéis comparar un número de seguridad para saber que no hay nadie en medio.') },
        ] },
      ] },
      { id: 'code', title: say('First weak point: the code comes from the site', 'Primer punto débil: el código viene de la web'), blocks: [
        { t: 'p', text: say('A page downloads its program again whenever it changes. A site that wanted to, or whose server was taken, could serve a different one to one person. Nobody who offers a web chat can honestly tell you that this is impossible.',
          'Una página vuelve a descargar su programa cada vez que cambia. Una web que quisiera, o a la que le tomaran el servidor, podría servirle otro distinto a una persona. Nadie que ofrezca un chat en la web puede decirte honestamente que eso es imposible.') },
        { t: 'p', text: say('What we do: all the code is [open](https://github.com/ledgerchatapp/Ledger-Chat), each version is built in public, and the page says which version it is. What it does not solve: you still trust that the page you receive is that one. If somebody powerful is after you, use a signed app such as Signal.',
          'Lo que hacemos: todo el código está [abierto](https://github.com/ledgerchatapp/Ledger-Chat), cada versión se construye a la vista y la página dice qué versión es. Lo que eso no resuelve: sigues confiando en que la página que recibes es esa. Si alguien poderoso va a por ti, usa una app firmada, como Signal.') },
      ] },
      { id: 'local', title: say('Second weak point: what stays on the device', 'Segundo punto débil: lo que se queda en el dispositivo'), blocks: [
        { t: 'p', text: say('The browser keeps your history without encrypting it again. Whoever uses your unlocked computer with your profile can read it. That is why it matters more here than in an app:',
          'El navegador guarda tu historial sin volver a cifrarlo. Quien use tu ordenador desbloqueado con tu perfil puede leerlo. Por eso aquí importa más que en una app:') },
        { t: 'ul', items: [
          say('Lock the device, and turn on the lock of Ledger Chat with a PIN or a passkey.', 'Bloquea el dispositivo, y activa el bloqueo de Ledger Chat con un PIN o una llave de acceso.'),
          say('Do not open your account on a computer that is not yours. If you did, remove that device from the list on your phone.', 'No abras tu cuenta en un ordenador que no es tuyo. Si lo hiciste, quita ese dispositivo de la lista desde tu teléfono.'),
          say('Cleaning the data of the browser erases the history that is there. Save an encrypted backup first.', 'Borrar los datos del navegador borra el historial que hay en él. Guarda antes una copia cifrada.'),
        ] },
      ] },
      { id: 'home', title: say('Put it on your home screen', 'Ponlo en la pantalla de inicio'), blocks: [
        { t: 'p', text: say('On a phone, open the menu of the browser and choose Add to Home Screen. It opens like an app, without the address bar, and on iPhone it is what lets it notify you.',
          'En el teléfono, abre el menú del navegador y elige Añadir a pantalla de inicio. Se abre como una app, sin la barra de direcciones, y en el iPhone es lo que le permite avisarte.') },
      ] },
    ],
    notFor: { title: say('When an app from a store is better', 'Cuándo es mejor una app de una tienda'), items: [
      say('Your safety depends on the chat.', 'Tu seguridad depende del chat.'),
      say('You share the computer and its user with other people.', 'Compartes el ordenador y su usuario con otras personas.'),
      say('You need it to work for days without a connection.', 'Necesitas que funcione días sin conexión.'),
    ] },
    faq: [
      { q: say('Does the browser have to stay open?', '¿Tiene que quedarse abierto el navegador?'), a: say('No. Messages wait on the network and arrive when you come back, and you can turn on notifications.', 'No. Los mensajes esperan en la red y llegan cuando vuelves, y puedes activar los avisos.') },
      { q: say('Does it work at work, where I cannot install anything?', '¿Funciona en el trabajo, donde no puedo instalar nada?'), a: say('Yes, if the network lets the page open. Think of whose computer it is: the company can see its own screens.', 'Sí, si la red deja abrir la página. Piensa de quién es el ordenador: la empresa puede ver sus propias pantallas.') },
      { q: say('Do private windows work?', '¿Funciona en una ventana privada?'), a: say('It is not a good idea: closing it forgets everything, your history too, and some browsers do not let a page keep messages there at all.', 'No es buena idea: al cerrarla se olvida todo, también tu historial, y algunos navegadores ni siquiera dejan que una página guarde mensajes ahí.') },
    ],
    related: ['/compare', '/guides/what-a-messenger-can-see', '/guides/private-messenger-without-phone-number', '/compare/signal'],
  },
  {
    path: '/guides/send-large-files-encrypted', updated: UPDATED,
    title: say('Send large files encrypted, up to 32 GB', 'Enviar archivos grandes cifrados, hasta 32 GB'),
    description: say(
      'The largest file each messenger lets you send, how long 1, 10 or 32 GB takes on your connection, and how to send it encrypted end to end from a browser.',
      'El archivo más grande que deja enviar cada app, cuánto tardan 1, 10 o 32 GB con tu conexión y cómo enviarlo cifrado de extremo a extremo desde el navegador.'),
    h1: say('Send large files encrypted', 'Enviar archivos grandes cifrados'),
    answer: [
      say('In Ledger Chat you can send a file of **up to 32 GB**, encrypted on your device before anything uploads, from the browser and for free. The other person opens it in the same chat.',
        'En Ledger Chat puedes enviar un archivo de **hasta 32 GB**, cifrado en tu dispositivo antes de subir nada, desde el navegador y gratis. La otra persona lo abre en el mismo chat.'),
      say('Other messengers stop at 10 MB, 20 MB, 100 MB, 1 GB, 2 GB or 4 GB. Here is each limit, and how long yours will take.',
        'Otras apps se quedan en 10 MB, 20 MB, 100 MB, 1 GB, 2 GB o 4 GB. Aquí está cada límite y lo que tardará el tuyo.'),
    ],
    sections: [
      { id: 'limits', title: say('The limit of each app', 'El límite de cada app'), blocks: [
        { t: 'topic', topic: 'files' },
        { t: 'p', text: say('Size is half of the question. In Telegram and in Discord the file is not encrypted end to end in ordinary chats, so whoever runs the service has it.',
          'El tamaño es la mitad de la pregunta. En Telegram y en Discord el archivo no va cifrado de extremo a extremo en los chats normales, así que quien lleva el servicio lo tiene.') },
      ] },
      { id: 'time', title: say('How long it takes', 'Cuánto tarda'), blocks: [
        { t: 'p', text: say('What counts is the speed at which your connection **uploads**, which at home is usually lower than the one in the advertisement. These are the best cases, with the connection for you alone:',
          'Lo que cuenta es la velocidad de **subida** de tu conexión, que en casa suele ser menor que la del anuncio. Estos son los mejores casos, con la conexión para ti solo:') },
        { t: 'table', head: [say('File', 'Archivo'), say('Upload at 20 Mbps', 'Subida a 20 Mbps'), say('At 100 Mbps', 'A 100 Mbps'), say('At 600 Mbps', 'A 600 Mbps')], rows: [
          [say('1 GB', '1 GB'), say('7 minutes', '7 minutos'), say('1 minute and 20 seconds', '1 minuto y 20 segundos'), say('13 seconds', '13 segundos')],
          [say('10 GB', '10 GB'), say('1 hour and 7 minutes', '1 hora y 7 minutos'), say('13 minutes', '13 minutos'), say('2 minutes and 13 seconds', '2 minutos y 13 segundos')],
          [say('32 GB', '32 GB'), say('3 hours and 33 minutes', '3 horas y 33 minutos'), say('43 minutes', '43 minutos'), say('7 minutes', '7 minutos')],
        ] },
      ] },
      { id: 'how', title: say('How to do it without trouble', 'Cómo hacerlo sin sobresaltos'), blocks: [
        { t: 'steps', items: [
          { title: say('Send it from a computer', 'Envíalo desde un ordenador'), text: say('Plugged in, and with the page open until it ends. A phone that goes to sleep stops the upload.', 'Enchufado, y con la página abierta hasta que termine. Un teléfono que se duerme para la subida.') },
          { title: say('Receive it in Chrome or Edge', 'Recíbelo en Chrome o Edge'), text: say('On a computer they write it straight to the disk while it arrives. Other browsers hold it in memory until the end, so with several GB they can run out of it.', 'En un ordenador lo escriben directamente en el disco mientras llega. Los demás navegadores lo guardan en la memoria hasta el final, así que con varios GB se pueden quedar sin ella.') },
          { title: say('Download it soon', 'Descárgalo pronto'), text: say('The copy on our server is there to deliver it, not to store it. The chat is not a backup.', 'La copia de nuestro servidor está para entregarlo, no para guardarlo. El chat no es una copia de seguridad.') },
        ] },
      ] },
      { id: 'pieces', title: say('What our server receives', 'Qué recibe nuestro servidor'), blocks: [
        { t: 'p', text: say('Pieces of 16 MiB, each one closed on your device. It knows how many there are and how large they are, and has no key to open them: the key travels inside the encrypted message. If one piece does not match, the download stops and nothing half done is given to you as the file.',
          'Piezas de 16 MiB, cada una cerrada en tu dispositivo. Sabe cuántas hay y cuánto ocupan, y no tiene clave para abrirlas: la clave viaja dentro del mensaje cifrado. Si una pieza no coincide, la descarga se para y no se te da nada a medias como si fuera el archivo.') },
      ] },
    ],
    notFor: { title: say('When something else is better', 'Cuándo es mejor otra cosa'), items: [
      say('More than 32 GB, or many files every day: a disk by courier is faster.', 'Más de 32 GB, o muchos archivos cada día: un disco por mensajero es más rápido.'),
      say('A link for people who have no account: use a transfer service, and close the file with a password first.', 'Un enlace para gente sin cuenta: usa un servicio de transferencia, y antes cierra el archivo con una contraseña.'),
      say('A folder that several people edit: that is a shared drive.', 'Una carpeta que editan varias personas: eso es un disco compartido.'),
    ] },
    faq: [
      { q: say('Does it reduce the quality of a video?', '¿Baja la calidad de un vídeo?'), a: say('Not if you send it as a file: it arrives byte by byte as it left.', 'No, si lo envías como archivo: llega byte a byte como salió.') },
      { q: say('Can the other person receive it on a phone?', '¿Puede recibirlo la otra persona en un teléfono?'), a: say('Yes for ordinary sizes. For several GB, a computer with Chrome or Edge.', 'Sí, con tamaños normales. Para varios GB, un ordenador con Chrome o Edge.') },
      { q: say('What does it cost?', '¿Qué cuesta?'), a: say('Nothing.', 'Nada.') },
    ],
    related: ['/compare', '/compare/discord', '/compare/whatsapp', '/guides/encrypted-chat-in-the-browser'],
  },
  {
    path: '/guides/what-a-messenger-can-see', updated: UPDATED,
    title: say('What can a messenger see about you?', '¿Qué puede ver de ti una app de mensajería?'),
    description: say(
      'Encrypted does not mean that it knows nothing. What stays hidden, what does not, eight questions for any app, and the complete list of what our own server sees.',
      'Cifrado no significa que no sepa nada. Qué queda oculto y qué no, ocho preguntas para cualquier app y la lista completa de lo que ve nuestro propio servidor.'),
    h1: say('What a messenger can see about you', 'Lo que una app de mensajería puede ver de ti'),
    answer: [
      say('**End-to-end encryption hides what you say. It does not hide that you say it.** The service can still learn who you talk to, when, how often and from which network, unless it is built not to keep it.',
        '**El cifrado de extremo a extremo esconde lo que dices. No esconde que lo dices.** El servicio todavía puede saber con quién hablas, cuándo, cada cuánto y desde qué red, salvo que esté hecho para no guardarlo.'),
      say('So the useful question is not whether an app is encrypted, but what it keeps besides. Below is our own list, with the uncomfortable part included.',
        'Así que la pregunta útil no es si una app está cifrada, sino qué guarda además. Abajo está nuestra propia lista, con la parte incómoda incluida.'),
    ],
    sections: [
      { id: 'two', title: say('The letter and the envelope', 'La carta y el sobre'), blocks: [
        { t: 'table', head: [say('The letter: hidden by the encryption', 'La carta: la esconde el cifrado'), say('The envelope: depends on each app', 'El sobre: depende de cada app')], rows: [
          [say('What you write', 'Lo que escribes'), say('Who you write to', 'A quién escribes')],
          [say('Your photos and voice notes', 'Tus fotos y notas de voz'), say('At what time, and how often', 'A qué hora, y cada cuánto')],
          [say('What is said in a call', 'Lo que se dice en una llamada'), say('Your IP address, which gives your city or your operator', 'Tu dirección IP, que indica tu ciudad o tu operador')],
          [say('The files you send', 'Los archivos que envías'), say('Your address book, if you gave it', 'Tu agenda, si se la diste')],
        ] },
      ] },
      { id: 'ours', title: say('What the server of Ledger Chat sees', 'Qué ve el servidor de Ledger Chat'), blocks: [
        { t: 'p', text: say('This is the list that the app shows in Settings, under Who sees what. It comes from the same file of the code, so one cannot say something and the other something else.',
          'Es la lista que enseña la app en Ajustes, en Quién ve qué. Sale del mismo archivo del código, así que no pueden decir cosas distintas.') },
        { t: 'sees' },
        { t: 'p', text: say('Signal keeps much less: [it has shown](https://signal.org/bigbrother) that it can only give the day an account was made and the day it last connected. We take it as a measure of what is left for us to do.',
          'Signal guarda mucho menos: [ha demostrado](https://signal.org/bigbrother) que solo puede dar el día en que se creó una cuenta y el último en que se conectó. Lo tomamos como medida de lo que nos queda por hacer.') },
      ] },
      { id: 'ask', title: say('Eight questions for any app', 'Ocho preguntas para cualquier app'), blocks: [
        { t: 'steps', items: [
          { title: say('Is it encrypted without turning anything on?', '¿Está cifrada sin activar nada?'), text: say('If you have to look for it in a menu, most of your chats are not.', 'Si hay que buscarlo en un menú, la mayoría de tus chats no lo están.') },
          { title: say('Groups too?', '¿Los grupos también?'), text: say('In several apps only chats between two people are.', 'En varias apps solo lo están los chats entre dos.') },
          { title: say('And the backup?', '¿Y la copia de seguridad?'), text: say('A copy in the cloud without encryption undoes the rest.', 'Una copia en la nube sin cifrar deshace todo lo demás.') },
          { title: say('What does it ask for to open the account?', '¿Qué pide para abrir la cuenta?'), text: say('A phone number has your name behind it. [Which apps do without it](/guides/private-messenger-without-phone-number).', 'Detrás de un teléfono está tu nombre. [Qué apps no lo piden](/guides/private-messenger-without-phone-number).') },
          { title: say('Does it want your address book?', '¿Quiere tu agenda?'), text: say('Then it also learns of people who never opened an account.', 'Entonces también sabe de gente que nunca abrió una cuenta.') },
          { title: say('Does it write down what it keeps, and for how long?', '¿Escribe qué guarda, y cuánto tiempo?'), text: say('“We value your privacy” is not an answer. A list is.', '«Valoramos tu privacidad» no es una respuesta. Una lista, sí.') },
          { title: say('Has somebody from outside checked it?', '¿Lo ha comprobado alguien de fuera?'), text: say('In our case, not yet. Ask for the report, the date and what it covered.', 'En nuestro caso, todavía no. Pide el informe, la fecha y qué revisó.') },
          { title: say('How does it earn money?', '¿Cómo gana dinero?'), text: say('If nobody can tell you, the envelope may be the answer.', 'Si nadie sabe decírtelo, puede que la respuesta sea el sobre.') },
        ] },
      ] },
      { id: 'do', title: say('Three things you can do today', 'Tres cosas que puedes hacer hoy'), blocks: [
        { t: 'ul', items: [
          say('Look at whether the backup of your current messenger is encrypted, and turn it on.', 'Mira si la copia de tu app actual está cifrada, y actívalo.'),
          say('Take away its permission to read your address book, if you already have there everyone you talk to.', 'Quítale el permiso para leer tu agenda, si ya tienes ahí a todos con los que hablas.'),
          say('Remove the devices that you no longer use from the list of linked ones.', 'Quita de la lista de dispositivos vinculados los que ya no usas.'),
        ] },
      ] },
    ],
    notFor: { title: say('When this is not enough', 'Cuándo esto no basta'), items: [
      say('If somebody has your unlocked phone, no encryption hides what is on the screen.', 'Si alguien tiene tu teléfono desbloqueado, ningún cifrado esconde lo que hay en la pantalla.'),
      say('If the other person takes a picture of the chat, it is no longer private.', 'Si la otra persona hace una captura del chat, deja de ser privado.'),
      say('If a state or a company is after you in particular, ask for help from people who do this every day, such as the [EFF guide](https://ssd.eff.org/).', 'Si un estado o una empresa va a por ti en concreto, pide ayuda a quien se dedica a esto, como la [guía de la EFF](https://ssd.eff.org/).'),
    ] },
    faq: [
      { q: say('Can the police read my encrypted messages?', '¿Puede la policía leer mis mensajes cifrados?'), a: say('Not by asking the service, if it does not have the key. Yes on a phone that they can open. This is not legal advice.', 'No pidiéndoselos al servicio, si este no tiene la clave. Sí en un teléfono que puedan abrir. Esto no es asesoramiento legal.') },
      { q: say('What is metadata?', '¿Qué son los metadatos?'), a: say('Everything about a message except its text: who, to whom, when, from where and how large.', 'Todo lo de un mensaje menos su texto: quién, a quién, cuándo, desde dónde y cuánto ocupa.') },
      { q: say('Does Ledger Chat have advertising?', '¿Ledger Chat tiene publicidad?'), a: say('No, and no trackers of other companies either. [What we store, table by table](/docs/data-inventory).', 'No, y tampoco rastreadores de otras empresas. [Lo que guardamos, tabla a tabla](/docs/data-inventory).') },
    ],
    related: ['/compare', '/compare/signal', '/guides/encrypted-chat-in-the-browser', '/guides/private-messenger-without-phone-number'],
  },
  {
    path: '/guides/move-a-group-to-a-private-app', updated: UPDATED,
    title: say('How to move a group to a private app', 'Cómo pasar un grupo a una app privada'),
    description: say(
      'Choosing the app is the easy part. A plan in five steps to move a WhatsApp, Telegram or Discord group, with the message to send to your people.',
      'Elegir la app es lo fácil. Un plan en cinco pasos para mudar un grupo de WhatsApp, Telegram o Discord, con el mensaje para enviar a tu gente.'),
    h1: say('How to move a group without losing half of it', 'Cómo mudar un grupo sin perder a la mitad'),
    answer: [
      say('**Move one conversation, not the whole group.** Choose the one that most deserves to be private, bring the two or three people who write the most, live in both places for two weeks, and set a date.',
        '**Muda una conversación, no el grupo entero.** Elige la que más merece ser privada, trae a las dos o tres personas que más escriben, vive en los dos sitios dos semanas y pon una fecha.'),
      say('It works with any app: Signal, Session, Ledger Chat. At the end you have how it is done in ours.',
        'Sirve con cualquier app: Signal, Session, Ledger Chat. Al final tienes cómo se hace en la nuestra.'),
    ],
    sections: [
      { id: 'plan', title: say('The plan', 'El plan'), blocks: [
        { t: 'steps', items: [
          { title: say('Choose the reason, and say it in a sentence', 'Elige el motivo y dilo en una frase'), text: say('“Here we send the photos of the children” convinces. “They spy on us” starts an argument.', '«Aquí mandamos las fotos de los niños» convence. «Nos espían» abre una discusión.') },
          { title: say('Talk first to whoever writes the most', 'Habla antes con quien más escribe'), text: say('A group is where its three most active people are. If they are inside before you announce it, the rest arrive to a place with life.', 'Un grupo está donde están sus tres personas más activas. Si ya están dentro cuando lo anuncies, los demás llegan a un sitio con vida.') },
          { title: say('Ask for one gesture, not for an installation', 'Pide un gesto, no una instalación'), text: say('A link that opens and works takes away most of the excuses. Try it yourself before, on a phone that is not yours.', 'Un enlace que se abre y funciona quita casi todas las excusas. Pruébalo antes tú, en un teléfono que no sea el tuyo.') },
          { title: say('Two weeks in both places', 'Dos semanas en los dos sitios'), text: say('What matters is published only in the new one, and in the old one you say so. Do not copy what other people said there: ask them first.', 'Lo importante se publica solo en el nuevo, y en el viejo se avisa. No copies allí lo que dijeron otras personas: pídeselo antes.') },
          { title: say('Set a date and keep the old one open', 'Pon una fecha y deja abierto el viejo'), text: say('Do not delete it: leave it for whoever did not move, with the link pinned.', 'No lo borres: déjalo para quien no se mudó, con el enlace fijado.') },
        ] },
      ] },
      { id: 'message', title: say('The message, ready to send', 'El mensaje, listo para enviar'), blocks: [
        { t: 'quote', text: say('I have opened a place for [the photos / the trip / the team] where only we can read it. It opens with this link, in the browser, and it does not ask for your phone number: [link]. This group stays open. I will put the important things there from Monday.',
          'He abierto un sitio para [las fotos / el viaje / el equipo] donde solo podemos leerlo nosotros. Se abre con este enlace, en el navegador, y no pide tu teléfono: [enlace]. Este grupo sigue abierto. Desde el lunes pondré allí lo importante.') },
      ] },
      { id: 'here', title: say('In Ledger Chat', 'En Ledger Chat'), blocks: [
        { t: 'steps', items: [
          { title: say('For a few people, a private group', 'Para pocos, un grupo privado'), text: say('It has calls with voice, video and screen from a computer.', 'Tiene llamadas de voz y vídeo, y se comparte la pantalla desde un ordenador.') },
          { title: say('For more, a private community', 'Para más, una comunidad privada'), text: say('With channels, roles, announcements and polls. It has no calls inside. Choose Private when you create it: a public one cannot be made private later.', 'Con canales, roles, anuncios y encuestas. No tiene llamadas dentro. Elige Privada al crearla: una pública no se puede hacer privada después.') },
          { title: say('Copy the invitation link', 'Copia el enlace de invitación'), text: say('It says what it is before asking for anything. You can cancel it whenever you want, or approve each person by hand.', 'Dice qué es antes de pedir nada. Puedes anularlo cuando quieras, o aprobar a cada persona a mano.') },
          { title: say('Leave a second administrator', 'Deja a un segundo administrador'), text: say('If you lose your devices, somebody else can go on.', 'Si pierdes tus dispositivos, otra persona puede seguir.') },
        ] },
      ] },
    ],
    notFor: { title: say('When not to move', 'Cuándo no mudarse'), items: [
      say('The group is public, or half of it does not know each other: there is little to protect.', 'El grupo es público, o la mitad no se conoce: hay poco que proteger.'),
      say('Somebody would be left out who needs to be there: the grandmother, the neighbour who only has WhatsApp.', 'Se quedaría fuera alguien que tiene que estar: la abuela, el vecino que solo tiene WhatsApp.'),
      say('You are the only one who wants to. Begin with one person.', 'Eres la única persona que quiere. Empieza con una sola.'),
    ] },
    faq: [
      { q: say('Can I bring the old messages?', '¿Puedo traer los mensajes antiguos?'), a: say('Not to Ledger Chat. Export the chat and keep the file, if everybody agrees.', 'A Ledger Chat, no. Exporta el chat y guarda el archivo, si todos están de acuerdo.') },
      { q: say('Does everybody need an account?', '¿Todo el mundo necesita una cuenta?'), a: say('Yes, and it takes a face or a finger: no phone number, no email.', 'Sí, y se abre con la cara o el dedo: sin teléfono y sin correo.') },
      { q: say('Which app is best for my group?', '¿Qué app es mejor para mi grupo?'), a: say('It depends on what matters to you. [Mark it here](/compare) and you will see which ones do it.', 'Depende de lo que te importe. [Márcalo aquí](/compare) y verás cuáles lo cumplen.') },
    ],
    related: ['/compare/whatsapp', '/compare/telegram', '/compare/discord', '/compare'],
  },
];
