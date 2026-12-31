# Lo borrado, el temporizador y escribir sin redibujar todo · 31-dic-2026

Revisión interna, en laboratorio. Nada tocó producción. No sustituye a una externa ni a móviles de verdad.

El operador pidió buscar fallos y mejorar la app con lo aprendido del servidor propio. Se montó la app entera aquí (build de producción, PostgreSQL, Redis, el motor propio y el proxy de `selfhost/`) y dos personas la usaron con Chromium: una en ordenador y otra en móvil. Cada fallo se vio primero en la app y después se arregló.

## Fallos de privacidad
| Qué pasaba | Ahora |
|---|---|
| «Los mensajes desaparecerán después de 10 segundos» valía para **un** texto. El siguiente se quedaba para siempre en los dos lados, y una foto o una nota de voz también. El tiempo pasaba al siguiente chat que se abriera, y se olvidaba al cerrar la app | El tiempo es del chat (`lib/chat/chat-timer.ts`): vale para todo lo que se envía en él, sigue tras cerrar la app y en los demás dispositivos, y se ve hasta que se apaga. Un aviso de pago dura al menos una hora |
| Escrito sin conexión y borrado «para mí» antes de volver: **se enviaba igual** | No sale (`takeBack`, `lib/chat/outbox.ts`). Si ya estaba saliendo, se retira en el otro lado |
| Borrado para todos: el texto seguía a la vista **en la lista de chats**, en los dos lados, también tras reabrir | La lista cambia con el mensaje, y se corrige sola al abrir un chat que quedó así |
| Editado: la lista seguía con las palabras de antes | Igual |

## Otros fallos
- El mensaje propio recién enviado ofrecía «Report» y no «Edit» ni «Delete for everyone», hasta reabrir el chat.
- «This message was deleted» no salía nunca.
- El menú de un mensaje se salía de la pantalla: «Delete» no se podía pulsar en el móvil.
- Un emoji del panel cortaba el texto a 1.000 letras (2.289 → 1.000), y se ponía al final aunque el cursor estuviera en medio. El contador de 1.000 no correspondía a ningún límite.
- Enviar una foto, un sticker, algo reenviado o algo programado borraba del disco el texto que se estaba escribiendo en ese chat.
- Los avisos de arriba salían cortados: dos líneas, 120 letras y, en el móvil, media pantalla. De los 127 textos del chat, entre 20 y 32 según el idioma pasan de 80 letras. Ahora salen enteros y duran lo que se tarda en leerlos.
- Los fallos al aprobar un dispositivo salían como un código. Salen con palabras.

## Desplegar sin romper lo que está abierto
Lo que el servidor propio ya hacía y la web no. Cada despliegue quita los ficheros de la versión de antes; a quien tiene la app abierta le falla el primer botón que necesite uno. `scripts/deploy/keep-before.mjs` trae al construir los de la versión que está en la web, comprueba su SHA-256 y los sirve tres días más (tope: 150 MB). Si no puede, el despliegue sigue igual que hoy. Se apaga con `KEEP_BEFORE=off`. Por si falta uno, `app/layout.tsx` mira si es un 404 y, solo entonces, recarga.

## Medido
Mismo ordenador, build de producción, 20 letras. El móvil es Chromium con la CPU cuatro veces más lenta.

| | Antes | Ahora |
|---|---|---|
| Redibujados del chat entero al escribir 20 letras | 23 | **1** |
| Tiempo por letra en el móvil (mediana) | 56 ms | **24 ms** |
| Bloqueos de más de 50 ms al escribir, en el móvil | 8 (509 ms) | **1** (entre 58 y 98 ms) |
| Tiempo por letra en el ordenador (mediana) | 24 ms | **16 ms** |

No mejora lo demás: en reposo 8 y 9 redibujados en 20 segundos (antes 6 y 8), al recibir entre 4 y 6 (antes 4) y al enviar 11 o 12 (antes 10). Sin repetir lo bastante para decir que sea peor o igual: queda por mirar.

## Evidencia
- En la app: `errors [] bad 0` en las 12 comprobaciones de borrar, editar y sin conexión, y en las 6 del temporizador. Con el código de antes, cuatro de esas 6 fallan.
- Un trozo de la app que ya no está (404): recarga una vez y sigue. `keep-before` contra un Next.js de verdad: 221 de 221 ficheros de la versión anterior servidos.
- Nada queda en el disco de lo que desaparece ni tras cerrar sesión: se buscó en `localStorage` y en IndexedDB.
- Pruebas nuevas: `chat/chat-timer.dom`, `chat/deleted-before-it-goes-out`, `chat/compose-box.dom`, `ui/keep-inside`, `system/piece-lost.dom`, `ops/keep-before`; ampliadas `activities/notices` y `calls/signals`.
- La suite entera en cuatro partes: 9.471 pruebas bien y 7 ficheros con fallos, todos por lo mismo: aquí no se puede descargar el cliente de Prisma («Missing configured driver adapter»): `live/requests-and-names`, `chat/delete-vs-block`, `chat/peer-profiles`, `g8/g8-server`, `push/deliver`, `same-person/service` y `wire/token`. Los pasa GitHub.
- `tsc` sin errores, `eslint` sin errores en lo tocado, y `check:patterns`, `check:copy`, `check:brand` y `check:traceability` bien. `check:chrome` da los mismos 2 avisos que sin el cambio.
- Peso: las 13 páginas con límite, dentro (`scripts/perf/bundle-budget.mjs --check`, sobre el build del laboratorio).

## Sin verificar
- Un iPhone y un Android de verdad.
- La red de XMTP, que es la de producción: el laboratorio usa el motor propio, porque desde aquí no se llega a la otra. Lo que decide qué se envía y qué se ve es el mismo código.
- `keep-before` en Railway: se verá en el primer despliegue. La web ya publica la lista que necesita. Lo dice el registro del build, y `/.well-known/ledgerchat-before.json` tiene lo guardado.
- Llamadas: sin un relé, la app se niega a llamar para no enseñar la IP. Es lo que tiene que hacer.
