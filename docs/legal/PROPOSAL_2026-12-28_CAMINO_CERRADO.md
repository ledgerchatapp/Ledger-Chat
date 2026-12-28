# Propuesta: los textos legales todavía hablan de un camino para mensajes que está cerrado (28-dic-2026)

> Propuesta para la asesoría y el operador (OD-8). `lib/docs/pages/legal.ts` no se ha tocado.

## Qué pasa

Hasta el 29 de octubre de 2026, si XMTP no podía entregar un mensaje, la app podía enviarlo por nuestro servidor, legible para
nosotros. Desde ese día `POST /api/chat/direct` y `POST /api/chat/queue` responden 410 y ninguna ruta escribe esas filas
(`git grep "directMessage.create\|pendingChatMessage.create" -- app lib` no devuelve nada). Las filas de antes pueden seguir en
la base de datos y se borran al borrar la cuenta de quien las envió o recibió (`lib/account/deletion.ts`). La cola de siete días
(`lib/ops/retention.ts`) hace tiempo que está vacía.

La documentación y la app ya lo dicen así. Faltan tres sitios de los textos legales:

| Dónde | Dice | Propuesta |
|---|---|---|
| `legal.ts`, privacidad, tabla de datos | «Messages sent through the fallback path» · «To deliver a message when XMTP delivery fails. These are readable by us and labelled in the chat.» · «Up to seven days in our cache, and in our database until deleted.» | «Messages sent through our server before 29 October 2026» · «Until that day, to deliver a message when XMTP delivery failed. Those messages are readable by us and labelled in the chat. No new message takes this path.» · «In our database until the account of either person is deleted.» |
| `legal.ts`, privacidad, borrado de la cuenta | «…the fallback messages we hold for you» | «…the messages of before 29 October 2026 that we hold for you» |
| `legal.ts`, moderación, qué podemos ver | «Messages sent through the fallback path» · «Yes, if a participant reports them.» | «Messages sent through our server before 29 October 2026» · «Yes, if a participant reports them.» |

## Lo que decide el operador

Si se conservan esas filas antiguas o se borran de una vez. Borrarlas dejaría sin ellas a quien no tenga copia en su dispositivo.
