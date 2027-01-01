# El modo oscuro, opcional (1-1-2027)

Revisión interna, no una auditoría externa. El encargo: `docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md`, Encargos 2 a 4. La decisión: `docs/plan/DECISIONES_2027-01-01.md`, D-2 a D-4. Cómo funciona: `docs/design/DARK_MODE.md`.

## Qué cambia para quien usa la app

- En Ajustes › Apariencia del chat hay dos dibujos, claro y oscuro. Al pie de las páginas públicas, un interruptor.
- Nadie lo ve si no lo enciende: claro es lo que hay por defecto, también con el teléfono en oscuro.
- La elección va con la cuenta a los demás dispositivos. La hecha sin haber entrado pasa a la cuenta al abrirla.
- En oscuro el logo es Noche: en la app, en la pestaña y en la pantalla de apertura.

## Qué se ha medido

| Qué | Cómo | Resultado |
|---|---|---|
| Las 136 pantallas en oscuro, en móvil (390 × 844) | `scripts/ui/dark-audit.mjs` sobre la compilación de producción: cada texto contra el fondo que tiene debajo, con el peor punto de cada degradado | 8613 textos. 133 pantallas sin ningún aviso; 3 con aviso, explicadas abajo |
| Las mismas en ordenador (1440 × 900) | Igual | 10 210 textos. Las mismas 3 |
| Que claro no cambia, en las hojas de estilo | `test/unit/theme/light-stays.test.ts`: deshace lo que hace la compilación y compara, hoja por hoja | Los mismos colores en todas |
| Que claro no cambia, en pantalla | 272 capturas antes y después (136 pantallas, dos tamaños), píxel a píxel | 231 idénticas. De las otras 41, unas cambian solas entre dos capturas de la misma versión (animaciones, la hora, el menú que aparece) y las demás cambian por lo que se dice abajo |
| Sin destello al abrir | Primer pintado de una página nueva con el modo guardado | Ya es oscuro |
| Entre pestañas | Cambiar en una con otra abierta | La otra cambia sola |
| Con el teclado | Flechas en Ajustes; el interruptor del pie, con 44 px de alto | Funciona |
| Al imprimir en oscuro | Estilos de impresión | Papel claro |
| Errores de la página al cambiar | Consola del navegador, todo el recorrido | Ninguno |
| Peso | `scripts/ui/mobile-budget.mjs` y `scripts/perf/bundle-budget.mjs --check` | CSS de la portada: 58 KB, límite 68. Las 15 páginas con límite, dentro |

Las 3 pantallas con aviso:

- `/beta`: la palabra «Holder» del pase de invitación da 4,0 a 1. La tarjeta siempre es oscura, y es la misma en los dos modos: no la cambia este trabajo.
- `/play`: el texto de Overlap va sobre su cielo dibujado, que la herramienta no ve. Mirado en la captura: se lee.
- La tarjeta de reunión enviada por uno mismo: se queda clara a propósito, como el botón principal.

## Lo que sí cambia en claro

- El texto citado dentro de un mensaje propio pasa del 70 % al 85 %. Con el tema Tinta daba 4,0 a 1.
- La imagen de la pantalla de apertura es ahora el dibujo mismo, dentro del HTML: un archivo menos que cargar.
- «Apariencia del chat» tiene una fila más, y la guía, la página de marca y el registro público de cambios lo cuentan.

## Lo que ha salido por el camino

1. **La caché de compilación.** Una hoja de estilo que nadie había tocado volvía de una compilación anterior, y su pantalla se quedaba clara. En el despliegue habría pasado lo mismo. La clave de la caché lleva ahora la paleta.
2. **Una medida que no miraba los degradados** decía que todo estaba bien con los paneles de Ajustes en claro. Ahora cuenta el peor punto de cada uno.
3. **El servidor no podía importar el interruptor** por un hook de React. Ni los tipos ni las pruebas lo decían: lo dijo abrir la página.
4. **Elegir en Ajustes dejaba una marca** por la que, más tarde, ese dispositivo habría impuesto su elección a otro. Corregido antes de salir.
5. **El logo de Google Play** tiene las letras grises y solo hay archivo para fondo claro: en oscuro va sobre un trozo de papel.

## Lo que no se toca

- Los 36 archivos de la wallet privada y el carné (`protected-surfaces.json`): mismas huellas. Se ven en oscuro porque cambia la hoja de estilo.
- `keys.ts`, `passkey.ts`, la derivación de cuentas, los topes, los textos legales.

## No verificado

- **Ningún teléfono.** Tampoco Safari ni Firefox: en esta máquina solo hay Chrome.
- **La ventana de conexión de Reown en oscuro.** Se le pasa el modo, pero aquí la red no deja abrirla.
- **Con una cuenta real**, en dos dispositivos. El paso a la cuenta está probado contra el motor de ajustes, no contra el servidor en producción.
- El iPhone Duo de la portada y `landing/duo/film.mp4` enseñan la app en claro, también en oscuro.
- La app de Android: la pantalla de llamada nativa (`CallActivity.java`) tiene sus propios colores, que no cambian.
- Las frases nuevas en alemán, ruso y chino las ha escrito un modelo; no las ha leído un nativo.
