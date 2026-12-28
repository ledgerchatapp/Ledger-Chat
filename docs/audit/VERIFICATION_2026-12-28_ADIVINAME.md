# Verificación, 28 de diciembre de 2026: Adivíname (Guess me)

Rama `claude/juego-diario`. Qué es y dónde vive: `docs/product/guess.md`. Revisión interna; no sustituye a una externa.
**No se ha probado en teléfonos reales, ni publicado en X o WhatsApp, ni enviado por la red de XMTP.**

## Qué se ha comprobado

| Afirmación | Prueba | Resultado |
|---|---|---|
| Dos personas juegan desde un enlace, con los botones reales: elegir, copiar, adivinar, contestar y adivinar de vuelta | `scripts/ui/guess-me.mjs`, compilación de producción, Chrome 159 con pantalla de móvil | Pasa. El recuento de las dos coincide |
| La página se abre de nuevo sin red y se sigue jugando | El mismo guion, con la red del navegador cortada, en `guess.localhost` | Pasa |
| En la conversación: la tarjeta, la hoja, la respuesta y su tarjeta | El mismo guion, sobre `/chat?e2e=conversation&state=guess` (burbuja, tarjeta y hoja reales; mensajes inventados) | Pasa |
| En la lista de chats: la línea, elegir y a qué chat va | El mismo guion, sobre `/chat?e2e=chatlist&state=guess` | Pasa |
| Nada se sale de la pantalla | El mismo guion: 320, 390 y 1366 puntos de ancho | Pasa |
| Un enlace dice lo mismo al leerse; cortado, cambiado o de otro día futuro se rechaza | `test/unit/guess/game.test.ts`: 4.000 códigos al azar | Pasa |
| Las preguntas de un día no cambian y ninguna vuelve antes de 12 días | La misma prueba: huella del primer año y diez años recorridos | Pasa |
| Solo es una tarjeta el mensaje que es el enlace y nada más, y con nuestro dominio | La misma prueba, con dominios parecidos | Pasa |
| La tarjeta usa el nombre que conoce el chat, no el del enlace, y no enseña lo elegido | `test/unit/guess/chat.dom.test.ts` | Pasa |
| Lo que se publica desde un chat no lleva el nombre ni las respuestas de la otra persona | La misma prueba y el guion | Pasa |
| Cada respuesta cuenta una vez; lo guardado se va con «Borrar todos los datos» | `test/unit/guess/store.dom.test.ts` | Pasa |
| Todos los textos en español, alemán, ruso y chino | `test/unit/i18n`, `test/unit/guess/game.test.ts` | Pasa. Nadie nativo los ha leído |
| `NEXT_PUBLIC_GUESS=0` quita sus entradas; lo ya enviado se sigue abriendo | `test/unit/guess/chat.dom.test.ts` | Pasa |
| Peso | `next build`: 13,6 KB propios de la página. `scripts/perf/bundle-budget.mjs --check` | 11 páginas dentro de su límite |

Suite completa sobre `main` en `d4e875f0b`: `test/unit/ci/message-db-workflow.test.ts` fallaba ya sin estos cambios. Desde el #989 varios bancos se ejecutan a través de
`once-more.mjs`, y la prueba buscaba la orden antigua. Los bancos sí se ejecutan. Como esa comprobación es obligatoria para fusionar, va aquí el arreglo, en un commit aparte: la prueba
admite ese envoltorio y ninguno más, y comprueba que cada banco existe. Tipos, lint, marca, textos, patrones y trazabilidad: sin errores.

## Qué encontró la prueba antes del pull request

- La imagen de vista previa para X llevaba a la página de entrada: faltaba en `middleware.ts`.
- El enlace «Saltar al contenido» no llevaba a ninguna parte en la página nueva.
- Un nombre acabado en punto («Ana G.») dejaba dos puntos seguidos.
- Los dibujos de un fallo rozaban el borde de la tarjeta.
- Ya en el pull request: `.env.example` se había editado a mano, y lo escribe `scripts/env-inventory.mjs`.

## Límites, dichos

- Lo elegido va tapado en el enlace, no cifrado. Quien lea el código puede destaparlo. La página lo dice.
- Una respuesta se puede escribir a mano: nada depende de ella.
- `/guess` se abre en los países donde el chat está cerrado, como `/play`. Lo decide el operador (`lib/security/geoPolicy.ts`).

## Lo que falta, por personas

1. Dos teléfonos reales, un iPhone y un Android: la tarjeta en un chat de verdad, y el código QR con la cámara.
2. Publicar un enlace en X y en WhatsApp, y mirar la vista previa.
3. Con eso, `claims.ts` puede pasar de «In testing» a «Live».
