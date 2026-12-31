# Verificación, 31 de diciembre de 2026: el PIN de los chats, las llamadas con la app cerrada y la limpieza

Pedido por el operador ese día en el chat: «al activar el pin en un chat ya no se puede entrar», fallos al llamar con el teléfono apagado y sin la app abierta, y borrar las fotos y los archivos viejos que no se usan. Revisión interna. Sin transacciones, sin tocar claves ni derivación de cuentas, producción ni textos legales.

## El PIN de un chat

**Qué pasaba.** Desde el 11 de noviembre no se puede crear un PIN (`lib/auth/pin-lock.ts`), pero «Bloquear el chat con PIN» seguía ahí y no preguntaba si había uno. El chat se cerraba, pedía un PIN que no existía, y su interruptor estaba dentro. Además el bloqueo se copiaba a los demás dispositivos de la persona.

| Antes | Ahora |
|---|---|
| Se bloqueaba sin PIN | Primero pide el PIN, o deja crear uno escribiéndolo dos veces. Si el servidor no contesta, no bloquea y lo dice |
| Un chat cerrado así no se abría nunca | Al tocarlo se abre, se le quita el bloqueo y se explica |
| Un PIN equivocado decía «Vuelve a entrar: tu sesión ha terminado» | «PIN incorrecto. Intentos restantes: 4» |
| Un PIN olvidado no tenía salida: la pantalla decía que al volver a entrar se borraba, y nada lo borraba | «¿Has olvidado tu PIN?» lo quita con la llave de acceso de la cuenta. Una sesión sola, también una robada, sigue sin poder |
| Si la base de datos no contestaba, el servidor decía «no hay PIN»; al crear uno, un PIN que ya existía se podía sustituir sin saberlo | 503, y nada cambia |
| El PIN se guardaba también en la memoria del servidor: uno que no se llegó a escribir valía hasta el siguiente despliegue, y uno borrado se seguía pidiendo | Solo vale lo que está en la base de datos |
| Un chat bloqueado se abría sin PIN desde un aviso, un contacto, la pestaña de llamadas o «Vaciar chat» | Lo pide en todos los sitios |

## Las llamadas con la app cerrada

**Dos fallos, los dos en quién tiene el código para despertar el teléfono** (`docs/protocol/WAKE_SPEC.md`):

1. Solo se daba al escribir. Dos personas que solo se llaman no se lo daban nunca, y con la app cerrada no sonaba. Ahora se da también al llamar y al contestar.
2. Un móvil nuevo, o la web recién puesta en la pantalla de inicio de un iPhone, no lee lo de antes: no tenía el código de nadie y no podía hacer sonar a nadie hasta un mes después. Ahora, cuando alguien habla desde un dispositivo nuevo, se le vuelve a dar en segundos. En grupos, y si ese dispositivo tiene los avisos apagados, en una semana.

Una llamada de un chat bloqueado se ve y se contesta. El chat que abre detrás se cierra al colgar.

## La limpieza

719 archivos y 92 MB menos. `public/`, que viaja en cada despliegue, pasa de 126 a 37 MB. Cada uno se buscó por su nombre, por su nombre sin extensión y por las rutas que el código compone.

| Qué | Cuántos |
|---|---|
| `public/system-shots/logostoken/`: logotipos de otras monedas | 568 (68 MB) |
| Originales de las pegatinas (`stickers2`, `stickers3` y los `.png` sueltos). Las que se ofrecen y las de mensajes ya enviados siguen | 66 |
| `public/media/landing/`: vídeos y fotos de una portada anterior | 27 (15 MB) |
| Fotos y animaciones sueltas de `public/`, `lottie`, `brand/ledger-chat/iphone`, `globe`, `landing/aztec` y `landing/phones` | 52 |
| `app/globals-compiled.css` (lo hace el despliegue y ninguna página lo usa), restos de pruebas y tres imágenes de `docs/` y `scripts/` | 6 |

**No se ha borrado,** aunque lo parezca: los 362 fotogramas de `landing/duo`, los regalos y las pegatinas (el código compone sus nombres), las licencias, `archive/standalone-circuits` (hay pruebas que lo exigen) y los informes de `docs/`. Todo lo borrado sigue en el historial de git.

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| Lo que había antes | La suite entera sobre `f4e4e62` | 9.327 pasan; 9 ficheros necesitan el motor de Prisma, que aquí no se puede descargar |
| Con los cambios | La suite entera otra vez, con el cliente de Prisma generado sin su motor | 9.434 pasan, ninguna falla y 144 se saltan (piden base de datos o red) |
| El PIN en pantalla | `test/unit/chat/chat-lock.dom.test.ts` (14), y capturas a 390 px en español | Pasa |
| El PIN en el servidor, y ocho intentos de quitarlo sin ser el dueño | `test/unit/auth/pin-server.test.ts` (8). Lo básico también contra un Postgres 16 de verdad | Pasa |
| Un teléfono nuevo | `test/unit/push/wake/wake.dom.test.ts`, con el relé de verdad | Pasa |
| Una llamada con la app cerrada: suena, se responde, se rechaza y se calla | `scripts/ui/wake-alerts.mjs`, Chrome 159, el trabajador, el relé y PeerJS de verdad | 10 de 10 |
| Tipos, lint, patrones, textos, marca, artefactos, trazabilidad | Los controles del repositorio | 0 fallos. `check:chrome` señala dos textos de prueba que ya señalaba |
| La app compilada para producción | `next build` | Compila; 130 páginas |

## Sin verificar

- **Ningún teléfono de verdad.** Pasos: `docs/runbooks/avisos-app-cerrada.md` §3, con dos teléfonos.
- La llave de acceso quitando un PIN, con una llave de verdad.
- El banco de dos personas (`scripts/ui/calls-two-person.mjs`): necesita el motor de Prisma. Lo pasa GitHub en el PR.

## Para el operador

- **La app de Android 1.2.0 no está firmada ni subida.** Es la que dibuja la llamada sobre el bloqueo con el tono del teléfono. Con la anterior llega como un aviso corriente, haga lo que haga la web.
- En un iPhone una llamada llega como un aviso con el sonido del sistema. Que suene como un teléfono pide una app nativa, que no está empezada.
- `/connect` ya se pasaba del peso permitido en `main` (146.686 bytes de 146.520) y ese control está en rojo. Aquí baja unos 70; el PR #1054 lo deja a 2 bytes.
- Este cambio no toca `relay/`: fusionarlo no reinicia el relé.
