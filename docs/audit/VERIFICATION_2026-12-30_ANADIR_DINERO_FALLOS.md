# Añadir dinero: qué pasa cuando algo falla (30-12-2026)

Revisión interna, no una auditoría externa. Medido sobre `main` en `c74f8c492` y puesto después sobre `7c6caeb53`, rama `claude/anadir-dinero-seguridad`. El método y todas las situaciones: `docs/plan/PROMPT_ANADIR_DINERO.md`.
**Sigue apagado** (`NEXT_PUBLIC_ADD_MONEY`). No se ha enviado ninguna transacción real.

## El resultado

| | Antes | Después |
|---|---:|---:|
| Un depósito hace unas 35 preguntas. Cada una se rompe de tres maneras: ¿se cumple que la pantalla no miente, que lo enviado se encuentra y que nada sale dos veces? | **60 de 102** casos rompían algo | **0 de 105** |
| De esos, los que decían «no se ha hecho» **cuando el dinero ya había salido** | 6 | 0 |
| Situaciones de pantalla con la conexión mala (`screen-failures.dom.test.ts`) | 16 de 17 mal | 0 de 17 |
| Defectos puestos a propósito que notan las pruebas | | 35 de 35 |
| Pantallas medidas: 32 estados, 5 idiomas, 3 anchos | 2 avisos cortados en español a 390 px | 5 de 480, todas por un saldo de 123 millones de USDC a 320 px |

Las 102 y las 105 no son el mismo número porque el código nuevo hace una pregunta más: la hora de Ethereum.
La batería completa: 8.702 pruebas pasan. Ocho archivos fallan igual en `main` en la misma máquina, donde no se puede generar el cliente de Prisma, y por lo mismo hay 536 errores de tipos antes y 536 después: ninguno en estos ficheros.
En la primera vuelta del sabotaje se notaron 27 de 32. Se escribieron las cinco pruebas que faltaban, y tres defectos más.

## Lo que se encontró y se arregló

| # | Qué pasaba | Daño |
|---|---|---:|
| 1 | **Un depósito hecho desaparecía de la pantalla** si, pasado un día, Aztec no contestaba y el servidor de Ethereum ya no guardaba el registro | 5 |
| 2 | Lo que se daba por perdido no volvía a la lista aunque Ethereum lo enseñara | 5 |
| 3 | Si el dispositivo se quedaba sin espacio justo después de enviar, decía «no se ha hecho, tus USDC siguen ahí» | 5 |
| 4 | Si tras enviar no se descargaba un trozo de la página, el aviso que salía terminaba en «no se ha enviado nada» | 5 |
| 5 | Una wallet que contesta con algo que no es una transacción dejaba la lista ilegible para siempre | 5 |
| 6 | Una lista ilegible no tenía salida: ni depósitos nuevos ni terminar los que había | 5 |
| 7 | Una wallet del móvil que no contesta dejaba la pantalla esperando sin fin, también si el depósito ya estaba en Ethereum | 4 |
| 8 | Si Shield subía la comisión, la pantalla pedía «mira el importe nuevo» y enseñaba el viejo: no había forma de seguir | 4 |
| 9 | El tope de 100 se calculaba con el saldo anterior cuando el de ahora no se podía leer | 4 |
| 10 | Con el reloj del dispositivo mal, Shield no aceptaba el inicio de sesión; y al corregirlo, el último paso podía quedar cerrado meses | 4 |
| 11 | Al cambiar de cuenta, una respuesta lenta enseñaba el saldo o los depósitos de la otra | 4 |
| 12 | La página podía recargarse sola, o la wallet privada cerrarse, mientras la persona firmaba en otra app | 4 |
| 13 | Con más de diez depósitos, uno sin terminar podía quedar fuera de la lista | 4 |
| 14 | Al caerse la conexión salían textos técnicos en inglés, sin decir dónde estaba el dinero | 4 |
| 15 | Dos pestañas podían llevar un depósito cada una hasta el final de las firmas | 4 |
| 16 | El botón se quedaba cerrado sin decir por qué, y no se volvía a leer lo que faltaba | 3 |
| 17 | Una wallet bloqueada, en otra red o con otra pregunta abierta obligaba a esperar un cuarto de hora sin motivo | 3 |
| 18 | Después de un «no», Shield retenía la autorización media hora. Ahora el siguiente intento usa la que ya dio | 3 |
| 19 | «Sin confirmar» se quedaba en pantalla después de confirmarse, y el último paso ya no salía solo | 3 |
| 20 | Una pregunta sin respuesta hacía buscar en Ethereum cada 15 segundos para siempre, y con conexión lenta las preguntas se amontonaban | 2 |
| 21 | Nuestro servidor leía entera cualquier respuesta de Shield, por grande que fuera | 2 |
| 22 | Los avisos bajo el importe se cortaban con puntos suspensivos; al 150 % de letra, una etiqueta pisaba el saldo | 2 |

La comprobación de seguridad de `main`, en rojo por `Fr.random()` en `claim.ts`, la arregló #1012.

Ninguno permitía a un tercero llevarse dinero. Los de daño 5 lo dejaban escondido o contaban mal dónde estaba.

## Cambios en pruebas que ya existían

Se corrigen cinco que daban por bueno lo que aquí se arregla: el depósito que se daba por perdido con el recibo todavía en Ethereum (`wallet.test.ts`), la falta de conexión que se achacaba a Shield (`shield-api.test.ts`), y dos nombres de aviso en tres pruebas de `deposit.test.ts`. Ninguna se quita.

## No verificado

- **«Add money preflight» nunca ha pasado entero.** Tres de sus cuatro líneas pasan. La que falta pide registros antiguos, y el servidor público de Ethereum contesta que hacen falta credenciales. **La app hace esa misma pregunta antes de cada depósito: si el servidor de producción contesta igual, no podrá depositar nadie.** No se ha comprobado cuál usa producción. El flujo ya acepta el secreto `ETH_RPC_URL`.
- `verifiedOnChain` está en `true` por lo leído desde un navegador el 30-12, no por esa comprobación.
- Que Shield acepte a una persona real desde ledgerchat.org, y un depósito real de principio a fin.
- Un móvil real, y las wallets de Ethereum una a una. Las pantallas son de Chrome con datos de ejemplo.
- La pantalla con un lector de pantalla.
- Dos fallos independientes a la vez. `every-call.test.ts` rompe una pregunta, o todas desde una en adelante.

## Riesgos que quedan

Los de `VERIFICATION_2026-12-30_ANADIR_DINERO.md`, y dos más: si se aprueba y no se deposita, el contrato de Shield queda con permiso por ese importe exacto (100 USDC como mucho); y dos dispositivos a la vez pueden hacer un depósito cada uno. Los dos llegan.
