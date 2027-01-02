# Soporte: del correo o la app a tu teléfono

Última comprobación: 1-1-2027, con pruebas automáticas (`test/unit/support/by-email.test.ts`). **Sin probar todavía con un correo y un SMS reales.**

## Qué pasa

| Llega | Ticket | Aviso al operador | Respuesta automática |
|---|---|---|---|
| Un ticket desde la app | Sí, como siempre | Sí | No: la app no pide el correo. Cuando respondes, recibe una notificación que abre su ticket, y si lo tiene abierto la respuesta aparece sola |
| Un correo a help@ledgerchat.org | Sí | Sí | Sí, en su idioma (es, en, de, ru, zh) |
| Un correo a security@ledgerchat.org | Sí, urgente | Sí | Sí. Hasta el 2-1-2027 se quedaba en el buzón de Resend y nadie lo sabía: era la dirección de `security.txt` |
| La contestación a uno de nuestros correos | Se une al suyo, si viene de la misma dirección | Sí | No |
| Un correo cuyo remitente no se puede probar (SPF, DKIM, DMARC) | Sí, con una nota que lo dice | Sí | No: puede ser una dirección falsificada |
| GitHub, Google, listas, otras respuestas automáticas | No. Se queda en el buzón de Resend | No | No |

Respondes en `/operator` → Tickets. Si el ticket vino por correo, tu respuesta sale desde help@ledgerchat.org. Si el correo no sale, no se guarda como enviado.

El aviso sale por dos caminos a la vez: una notificación de Ledger Chat y un correo a `OPS_ALERT_EMAIL`. Con Twilio puesto, el correo se cambia por un SMS. Lleva la referencia, el tema y la urgencia. Nunca el texto, el correo ni la cuenta de la persona. Al tocarlo se abre el panel, también con el chat abierto.

La notificación a quien abrió un ticket en la app (`lib/support/tell-person.ts`) dice «Ledger Chat answered you» y la referencia, nunca el texto, y espera un día a un teléfono apagado. Solo llega a quien tiene las notificaciones encendidas.

En un iPhone la notificación solo llega con Ledger Chat añadido a la pantalla de inicio y las notificaciones encendidas en Ajustes, con una cuenta de `OPS_ALERT_WALLETS`.

## Ponerlo en marcha

1. **Resend → Webhooks → Add Webhook.** Dirección `https://ledgerchat.org/api/webhooks/resend`, evento `email.received`. Copia el secreto (`whsec_…`).
2. **Resend → API Keys.** La clave de `RESEND_API_KEY` tiene que ser de acceso completo: una que solo envía no puede leer lo que llega.
3. **Twilio, solo si quieres SMS.** El 1-1-2027 el operador decidió no usarlo. Una cuenta de pago. No hace falta comprar un número: el SMS sale con un nombre. A un móvil rumano tiene que ser así, porque sus operadores no admiten un número extranjero ([página de Rumanía](https://www.twilio.com/en-us/guidelines/ro/sms), leída el 1-1-2027). Una cuenta de prueba no puede enviar con nombre. Comprueba en Messaging → Settings que «Alphanumeric Sender ID» está encendido.
4. **Railway → Variables:**

| Variable | Qué es |
|---|---|
| `RESEND_WEBHOOK_SECRET` | El secreto del paso 1 |
| `SUPPORT_ALERT_PHONE` | Para el SMS. Tu móvil, con el país: `+34600111222`. Solo aquí: el repositorio es público |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Para el SMS. Los de tu cuenta de Twilio |
| `TWILIO_FROM` | Para el SMS. `LedgerChat`. También vale un número de Twilio (`+…`) o un servicio de mensajes (`MG…`) |
| `OPS_ALERT_WALLETS` | Ya estaba: las cuentas que reciben la notificación |
| `OPS_ALERT_EMAIL` | Por decisión del operador, help@ledgerchat.org. Un aviso que llega ahí no abre otro ticket: viene de nuestro dominio. Recibe también los avisos de `alerts.md` |

5. **Prueba:** escribe a help@ledgerchat.org desde tu correo personal. Tienen que llegar el aviso y la respuesta.

Un SMS que no sale se cambia por el correo. Un fallo pasajero de Twilio se intenta otra vez.

Sin `RESEND_WEBHOOK_SECRET` el webhook está cerrado (503). Sin las de Twilio no hay SMS y lo demás funciona.

## Límites

- 5 tickets al día por dirección, 30 mensajes por hora, 60 respuestas automáticas por hora entre todas y, para el operador, 30 correos o 20 SMS por hora. Los urgentes cuentan aparte.
- Lo que pasa de un límite sigue en el buzón de Resend.
- Los archivos adjuntos no entran en el ticket: se ven en Resend.

## Si no llega

| Pasa | Mira |
|---|---|
| Ni ticket ni aviso | Resend → Webhooks: qué contestó. 401 es el secreto; 503, una variable que falta, la clave sin permiso de lectura o la base de datos |
| Hay ticket y no aviso | El registro: `support alert: no device took the notification` dice que ningún aparato tuyo la recogió, y `support alert reached nobody`, que no salió nada. Con Twilio, si dice que salió y no llega, mira Twilio → Monitor → Logs. En Rumanía, Telekom exige registrar el nombre antes |
| Hay ticket y no respuesta | El registro: `support: the automatic answer did not leave`, o la nota del ticket si el remitente no se pudo probar |

## Pendiente del operador (OD-8)

`lib/docs/pages/legal.ts` dice que Resend sirve para «applications to the private payments beta». Con esto también recibe los correos a help@ y envía su respuesta. Propuesta, para el operador y su abogado, sin aplicar:

> Resend: Delivering applications to the private payments beta to our inbox, if you send one, receiving what you write to help@ledgerchat.org and sending you our answer.

Un ticket que vino por correo guarda esa dirección y no está unido a ninguna cuenta: borrar la cuenta no lo borra. Hay que decidir cuánto tiempo se guarda.

## Las imágenes del correo

`public/brand/ledger-chat/mail/`: el logo (`ledger-chat-mark.svg`, a 132 px) y dos recortes de `cipher-ink.svg` a doble tamaño, con más luz. Viajan dentro del correo: abrirlo no pide nada a nuestro servidor.
