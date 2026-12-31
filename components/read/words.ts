import { say } from '@/lib/seo/pages/types';

/** The words of the frame of these pages, in their two languages. */
export const W = {
  home: say('Home', 'Inicio'),
  compare: say('Compare messengers', 'Comparar mensajerías'),
  guides: say('Guides', 'Guías'),
  open: say('Open Ledger Chat', 'Abrir Ledger Chat'),
  free: say('Free, in the browser, with no phone number.', 'Gratis, en el navegador, sin número de teléfono.'),
  between: say('Each fact was read in its source between {from} and {date}.', 'Cada dato se leyó en su fuente entre el {from} y el {date}.'),
  on: say('Checked on {date}.', 'Comprobado el {date}.'),
  checked: say('Written by Ledger Chat, which is one of the apps that it talks about. Is something wrong? [Write to us](mailto:help@ledgerchat.org) and we will correct it.', 'Lo escribe Ledger Chat, que es una de las apps de las que habla. ¿Hay algo mal? [Escríbenos](mailto:help@ledgerchat.org) y lo corregimos.'),
  side: say('Side by side', 'Lado a lado'),
  behind: say('Where Ledger Chat is behind', 'En qué va por detrás Ledger Chat'),
  questions: say('Questions', 'Preguntas'),
  more: say('Keep reading', 'Sigue leyendo'),
  source: say('Source', 'Fuente'),
  readOn: say('read on', 'leída el'),
  app: say('App', 'App'),
  what: say('What', 'Qué'),
  cannot: say('It cannot read', 'No puede leer'),
  can: say('It can read, or keeps', 'Puede leer, o guarda'),
  yes: say('Yes', 'Sí'), partly: say('Partly', 'En parte'), no: say('No', 'No'),
  closing: say('Try it with one person.', 'Pruébalo con una persona.'),
  closingBody: say('Open an account with your face or your finger, with no phone number and no email, and send them the link.', 'Abre una cuenta con tu cara o tu dedo, sin teléfono y sin correo, y envíale el enlace.'),
} as const;
