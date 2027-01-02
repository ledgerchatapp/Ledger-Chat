# El móvil, de una pieza (2 de enero de 2027)

Pedido por el operador con una foto de su iPhone: Notas privadas falla en el móvil, el aviso del cifrado y «Saluda» ocupan demasiado, fuera la franja de Aztec Alpha, y que la app se sienta sólida, como una nativa, en iPhone y en Android. Revisión interna.

La foto es de una página de 300 px de ancho: el iPhone tiene la letra grande y la app la sigue (`app/layout.tsx`). Todo se ha mirado a ese ancho, además de al normal.

## Qué fallaba en Notas privadas

| Se veía | Causa | Ahora |
|---|---|---|
| El libro no se veía en oscuro | Su tinta estaba escrita como valor por defecto en el código, y la conversión al modo oscuro no llega ahí | `words('#141900')` |
| Con el teclado abierto, debajo salían la lista y su barra de pestañas | La pantalla se encoge a lo que se ve y no tenía fondo alrededor | El fondo sigue alrededor |
| Una línea de la lista asomaba abajo | Medía `100dvh`: 649 px de 650 | La sujetan sus bordes: 650 de 650 |
| «Private N…» | Al nombre le quedaban 83 px y necesita 102 | Entero: el libro le deja el sitio con letra grande |
| Enviar era un óvalo y el campo, más alto que «+» | Todo botón mide 44 px de alto si no es `.icon-btn` | Los dos a 46 px, con las piezas de un chat |
| Una nota larga se escribía en una línea | `field-sizing` no existe en un iPhone anterior a iOS 26.2 | El campo crece solo |
| Al abrir el teclado la última nota quedaba tapada | La lista no se movía | La última nota sigue a la vista |

## Qué cambia en un chat

- **El aviso** es una línea, «Cifrado de extremo a extremo · Detalles». Lo que decía de las llamadas y de los pagos está en Detalles; lo de los pagos no estaba allí y se ha añadido.
- **«Saluda»** es una tarjeta pequeña. Su dibujo tampoco se veía en oscuro.
- **La franja de Aztec Alpha** ya no está. Lo que avisaba hay que seguir aceptándolo antes de cada pago, factura y acuerdo (`AlphaRiskAck`), y está en la wallet (`AlphaInfoBox`). Ningún tope ni control cambia.

## De una pieza, solo en móviles (`app/phone-solid.css`)

- Barras, pestañas, campo y hojas son opacas y sin desenfoque: lo que pasaba por debajo de las pestañas se leía entre sus palabras. En un ordenador y en una tableta el vidrio sigue igual.
- Un chat y las notas entran desde el lado. Con «reducir movimiento», no.
- En oscuro, la barra del sistema, la de la app y el fondo son el mismo color (`#1c220a`), y el chat ya no tiene un marco alrededor.
- Mantener el dedo en una foto o un botón ya no abre el menú del navegador. En textos, enlaces y campos sí.
- Android deja de dibujar el vidrio en vivo, que el iPhone nunca tuvo: aparecía unos segundos después de abrir y cambiaba los botones.

## Pruebas

| Qué | Resultado |
|---|---|
| La app entera (`LedgerChatV2`), con sesión de prueba y la API simulada, en Chrome como iPhone y como Android, claro y oscuro, letra normal y grande, teclado abierto y cerrado, español e inglés | Lo de arriba, medido y en capturas antes y después |
| `npx vitest run test/unit/ui/phone-solid.dom.test.ts` | 9 de 9 |
| `npx vitest run test/unit` | Pasa todo menos 12 pruebas y 9 ficheros que necesitan el cliente de Prisma, que aquí no se puede descargar. En `main` fallan los mismos |
| `node scripts/ui/iphone.mjs … es`, conversación, lista, notas, contacto y archivos | 12 pantallas, nada cortado ni tapado |
| `check:brand`, `check:copy`, `check:patterns`, `eslint` | Pasan |
| `tsc --noEmit` | Ningún error en los ficheros tocados. Los que hay son de Prisma |

`check:chrome` da dos avisos de emojis en los datos de ejemplo, que ya estaban en `main`.

## No verificado

- **Ningún teléfono real.** El teclado del iPhone es una imitación.
- La compilación de producción: aquí no cabe en memoria. La hace la CI.
- `docs/legal/cookies.md`, un borrador que no está en vigor, ya no nombra la marca del aviso retirado. El texto legal vigente no la nombraba y no se ha tocado.
