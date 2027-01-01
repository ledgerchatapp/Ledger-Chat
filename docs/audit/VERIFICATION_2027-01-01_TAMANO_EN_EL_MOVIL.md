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

## Consecuencia conocida

- En teléfonos de 360 px el escudo de «Verificar cifrado» deja la cabecera de la conversación y queda en el menú y en la ficha del contacto, como ya ocurría con letra grande.

## No verificado

- **Un iPhone y un Android reales.** El motor de Safari no se puede descargar en este entorno; `landing-webkit` y `settings-webkit` lo ejecutan en CI.
- Que `-apple-system-body` dé el tamaño de letra dentro de la app instalada: se sabe de Safari.
- Los navegadores de las wallets.
- Lighthouse.
