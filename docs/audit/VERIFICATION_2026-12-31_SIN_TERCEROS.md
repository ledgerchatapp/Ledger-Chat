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

**Primer ensayo (trabajo 164076508156, versión `3a09052`): la gente, bien; el servidor, no.**

| Qué | Resultado |
|---|---|
| Las dos personas, con la salida cerrada | 13 comprobaciones de 13: mensajes, archivo y llamada |
| Intentos de salir de los servidores | **55, todos del contenedor de la app.** El trabajo se puso en rojo, que es para lo que está |

**Quién era.** `lib/priceHelper.ts` abría una conexión con Binance dos segundos después de cargarse, y la volvía a abrir siempre. Next.js carga todas las rutas al arrancar, así que cada servidor de Ledger Chat, también los de otras organizaciones, recibía todo el día los precios de todo el mercado sin que nadie los mirase. No mandaba nada de nadie, pero le decía a Binance qué servidores existen y desde cuándo.

**Ahora** un precio se pide cuando alguien lo necesita y se guarda quince segundos. `test/unit/soberania/on-load.test.ts` lee todos los archivos del servidor y se pone en rojo si alguno hace algo fuera solo por cargarse: con el código de antes falla y señala esa línea.

No está probado que los 55 fueran suyos: el registro guardaba direcciones y no nombres. Desde ahora guarda también los nombres que se buscaron, y el resultado del segundo ensayo está en el PR.

## Lo que cuesta

**Si nuestro relay cae, no empieza ninguna llamada nueva** hasta que vuelve. Las que están en curso siguen. Antes, la app se iba a la nube de PeerJS, pero no todos a la vez: sonaba y no conectaba. Un segundo relay en otra empresa es lo que falta, y así lo dice la documentación.

## No verificado

- Un móvil real, y dos personas llamándose con esta versión.
- Las variables de producción. La documentación dice que las llamadas usan nuestro relay desde el 22 de noviembre; el servidor por defecto es ese mismo.
- Quien tenga abierta la app de antes sigue como estaba hasta que recargue.
- Los textos en alemán, ruso y chino no los ha leído un nativo.
- La Política de privacidad nombra a más empresas de las que oyen algo. Propuesta: `docs/legal/PROPOSAL_2026-12-31_TERCEROS_FUERA.md`.
