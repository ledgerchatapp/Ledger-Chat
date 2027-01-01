# Chats vivos: qué está comprobado y qué no (1-1-2027)

El operador pidió integrar entero `docs/plan/PROMPT_CHATS_VIVOS_2027-01-01.md`. Está escrito y **apagado**: `NEXT_PUBLIC_LIVING_CHATS` vacío deja la app como estaba. Diseño: `docs/design/LIVING_CHATS.md`.

## Lo primero que falta: F0

**Ningún trabajo se ha hecho todavía con Anthropic de verdad.** Hace falta una clave y gastar menos de 0,50 $, y eso es del operador. Hasta entonces, todo lo de abajo se ha probado contra un Anthropic de mentira escrito con las formas del SDK oficial (`@anthropic-ai/sdk` 1.25.0). En el ordenador del agente:

```sh
ledgerchat-agent works-key            # pega la clave; la comprueba antes de guardarla
ledgerchat-agent works-try start      # enseña qué va a pedir y cuánto puede costar; solo sigue con YES
#   apaga el ordenador diez minutos
ledgerchat-agent works-try collect    # lo encuentra, enseña el resultado y el coste, y lo borra
```

Sale bien si dice `State: idle (end_turn)`, enseña tres parques con su fuente y termina en `Erased from Anthropic: yes`. Si no, no se enciende nada y se me dice qué salió.

## Comprobado

| Qué | Con qué |
|---|---|
| Los dos fallos de partida, reproducidos antes y arreglados: un encargo ya no rechaza una aprobación abierta, y un encargo largo llega entero | `packages/ledgerchat-agent/test/works.test.js`, 1 y 2. Quitando el arreglo fallan 35 de las 49 pruebas |
| Un trabajo no se paga dos veces. Se mata el programa antes y después de **cada** escritura en el disco, y se pierde la respuesta de la creación | Las mismas, 13 a 16. Sin la búsqueda por marca fallan la 13 y la 16 |
| De noche, cero mensajes, también si el ordenador se reinicia a mitad, si una tarea acaba o si un trabajo termina a las 7:59. A la hora, uno | Las mismas, 26 a 33, con reloj simulado |
| «Me voy a dormir» es lo último que se dice despierto. En la revisión se vio que, durante los cinco minutos siguientes, una tarea del ordenador aún podía escribir; corregido | La 27, que falla sin el arreglo |
| El cambio de hora de marzo y de octubre | `test/unit/works/board.test.ts` |
| Los ocho ataques de la sección 6 del plan | `works.test.js`, 34 a 38 |
| Lo que escribe el móvil lo lee el paquete real, y al revés: emoji, espacios en los cortes, ruso, chino, hebreo | `test/unit/works/protocol.test.ts` |
| De un chat a un resultado, con las pantallas reales a un lado y el agente real al otro: pedir, avanzar, decidir, leer y borrar | `test/unit/works/host.dom.test.ts` |
| Ni el agente ni Anthropic reciben el nombre, la dirección ni el chat | La misma: se busca en todo lo que sale |
| Sin un trabajo, la fila de un chat es la misma, byte a byte | La misma |
| Un navegador no puede abrir la sesión: 405 en `/v1/sessions` y `/v1/agents` | `node scripts/ops/anthropic-cors.mjs`, contra Anthropic de verdad |
| Cómo se ve a 390 y a 320 px | `node scripts/design/preview/build.mjs scripts/design/preview/entries/works.tsx` y `shot.py`, mirado en español |

| El paquete del agente entero | `npm test` en `packages/ledgerchat-agent`: 200 pasan, 0 fallan, 2 se saltan (piden el motor real y Claude Code) |
| Lo demás de la app | `npx vitest run`: 9.778 pasan. Fallan 16 archivos, todos porque aquí falta el cliente de Prisma; ninguno es de esta rama |
| Los controles | `check:patterns`, `check:copy`, `check:brand`, `check:merge` y `env-inventory --check`, en verde. `check:chrome` da los dos avisos que ya daba `main`. ESLint sin errores; `tsc` sin ninguno en los archivos tocados |

## No comprobado

- **Anthropic de verdad** (F0): ni los nombres de los estados en una sesión real, ni el evaluador, ni cuánto tarda en aparecer el archivo, ni el coste.
- **Un mensaje por la red de verdad** entre el móvil y el agente con esta gramática.
- **Un teléfono.** Ni iPhone ni Android.
- **La imagen de contenedor:** escrita, sin construir; aquí no hay servicio de Docker.
- **`next build` y los tipos de Prisma:** este entorno no puede descargar los motores de Prisma. Los comprueba la CI.
- **WebKit y Firefox.**
- Los textos en alemán, ruso y chino no los ha leído nadie que los hable.
- Las diez personas y las dos semanas de la sección 7 del plan.

## Además

`main` traía cuatro líneas de una fusión en `CHANGELOG.md` y `EXECUTION_LEDGER.md`, y `test/unit/ops/merge-leftovers.test.ts` fallaba. Se han quitado esas cuatro líneas y nada más: no había texto repetido alrededor.
