# Un solo logo, y que nada se vea mal (30-12-2026)

Revisión interna, no una auditoría externa. El encargo y el método: `docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md`. Rama `claude/un-solo-logo`.
Medido con la app compilada como en «UI screenshots», una base de datos local vacía y Chrome 159, contra `main` en `21f1c5cc6` compilado igual.

## El resultado

| | Antes | Después |
|---|---:|---:|
| Pantallas que piden un archivo de la marca antigua | 6 de 256 | 0 |
| Causas de esquinas que asoman | 3 (una, solo en el arnés) | 0 |
| Pantallas con un desplegable que no parece un desplegable | 42 de 256 | 0 |
| Causas señaladas por `visual-audit.mjs`, 256 pantallas en inglés | 10 | 2, falsas alarmas (abajo) |
| Lo mismo en español, alemán, ruso y chino (1.024 pantallas) | | las mismas 2 |
| Textos que se salen de la pantalla: 31 páginas, 5 idiomas, 8 anchos (`text-fits.mjs`) | 15 | 0 de 1.240 |
| Cosas fuera de alcance con letra grande o el móvil tumbado (`large-text.mjs`) | 60 | 0 |
| Contraste (`brand-audit.mjs`, 254 pantallas) | 6 avisos, falsos | los mismos |
| Fallos puestos a propósito que nota alguna prueba | | 17 de 17 |

## Lo que se encontró y se arregló

| # | Qué pasaba | Causa | Arreglo |
|---|---|---|---|
| 1 | El mapamundi del nombre anterior, en el centro de todos los códigos QR, en el PNG que se guarda, en la tarjeta del código y en el teléfono de la portada | `QR_LOGO_SRC` seguía en `/worldmap.png`; el fondo blanco de esa imagen, además, cortaba el círculo del centro | El logo oficial, sin tocar el dibujo, al 70 % del círculo |
| 2 | Las esquinas blancas del código, fuera del marco redondeado (2,6 px en `/connect`) | Un cuadrado de esquinas rectas a 4 px de un marco de radio 20. Hacen falta 5,9. Se notó cuando la paleta del 23 de diciembre pasó el marco de blanco a papel | El código trae sus esquinas redondeadas, de tres módulos. Ningún marco lo puede enseñar mal. El margen de lectura no baja de tres módulos |
| 3 | Alrededor del código de entrar, 28 px arriba y 10 a los lados | El relleno no contaba con su ancho | El mismo margen en los tres lados |
| 4 | Ajustes, en el ordenador, con esquinas de 32 px y sombra contra los bordes de la ventana, y el chat asomando por ellas | Resto de cuando el chat era una tarjeta flotante (hasta el 21 de noviembre). El arnés tenía los contenedores viejos y lo escondía | De borde a borde, y el arnés con los contenedores del chat |
| 5 | Los 15 desplegables de la app sin flecha. El del idioma, en todas las páginas | `appearance: none` para los campos de texto incluía `select` | Fuera de esa regla; el del idioma lleva la suya |
| 6 | La bandeja de stickers sin un solo sticker con el móvil tumbado o la letra al 200 % | La nota de abajo ocupaba todo el alto | Ahí la nota va al final de la lista. La de los GIF, que dice adónde va la búsqueda, se queda siempre |
| 7 | El tablero de la comprobación humana, 1,4 px fuera de su marco | 220 px dentro de una caja de 220 con borde | Caja de 222 |
| 8 | En «Cómo funciona», cinco apps con una flecha gris por icono | El servicio de iconos contesta con un dibujo comodín, que sí carga, y la letra de repuesto no salía | Esas cinco enseñan su letra |
| 9 | En ruso, textos fuera de la pantalla a 320 px en `/brief`, `/security` y `/alpha` | Columnas `1fr`, título fijo y un botón que no partía línea | `minmax(0, 1fr)`, tamaño según el ancho, dos líneas |
| 10 | Trozos en inglés en las otras cuatro lenguas: los rótulos de las tablas en el móvil, `/protocol`, una columna de `/brief`, los paquetes de stickers | La traducción existía y no se pedía; 14 textos no la tenían | Pedidas, y escritas las 14 |
| 11 | En `/connect`, «Usa tu móvil» estrujado en una columna de una letra al 200 % | Icono y flecha a los lados en 195 px | Debajo del icono, sin flecha |

**Archivos publicados que se quitan:** los tres del mapamundi (uno se llamaba `mark-96.webp`), un icono morado anterior, dos capturas de un producto anterior que nadie usaba y `wallets/trust.png`, que era una página web guardada como imagen. Las direcciones de los cuatro primeros llevan al logo actual (`lib/brand/retired.json`).
**En el repositorio:** la tarjeta para redes, que aún decía la dirección antigua de GitHub, y las dos capturas del dossier con la marca anterior, hechas de nuevo.

## Superficies protegidas

Cambian tres, y son lo que el operador ha pedido cambiar: `BrandedQr.tsx`, `HumanIdCard.tsx` y `HumanIdCard.module.css`. Los otros 33 hashes son los mismos. El dibujo del logo no se ha tocado: `ledger-chat-logo.test.ts` pasa sin cambios.

## El código se lee

- Decodificador de OpenCV (WeChat) sobre las capturas: el de entrar, el personal, el de la dirección, el de cobro, el de invitación, el de `/brief` y el PNG guardado, todos a tamaño real y al 40 %.
- 40 códigos al azar, a seis tamaños, con el logo antiguo y con el nuevo: **el mismo resultado, 200 de 240 los dos.** Los 40 que faltan son los de entrar por debajo de 140 px.

## Falsas alarmas, miradas una a una

- `h-appeal`, texto cortado abajo: el arnés no deja bajar. En `/support` se llega hasta el botón.
- Iconos de DuckDuckGo: esta máquina no tiene salida a ese servicio. En producción cargan (mirado el 30-12).
- Contraste en la portada: letra papel sobre la sección de tinta, que se pinta en otra capa.

## No verificado

- **Ningún teléfono de verdad**, ni Safari ni Firefox: la flecha nativa de los desplegables y el código en un iPhone, sobre todo.
- La app instalada después de publicar, y `/brief` impreso.
- Las 14 traducciones nuevas las ha escrito un modelo; no las ha leído un nativo.
- Las pantallas que necesitan una cuenta real con datos: se han mirado las del arnés, no todos los estados.

## Para el operador

1. El navegador de quien abre «Cómo funciona» pide siete iconos a DuckDuckGo, y ningún documento de `/docs` lo dice. O se guardan aquí, o se cuenta en `/docs/data-inventory`.
2. Volver a subir `assets/launch/social-preview.png` en GitHub (Settings → General → Social preview): la de ahora lleva la dirección antigua.
3. La Parte 7 del prompt: cuatro comprobaciones con un iPhone y un Android.
