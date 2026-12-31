# Verificación, 31 de diciembre de 2026: cuatro que ya no oyen nada, y una lista que no deja entrar a otros

Filas B0-03, B2-01, B4-02 y B4-06 del prompt 2 de soberanía, y parte de B2-03. Revisión interna.

| Quién | Qué oía | Ahora |
|---|---|---|
| Nube pública de PeerJS | Qué cuenta abría el chat, cuando nuestro relay no contestaba o si faltaba su variable | Nada. La app usa siempre un servidor nuestro. Decisión D-04, cerrada (`docs/runbooks/senal-propia.md`) |
| Google (STUN) | La dirección IP de quien iba a llamar, si no había relé | Nada. Queda Cloudflare, que ya llevaba las llamadas, o el nuestro con `NEXT_PUBLIC_STUN_URLS` |
| OpenStreetMap | El lugar y la IP de cualquiera que viera una ubicación en un chat, sin tocar nada | Solo si alguien toca la tarjeta para abrir el mapa |
| DuckDuckGo | La IP de quien llegaba al final de la portada. No lo decía ningún documento | Nada |

**Además:** `/api/link-preview` daba una dirección de Google para las webs sin icono. Ya no la da; la app no la dibujaba.

**La lista.** `scripts/soberania/dependencias.mjs` lee el código y lo compara con `lib/privacy/outside.json`: 20 de fuera nombrados en el código y 12 alrededor, con su nivel. Un nombre nuevo sin apuntar pone la prueba en rojo, y uno que ya no se usa también. Los enlaces no cuentan: no preguntan nada hasta que alguien los abre. La página es `docs/plan/soberania/DEPENDENCIAS.md`. Al escribirla aparecieron dos que nadie tenía apuntados: MoonPay y la puerta de la base de datos de Railway.

## Comprobado

| Qué | Cómo |
|---|---|
| Con el código de antes, las pruebas nuevas fallan | 9 en rojo. Con el nuevo, ninguna |
| PeerJS usa nuestro servidor con cualquier variable, vacía o mal escrita | Con la biblioteca de verdad: su `options.host` no es el suyo en ninguno de los 8 casos. Sin servidor, sí lo es: es el control |
| Ver una ubicación no pide nada | La burbuja real, dibujada; y una captura en Chrome a 390 px con cero peticiones |
| La prueba de la lista ve un nombre nuevo escrito de veintiséis maneras, y no cuenta los enlaces ni los comentarios | `test/unit/soberania/dependencias.test.ts` |

## Lo que encontró un revisor que no conocía el razonamiento

Antes de subirlo, y ya arreglado:

- **Con el relay mudo, al otro móvil le sonaba, no conectaba y quien llamaba leía «No answer».** El aviso de llamada va por el chat y salía sin comprobar que el servidor nos hubiera dejado entrar. Ahora no sale: se lee «Calling is reconnecting. Try again in a moment.».
- La lista de dominios se esquivaba con código corriente: un nombre partido por una variable, `//dominio`, una hoja de estilos, `fetch` con una constante en una página.
- Un servidor de llamadas mal escrito mandaba en silencio a la gente de otra organización al nuestro. Ahora para la compilación (`scripts/signal-host.js`).
- La propuesta para la Política callaba que Cloudflare ve la dirección IP también en las llamadas directas. Corregida.
- Cuatro documentos seguían hablando de la nube de PeerJS.

## El día sin nadie

`scripts/soberania/sin-nadie.sh` cierra la salida de todos los servidores y las dos personas del ensayo de siempre se escriben, se mandan un archivo y se llaman. Después cuenta quién ha intentado salir, y hace un intento a propósito para saber que lo habría visto. Va en «A server of one's own», en GitHub.

**La gente, bien desde la primera vez:** 13 comprobaciones de 13 con la salida cerrada: mensajes, archivo y llamada. **El servidor, no,** y el trabajo se puso en rojo, que es para lo que está:

| Ensayo | Intentos del servidor | Quién era | Ahora |
|---|---|---|---|
| Primero (`3a09052`) | 55 | **Binance**, 44 de ellos. `lib/priceHelper.ts` abría una conexión dos segundos después de cargarse, y Next.js carga todas las rutas al arrancar. Cada servidor recibía todo el día los precios de todo el mercado sin que nadie los mirase | Un precio se pide cuando alguien lo necesita |
| Segundo (`363f0de`) | 11 | **Un nodo público de Aztec**, 8: la vigilancia le preguntaba cada cinco minutos, también donde no hay wallet. **Prisma**, 3: su programa avisa en cada arranque de qué versión, qué sistema y qué orden, con una marca de la instalación | Un servidor propio no pregunta por Aztec. Prisma no recibe nada, tampoco de ledgerchat.org |
| Tercero | En el PR | | |

Nada de eso llevaba datos de personas. Sí decía a tres empresas qué servidores existen y desde cuándo.

**Para que no vuelva:** `on-load.test.ts` lee todos los archivos del servidor y se pone en rojo si alguno hace algo fuera solo por cargarse. `own-server-asks-nobody.test.ts` pone en marcha la vigilancia de un servidor propio y mira que no pregunte a nadie. Las dos fallan con el código de antes. Y el ensayo entero se repite en GitHub.

## Lo que cuesta

**Si nuestro relay cae, no empieza ninguna llamada nueva** hasta que vuelve. Las que están en curso siguen. Antes, la app se iba a la nube de PeerJS, pero no todos a la vez: sonaba y no conectaba. Un segundo relay en otra empresa es lo que falta, y así lo dice la documentación.

## No verificado

- Un móvil real, y dos personas llamándose con esta versión.
- Las variables de producción. La documentación dice que las llamadas usan nuestro relay desde el 22 de noviembre; el servidor por defecto es ese mismo.
- Quien tenga abierta la app de antes sigue como estaba hasta que recargue.
- Los textos en alemán, ruso y chino no los ha leído un nativo.
- La Política de privacidad nombra a más empresas de las que oyen algo. Propuesta: `docs/legal/PROPOSAL_2026-12-31_TERCEROS_FUERA.md`.
