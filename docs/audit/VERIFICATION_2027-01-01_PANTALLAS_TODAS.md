# Cada pantalla en cada dispositivo (1-1-2027)

El operador pidió que toda la app se vea bien y esté bien estructurada en Android, iPhone y ordenador. Rama `claude/pantallas-todas`, sobre `3d16074`. Revisión interna.

## Por qué las medidas que había no lo veían

`visual-audit.mjs` leyó 548 pantallas de `main` y encontró una cosa. Ese mismo día la lupa de la documentación tapaba el nombre «Ledger Chat» en todas sus páginas. Abría un móvil que no decía que lo era, y recibía la página de un ordenador estrecho: desde el 1-1-2027 un móvil de 390 se maqueta a 348. Ahora lo dice, y hay una medida nueva, `scripts/ui/estructura.mjs`, con catorce dispositivos que existen y el alto que deja su navegador.

## Qué cambia para quien lo usa

| Qué | Antes | Ahora |
|---|---|---|
| Documentación en un móvil | La lupa encima del nombre; «Documentació/n» partido en dos líneas en un móvil de 360 | El logo solo, y el titular entero |
| Primer paso al entrar | El titular montado sobre la barra de progreso, y el botón fuera de la pantalla en un móvil de 360 | Cada cosa en su sitio y el botón siempre a mano |
| Un canal de una comunidad | El nombre en una segunda línea, debajo de cinco botones y encima de la pestaña que lo repite | Una línea: volver, nombre, buscar y «⋯» |
| Gestionar, Miembros y Canales | Letra de 18 a 22 px, que en un móvil se ven a 20-25; tres botones por fila que saltaban de línea; sin foto de los miembros | La letra del resto de la app (17, 15 y 13), la foto y un «⋯» por fila |
| Iniciar sesión en un ordenador | Al 67 %: letra de 7,7 a 10 px. El móvil del panel, cortado por abajo | Al 80 %, y el panel entero a la vista mientras baja el formulario |
| Carpetas, «En común», dispositivo nuevo, en tableta y ordenador | Una hoja de lado a lado de la ventana | Una tarjeta de 520 px en el centro |
| Enlace directo en un ordenador | Un botón de 1.500 px | Un botón de 560 px, centrado |
| iPhone tumbado | El botón de volver y la foto debajo de la cámara en el chat, Ajustes, ficha de contacto, visor, notas y escáner; ningún emoji visible en su panel | Todo apartado de la cámara, y dos filas de emojis |
| Llamada minimizada en un móvil | «Finalizar» solo en una segunda línea | Los cuatro botones en una |
| Error, denuncia, protocolo, silenciados | Textos pegados al borde o en dos líneas dentro de un botón de una; seis letras para el nombre | Caben, en los idiomas medidos |
| Modo oscuro | «Enviar» y «Crear» apagados, tinta sobre tinta (1,4 a 1) | Se leen |
| Abriendo el chat, en español | «Abriéndose en este dis» | Entero, en dos líneas |
| El aviso «Instalar Ledger Chat» | Encima del campo de escribir y de la barra de abajo, en el iPhone y en Android, hasta que se cerraba | Por encima de ellos, y espera mientras se escribe o con el móvil tumbado |
| Portada en un móvil bajo | El conmutador flotante encima de «Todo lo que hace» | Espera a no tapar nada |
| «Cómo funciona» en un móvil | El carné de ejemplo se salía de su recuadro, encima de «Lo que ven todos», con los rótulos encima de sus datos; quedaban 117 px para leer cada paso | El carné entero, los rótulos fuera, y el texto de cada paso a la vista |
| Nombre y menciones en una publicación | Un botón de 44 px dentro de la frase: la fecha quedaba suelta debajo del nombre | Una palabra más de la línea |
| Varios chats seleccionados, en alemán y ruso | «ArchivierenStummschalten», dos botones pegados | Cada uno mide lo que su palabra |
| Pie de las páginas públicas | En inglés en los otros cuatro idiomas | Traducido |
| Soporte, panel del operador, agente, invitación y enlace de perfil | Cada uno con su cabecera, o sin ella | Las dos de la norma |

