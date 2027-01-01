# El tamaño en el móvil: como Signal (1-1-2027)

El operador envió dos capturas de su iPhone, Ledger Chat y Signal, y pidió que en iPhone y Android se vea todo igual de grande: la gente mayor no puede leer la app.

## Lo que se midió

| En pantalla (390 pt de ancho) | Ledger Chat, captura | Ledger Chat, a su tamaño normal | Signal |
|---|---|---|---|
| Página maquetada a | 780 px | 390 px | nativa |
| Nombre en la lista | unos 7,5 pt | 15 pt | unos 19-20 pt |
| Foto | 24 pt | 48 pt | 56 pt |

Son tres causas:

1. **La página a la mitad.** Ya se vio el 24-12 (`VERIFICATION_2026-12-24_AJUSTES_VISIBILIDAD.md`), sin arreglar. Lo dan dos cosas: el zoom de página de Safari al 50 %, y el fallo 262207 de WebKit, abierto, en el que una web instalada vuelve del reposo maquetada más ancha. No se sabe cuál de las dos fue en este iPhone.
2. **Letra pequeña de base.** 15 px en los nombres y 12-14 en el resto. Signal usa 17 y 15 con el tamaño de letra normal de iOS.
3. **El tamaño de letra del iPhone.** Signal lo sigue y Ledger Chat no lo miraba. Chrome en Android ya lo aplica.

## Lo que cambia

- `app/layout.tsx`, función `fit` del guion previo al primer pintado: en un teléfono la página se maqueta más estrecha y se muestra más grande, entera. El tamaño es 1,12 por el tamaño de letra del iPhone. Nunca por debajo de 320 px de ancho (300 si la persona tiene la letra más grande de lo normal) ni, en horizontal, de 360 de alto.
- La escala sale del ancho que da el navegador, así que una página a la mitad vuelve a su tamaño. Se vuelve a mirar al abrir, al girar y cada vez que la app regresa.
- Quien amplía la página o usa dos dedos conserva lo que eligió. Si un navegador no obedece, queda como hoy. Tabletas y ordenadores no cambian.
- En el navegador de una wallet, el 0,9 de antes se aplica sobre el tamaño nuevo.
- Fila de escribir: el botón de pago sale desde 335 px, que son los mismos teléfonos que antes con 375, y hasta 374 px la fila va más ajustada.
- Portada: a 300 px el texto se salía hasta 20 px. Ya les pasaba a quienes usan Android con la letra al 130 %. Las tarjetas de los tres pasos tienen el alto que su texto necesita, medido en los cinco idiomas.
- Canales de comunidad (`lib/ui/room.ts`): el modo compacto entra por debajo de 800 px de alto en un panel estrecho, y no de 700. En `main`, un móvil de 360 × 740 ya dejaba un 27 % del alto para leer, con un mínimo fijado del 35 %.
- Cabecera de la conversación: márgenes más justos para que el nombre tenga el sitio de antes o más, y botones de 40 px, que ampliados son 45 pt.
- Las dos pantallas con HTML propio, el error general y «no disponible en tu país», pasan su texto a 17 px.
- `scripts/ui/screenshots.mjs` y `alcance.mjs`, los de CI, se presentan como un teléfono. Sin eso veían la página de un ordenador estrecho, y no habrían visto nada de esto.
- `docs/design/NORMA.md`: cómo se diseña desde hoy para un teléfono.

## Comprobado

- `test/unit/layout/phone-size.test.ts`, 14 pruebas: ejecutan el guion real en un modelo del cálculo de WebKit. 8 fallan con el guion anterior.
- Chromium, con la app compilada: 780 px en una pantalla de 390 pasa a 348 px, escala 1,12 en pantalla, y nada más ancho que la página. También al escribir, al girar y si otro código cambia la etiqueta.
- `scripts/ui/large-text.mjs`, ahora con teléfonos de 360, 375 y 390 px y uno pequeño en horizontal: 416 pantallas en español y alemán, todo se puede tocar y leer. Antes de ese resultado avisaba de los enlaces legales de /connect: era un enlace de dos líneas, y el comprobador mide ahora la primera.
- `scripts/ui/text-fits.mjs` a 300, 321, 335, 348, 368 y 384 px: 300 pantallas en cinco idiomas, ningún texto fuera.
- `scripts/ui/alcance.mjs`, con las doce pantallas de CI en siete tamaños y el teclado abierto: 0 fallos nuevos. La primera vez dio 8 con este cambio.

| Sitio para el nombre en una conversación, en puntos | 320 | 360 | 375 | 390 | 412 | 430 |
|---|---|---|---|---|---|---|
| Antes | 100 | 78 | 73 | 80 | 101 | 119 |
| Ahora | 100 | 96 | 112 | 82 | 104 | 122 |

- «Mensaje» y sus traducciones caben en el campo de 300 a 390 px (medido con el CSS compilado).
- Con la letra Martel y el tamaño de letra del iPhone del operador (312 px): lista, barra inferior, conversación y Ajustes, en captura.
- `npx vitest run test/unit`, antes de los ajustes de canales, cabecera y portada: 9.602 pasan y 10 fallan, las de `user-settings-write.test.ts`, que fallan igual sin el cambio porque aquí no hay cliente de Prisma. Después, las carpetas que tocan: todas pasan. La batería entera la pasa CI en el PR.
- `check:patterns`, `check:routes`, `check:copy`, `check:brand`, `check:artifacts`, `check:merge`, trazabilidad, versión única del SDK, ESLint en los archivos tocados y `npm audit` (0). `check:chrome` da 2 avisos en archivos que este cambio no toca.

