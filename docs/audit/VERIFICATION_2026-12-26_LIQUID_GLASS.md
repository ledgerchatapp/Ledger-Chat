# El cristal del kit en toda la app · 26 y 27-dic-2026

Encargo del operador: [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) (MIT, commit `2107a38`) en todo Ledger Chat. Rama `claude/liquid-glass-total`, sobre `main` en `d37734b`, con el `main` de `cc3375e` (#908, llamadas) unido después: pruebas, tipos, compilación, siete pantallas al azar y 15 fotos repetidas sobre la mezcla. En laboratorio, sin tarjeta gráfica. Nada tocó producción. Cómo funciona: `docs/design/LIQUID_GLASS.md`.

## Qué cambia
| Dónde | Ahora |
|---|---|
| Botones, fichas, volver y cerrar, campo de escribir, barra de una llamada de voz | Cristal del kit, sobre el de la hoja de estilos |
| Barras de pestañas y la de abajo | La gota la dibuja el kit |
| Interruptores | El botón se vuelve cristal transparente mientras se arrastra |
| Acciones de una conversación, de la lista, de las notas y de la búsqueda | Un solo cuerpo de cristal por grupo |
| Ajustes › Accesibilidad | «Menos cristal», que se sincroniza y está apagado de fábrica |
| Hojas, menús, burbujas, filas, barra sobre el vídeo | El cristal del navegador, como antes |

No se tocan la tarjeta de la cartera ni la de identidad (`protected-surfaces` en verde sin cambiar su lista), claves, pagos, límites ni textos legales.

## Evidencia
Navegador Chrome con gráfica por software; «procesador ÷4» es el freno de sus herramientas.

| Qué | Resultado |
|---|---|
| 141 pantallas en móvil y 141 en escritorio | Ninguna se desborda. Dos dan avisos en la consola, por su escena de prueba, con y sin el kit. Las de móvil son de antes de unir el `main` del 27 |
| Visor de PDF, chat nuevo y reglas de comunidad, que llegaron con ese `main` | Reciben el cristal sin tocar nada |
| 23 pantallas en alemán, en español y en el nivel ligero | Igual, en una compilación anterior del 26 |
| Uso al azar: 27 pantallas, 30 acciones en cada una | Ningún error, ningún cristal huérfano ni descolocado |
| Las 12 secciones de Ajustes en ordenador, móvil y tableta | `scripts/ui/settings-webkit.mjs`, solo en Chromium: 36 de 36 |
| Pago entre dos sesiones, con cartera y red simuladas | `scripts/ui/payments-e2e.mjs`: 16 de 16 |
| Desplazamiento, procesador ÷4: lista de chats, ajustes, avisos y una lista larga de prueba | 16,7 ms por fotograma (p50 y p90), con y sin el kit |
| En reposo, 2 s | 0 fotogramas pedidos y 0 dibujos |
| Abrir una hoja con seis botones, procesador ÷4 | Peor fotograma de la entrada: 17 ms la primera vez y hasta 67 si a la vez se cierra otra igual. Antes de hacerlo esperar: 100 a 150 |
| Contexto gráfico perdido, cuatro veces | Vuelve solo; a la tercera se queda el cristal de la hoja de estilos |
| 50 hojas abiertas y cerradas | Los mismos nodos y oyentes; la memoria, de 26,6 a 27 MB |
| Menos transparencia, alto contraste, nivel mínimo | El kit no dibuja nada |
| Portada del móvil | Dentro de su presupuesto (`scripts/ui/mobile-budget.mjs`) |
| Peso | 75 KB comprimidos en dos ficheros aparte. En la app se piden con la página en reposo; en la portada, tras el primer toque, tecla o desplazamiento |
| Letras bajo la gota de las pestañas | Tan oscuras como sin el kit: 1.514 píxeles frente a 1.509 en el Pixel 7 de prueba, 144 frente a 140 en escritorio |
| Las pestañas, en Chromium | `scripts/ui/glass-tabs.mjs`: todo bien |

`npx vitest run`: 8.292 pasan y ninguna falla (65 omitidas). `tsc`, `eslint`, la compilación, `check:brand`, `check:copy`, `check:patterns` y `scripts/perf/bundle-budget.mjs --check`, en verde.

## Se probó y se quitó
- **La barra de la videollamada con el kit en directo:** 83 ms por fotograma y el hilo principal entero. En una llamada, primero la llamada.
- **Los menús:** 167 a 383 ms al abrirse, y salían grises.
- **La fusión entre botones cercanos:** el motor no sabe qué está tapado, y una cabecera se fundía con la de debajo.

## Lo que encontró el servidor de pruebas, corregido
- **La portada tardaba más en responder** (Lighthouse: 760 ms de bloqueo, con un máximo de 100). El kit se cargaba para quien solo miraba, y también donde dibuja el procesador: Chrome no siempre avisa. Ahora se lee el nombre del que dibuja, y la portada espera al primer gesto.
- **Las letras bajo la gota salían dentadas y con puntos de colores.** El kit dibuja como mucho a 2×. Ahora dibuja solo el vidrio, y las letras son las de la página.

## Lo que se vio después de publicarlo (27-dic)
#909 se fusionó con dos pruebas de Safari en rojo: `Several devices in Chromium and WebKit` (el ordenador se quedaba en «Waiting for your phone») y `settings` (la gota de las pestañas).

- **Causa:** Safari dice «Apple GPU» aunque dibuje el procesador, y el kit se encendía. Reproducido en WebKitGTK 2.52 sin gráfica: la página de enlazar un ordenador se congelaba 9,4 segundos seguidos.
- **Arreglo:** Safari, y cualquier navegador de iPhone, se queda con el cristal de la hoja de estilos hasta medir el kit en un aparato real. En el mismo motor, el peor parón es ahora de 0,15 segundos.
- **Y para cualquier otro:** si un fotograma del arranque tarda más de 350 ms, el kit se retira y no vuelve en 30 días. Probado con un dibujante lento que da nombre de gráfica.
- **No verificado:** cuánto tardaba en un iPhone o un Mac con gráfica mientras estuvo publicado.

## Fallos que ya estaban y quedan arreglados
- La X del visor de fotos era tinta sobre tinta: no se veía.
- En el móvil, «documentation» se partía en el título de la documentación.
- El foco de los campos de búsqueda era un cuadrado verde dentro de un campo redondo.

## No verificado
- Un teléfono real, con su gráfica, su batería y su calor. Es lo primero que hay que mirar, mejor en uno de gama media.
- La app instalada desde Google Play. Carga la web, así que no hace falta otra versión en la tienda.
- Firefox con el kit, y Safari en un iPhone o un Mac: ahí no se enciende. Para probarlo: `sessionStorage.setItem('hl.lg.kit', 'on')` y recargar.
- El primer dibujo en un móvil con gráfica. Con el procesador es un parón de unos 700 ms; por eso ahí no se usa.
- El desplazamiento dentro de una conversación larga: la de prueba cabe en la pantalla.
- La app con sesión iniciada, mensajes reales y una llamada entre dos personas: se han usado las escenas de prueba.
- El cristal transparente sobre una foto cuesta un fotograma de unos 70 ms al aparecer (210 con el procesador ÷4), medio segundo después de abrirla. Solo en el nivel alto.

## Cómo se apaga
En un dispositivo: Ajustes › Accesibilidad › Menos cristal. En todos: que `wantsKit` (`lib/ui/glass-support.ts`) responda siempre que no; vuelve el cristal de antes.