## La regla, para que no vuelva

- `app/ledger-ds.css`: los botones tienen un alto mínimo, no fijo; las hojas son tarjetas desde 640 px; una acción sola no pasa de 560 px.
- `MoreButton` (`components/chat/ui/ContextMenu.tsx`) para lo que se hace con una fila, `LdSiteHeader` para una página suelta y `hl-safe-x` para lo que cubre la pantalla. Están en `docs/design/NORMA.md`.
- `scripts/ui/estructura.mjs`: palabra partida, icono sobre un texto, texto fuera de su botón, botón de lado a lado, mando bajo la cámara, botón que abre la línea en la que está y letra de menos de 10,5 puntos. `--self` siembra un fallo de cada clase y comprueba que los ve, y que no llama fallo a lo que está bien. `ui-shots.yml` lo pasa en cada subida por diecinueve pantallas y cinco dispositivos.

## Comprobado

| Comprobación | Resultado |
|---|---|
| `estructura.mjs`, las 136 pantallas en los 14 dispositivos, en español | 1.904 pantallas: 3 casos, los tres de un enlace que abría su línea en una tableta. Corregidos y medidos otra vez (última fila). 68 conocidos, con su motivo en `LEFT`: los móviles dibujados en la portada, las letras de los juegos, la wallet y el carné |
| `estructura.mjs` en alemán y ruso, iPhone 16e y Galaxy A | 544 pantallas: 4 casos, las etiquetas de la barra de selección («ArchivierenStummschalten», pegadas). Cada botón mide ahora lo que su palabra; medido otra vez (última fila) |
| `visual-audit.mjs`, que ahora dice que es un móvil | 274 pantallas, 0 |
| `iphone.mjs`, con las zonas seguras y el teclado | 204 pantallas, bien |
| `large-text.mjs`, es y de | 416 pantallas, bien |
| `text-fits.mjs` | 400 pantallas, ningún texto se sale |
| `dark-audit.mjs`, móvil | 136 pantallas, 7.865 textos. Quedan tres miradas a mano y correctas: el nombre del pie, que es un degradado; el juego, que es claro siempre; y la tarjeta de llamada propia, que se invierte |
| `vitest run`, entero | 10.056 pasan, 0 fallan, 155 saltados: los 17 ficheros que piden base de datos o red (`live`, `wire`, `gate`, `storage`, `selfhost`, `communities`) |
| `tsc --noEmit`, `next build` | Sin errores |
| `check:patterns`, `routes`, `copy`, `brand`, `artifacts`, `merge` | Bien. `check:chrome` no se ha pasado |
| ESLint | 3 errores que ya estaban en `test/unit/chat/call-boards-168-170.test.ts` |
| Segunda medida, tras las últimas correcciones | Panel, comparativa, canal, «Cómo funciona» y selección en los 14 dispositivos: 98 pantallas, 0. Las 136 en alemán y ruso en el Galaxy A: 272, 0. La barra de selección en cinco idiomas y 14 dispositivos: 70, 0 |

## Decidido aquí, y se puede deshacer en una línea

- **D11** (`docs/plan/soberania/PROMPT_2_UNIFICADO.md`) estaba por decidir: `/connect` en un ordenador al 67 %. Se ha subido al 80 %, que es lo que recomendaba la fila. `app/globals.css`, `zoom: 0.8`.

## No verificado

- **Ningún teléfono de verdad**, ni Safari ni Firefox: sus motores no se pueden descargar en este entorno. `landing-webkit` y `settings-webkit` corren en la CI.
- Las pantallas con datos reales: aquí no hay base de datos. Se han visto con los datos de prueba del propio proyecto.
- Ajustes se mueve al abrirse en la página de pruebas (0,69), que llega ya dibujada del servidor. En la app se abre en el navegador, con su ancho desde el primer momento.
- La wallet privada y el carné no se tocan (`protected-surfaces.json`). Siguen con textos en inglés en la interfaz en español.