## Después de fusionar el PR #1106

Se fusionó antes de que acabara CI, y CI encontró dos cosas:

- **La portada se maquetaba tres veces al arrancar.** El guion escribía en la etiqueta `viewport` de Next.js; React no la reconocía y ponía otra, así que la página volvía a 412 px y luego a 368. Lighthouse en móvil: 0,84 y 344 ms de bloqueo, con límites de 0,85 y 100. Ya ocurría en iPhone, sin consecuencias porque las dos etiquetas daban el mismo ancho. Ahora la nuestra es una etiqueta aparte, detrás de la suya, que no se toca: una sola maquetación. En local, tres pasadas de dos en dos con la misma compilación: antes de todo 48-62 ms, ahora 50-74 ms. El dato de CI está en el PR de la corrección.
- **Cuatro líneas de un conflicto** resuelto en la web de GitHub, en `CHANGELOG.md` y `EXECUTION_LEDGER.md`. Los textos de las dos ramas estaban enteros.

En WebKit, `landing-webkit` y `settings-webkit` pasaron con el #1106: portada en un iPhone 15 y Ajustes.

## Lo que enseñó el iPhone del operador (1-1-2027, 14:14 y 14:20)

Dos capturas suyas, ya con el tamaño nuevo. El tamaño está bien; lo demás no lo había visto ninguna prueba:

| Fallo | Causa | Arreglo |
|---|---|---|
| La hoja «New device on your account», debajo de la cabecera y de la barra de abajo | `-webkit-overflow-scrolling: touch` daba una capa propia a cada lista; nada de lo que se abre dentro sale de ella. Solo pasa en iPhone | Se quita de toda la app, y lo que cubre la pantalla se dibuja en la página (`components/ui/OnPage.tsx`): hojas, historias, fotos y encuestas de un canal |
| Al escribir, unos 98 puntos vacíos sobre el teclado y 93 para los mensajes | El hueco de la barra de inicio se dejaba dos veces, también con el teclado abierto | Se deja una vez y solo con el teclado cerrado (`--hl-safe-b`, `ComposerDock`). Con el teclado, cabecera de 56 px y el aviso de Aztec Alpha espera: vuelve al cerrarlo |
| Una raya oscura con halo arriba | iOS sube la página y la isla de avisos se iba con ella | La isla sigue a lo que se ve |
| Raya vertical a la derecha y el último filtro cortado | Borde de columna también en el móvil; filtros sin final | Borde desde 900 px; los filtros se desvanecen mientras quedan más |

Buscando lo mismo en el resto:

- «New community» y «Scan a code», aplastados en la hoja «New chat» en una pantalla baja: no se podían tocar.
- El aviso de una comunidad antigua ocupaba toda la pantalla y dejaba fuera su botón.
- Ajustes, notas privadas, ficha de contacto, editor de artículos y toda hoja con un campo cubren ahora solo lo que el teclado deja ver.
- El bloqueo de la app con la llave de acceso se dibujaba dentro del chat: una foto, una hoja o la isla de avisos, que están en la página, quedaban por encima de la cortina. Ahora la cortina está en la página y lo cubre todo. También cubre la ventana flotante de una llamada, que sigue en curso: se ve al desbloquear.
- Los archivos protegidos no cambian (`protected-surfaces.test.ts`).

`scripts/ui/iphone.mjs`, nuevo y en CI, imita lo que tiene un iPhone y Chromium no: el teclado que acorta lo que se ve, la capa de cada lista, las zonas seguras y el tamaño de letra. Con él, en una conversación quedan 14-16 puntos bajo el campo y 238-259 para los mensajes.

## La prueba de la llamada de tres

«Chat speed» acababa en rojo: «0 pictures» en la llamada de tres, con las velocidades dentro de su límite. La llamada funcionaba. Desde el 31-12-2026 (`df672b4`) el servidor de las llamadas añade una línea de vídeo sin imagen, `probator`, para medir la red, y la prueba se quedaba con el vídeo que menos imágenes recibía. Repetida aquí, con tres páginas de Chromium y `relay/sfu`: `probator` 0 y las dos cámaras de 784 a 806 imágenes. La prueba ya no cuenta esa línea y pide las dos cámaras. La app no la tomaba por una persona (`lib/calls/sfu/room.ts`).

## Consecuencia conocida

- En teléfonos de 360 px el escudo de «Verificar cifrado» deja la cabecera de la conversación y queda en el menú y en la ficha del contacto, como ya ocurría con letra grande.

## No verificado

- **El iPhone del operador con estos arreglos.** Las capturas son de antes. El teclado, las capas y las zonas seguras están imitados.
- **Un Android real.** El motor de Safari solo se ha probado en CI, y el que trae Playwright no tiene el zoom de página de Safari.
- Que `-apple-system-body` dé el tamaño de letra dentro de la app instalada: se sabe de Safari.
- Los navegadores de las wallets.
- Lighthouse.
