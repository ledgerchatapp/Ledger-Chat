# Los tres ataques que faltaban contra el motor propio (31 de diciembre de 2026)

Pedido por el operador: integrar todo lo que falte para poder enseñar el proyecto fuera. Se eligió esto porque la puerta del 15 de enero (`docs/wire/DIA_DEL_PASO.md`) pide los 22 ataques intentados, y faltaban W16, W17 y W22. Revisión interna.

## Qué se encontró

| # | Fallo | Dónde pasa | Arreglo |
|---|---|---|---|
| 1 | Una petición de cobro podía cambiar de cantidad después de vista, con una edición de quien la mandó | Producción y motor propio | `lib/chat/words.ts`, `mayEdit` en `lib/chat/message-authority.ts`. El menú ya no ofrece «Editar» en tarjetas, notas de voz ni encuestas |
| 2 | Mensajes normales con frases como «group is inactive» o «from cursor» no llegaban a verse | Producción y motor propio | `lib/xmtp/message-kind.ts`, `lib/xmtp/client.ts`, la carga del chat |
| 3 | Con la web caída, quien perdía la conexión no volvía, aunque su permiso valiera; y una web colgada paraba la conexión | Motor propio (apagado) | `lib/wire/held-token.ts` |

**Alcance del primero.** El dinero nunca se movió solo: quien paga ve la cantidad en la pantalla de confirmación, el tope de 100 cUSDC por pago seguía puesto y el destino lo fija G7. No hay constancia de que nadie lo usara; tampoco se ha buscado en producción, porque el servidor no ve los mensajes.

## Pruebas

| Qué | Resultado |
|---|---|
| `test/wire/attacks.test.ts`: personas distintas, el motor y el servicio compilados, y la criptografía de Aztec | 4 de 4 |
| Cada fallo puesto otra vez en el código, y además quitar la comprobación del firmante, la de la firma y la de un «no» de la web | 6 de 6 detectados |
| Batería de `test/unit` y `test/wire` comparada con `main` | Ningún fallo nuevo. En esta máquina no se puede generar el cliente de Prisma, y los ficheros que lo piden fallan igual en `main`: los pasa GitHub |
| `tsc --noEmit` comparado con `main` | Los mismos avisos, todos por ese cliente |

## Sin verificar

- La app entera en un navegador y en un móvil de verdad. La construye GitHub en este PR.
- Que alguien de fuera lo haya leído.
- Abrir la app de cero con la web caída.

## Para el operador

- W3, W7 y W19 siguen a medias. W3 (un servidor que calla que un dispositivo se dio de baja) necesita el registro público de `WIRE_SPEC.md` §12, que está decidido y sin hacer.
- Un permiso más largo que diez minutos aguantaría una caída más larga, y dejaría entrar más tiempo a una cuenta recién cerrada. No se ha tocado.
