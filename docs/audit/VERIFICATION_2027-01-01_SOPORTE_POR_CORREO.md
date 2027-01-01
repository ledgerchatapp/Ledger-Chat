# Un correo a help@ es un ticket, y un ticket llega al teléfono (1 de enero de 2027)

Pedido por el operador. Los tickets de la app existían, pero nadie se enteraba de uno: el aviso solo salía hacia un webhook que no está puesto. Y un correo a help@ledgerchat.org se quedaba en el buzón de Resend, sin respuesta ni ticket.

## Qué cambia

- `POST /api/webhooks/resend`: comprueba la firma, pide el correo a Resend y crea el ticket (`lib/support/by-email.ts`).
- Cada ticket avisa al operador por dos caminos a la vez (`lib/support/alert.ts`): una notificación de Ledger Chat y un correo a help@ledgerchat.org. Con Twilio, un SMS en lugar del correo (`lib/ops/sms.ts`); el operador decidió no usarlo de momento.
- Las notificaciones llegan a un dispositivo del operador desde el 30-12-2026: lo dice el registro de producción (`ops alert`, `told: push`).
- Quien escribe recibe al instante una carta de la marca en su idioma, con su referencia. Lo que el operador contesta en `/operator` sale desde help@ en la misma conversación.
- Tres columnas vacías en `SupportTicket` y una tabla nueva, `SupportInbound`. Solo añade: se puede volver a la versión anterior.

Apagado hasta que el operador ponga las variables. Cómo: `docs/ops/support.md`.

## Lo que se decidió, y por qué

| Riesgo | Regla |
|---|---|
| Dos robots que se contestan sin fin | Lo que manda una máquina no abre ticket ni recibe respuesta. Nuestra carta se declara automática |
| Una dirección falsificada: le escribiríamos a quien no nos ha escrito | Sin SPF, DKIM o DMARC válidos hay ticket, con una nota, y no hay carta |
| Alguien ve la referencia de otra persona | Una respuesta solo entra en el ticket si viene de la dirección que lo abrió |
| Una frase de recuperación en un correo | No se guarda ni se avisa con ella. Se le dice a la persona que la dé por descubierta |
| Resend avisa dos veces | El id del correo es clave única, en la misma transacción que el ticket |
| El aviso lo lee quien tenga el teléfono delante | Lleva referencia, tema y urgencia. Ni texto, ni correo, ni cuenta, ni enlace |
| Alguien abre tickets sin parar | Límites por dirección y por hora, en `docs/ops/support.md` |

## Pruebas

| Qué | Dónde |
|---|---|
| Del aviso de Resend al SMS y a la carta, con la firma y el SDK reales y la red hecha en la prueba | `test/unit/support/by-email.test.ts` |
| 3.000 correos al azar; los que buscan que tarde; las cinco lenguas | `test/unit/support/inbound.test.ts` |
| Twilio: qué se le pide, qué pasa cuando falla | `test/unit/ops/sms.test.ts` |
| Con Postgres de verdad: veinte avisos iguales a la vez, un ticket | `test/live/support-by-email.live.test.ts`, en «Access matrix» |
| La migración, dos veces seguidas sobre tablas con datos | En local, con PGlite |
| La carta a 320, 390 y 760 px, con las imágenes bloqueadas, en español y ruso | Capturas en Chromium |
| El filtro de máquinas, con tres correos reales del buzón: GitHub y una campaña no abren ticket; el de una persona, sí | A mano, el 1 de enero; sus formas están en `inbound.test.ts` |

Tres fallos propios que encontraron las pruebas, ya arreglados: Resend da una cabecera repetida como lista y no como texto, y un rebote podía pasar por una persona; la cita de un correo en español no se cortaba («escribió» acaba en tilde), y un HTML con miles de `<style>` sin cerrar tardaba segundos.

## No verificado

- Un correo y un SMS reales. Hacen falta las claves del operador.
- La carta en Gmail, Outlook y Apple Mail de verdad, y en modo oscuro.
- Los textos en alemán, ruso y chino, por alguien que los hable.
- El texto legal sobre Resend: propuesta en `docs/ops/support.md`, para el operador y su abogado (OD-8).
