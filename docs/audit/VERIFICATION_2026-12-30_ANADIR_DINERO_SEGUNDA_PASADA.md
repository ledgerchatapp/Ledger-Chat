# Añadir dinero, segunda pasada: dos cosas que fallan a la vez (30-12-2026)

Revisión interna, no una auditoría externa. Sobre `main` en `843cf8fa0`, rama `claude/anadir-dinero-segunda-pasada`. Sigue a `VERIFICATION_2026-12-30_ANADIR_DINERO_FALLOS.md`, con los encargos 1 y 2 de `docs/plan/PROMPT_ANADIR_DINERO.md`.
**Sigue apagado** (`NEXT_PUBLIC_ADD_MONEY`). No se ha enviado ninguna transacción real.

## El resultado

| | Antes | Después |
|---|---:|---:|
| Lo que se dice al fallar, dentro de la parte visible de la hoja (12 casos: 3 tamaños de pantalla, Chrome) | **0 % en 11, 8 % en uno** | 100 % en los 12 |
| Situaciones nuevas, con su prueba | @FALLAN@ de @TODAS@ fallaban | 0 |
| Dos preguntas de un depósito que fallan sin relación entre sí, en un intento o en dos seguidos | Una tanda de 1.400 encontró un fallo | 0 de 1.400, con otras parejas |
| La página se cierra en cada una de las preguntas de un depósito | – | Se cumple en todas |
| Defectos puestos a propósito que notan las pruebas | – | @SAB@ |
| Pantallas medidas: 20 estados, 5 idiomas, 3 anchos | – | 0 de 300 con algo cortado o salido |

## Lo que se encontró y se arregló

| # | Qué pasaba | Daño |
|---|---|---:|
| 1 | **Cerrar sesión borraba los depósitos en camino.** Los confirmados se vuelven a encontrar en Ethereum; uno sin confirmar se perdía de vista, y se podía hacer otra vez | 5 |
| 2 | **Con el dispositivo sin espacio, el último paso no se podía hacer,** y además decía «el depósito no se ha hecho, tus USDC siguen ahí» | 5 |
| 3 | Sin espacio, un depósito encontrado en Ethereum no se enseñaba, y una lista rota no se podía rehacer | 5 |
| 4 | **Lo que se decía al fallar quedaba fuera de la vista.** Se pulsaba el botón y no pasaba nada a la vista | 4 |
| 5 | Con un depósito sin confirmar, un segundo intento sin conexión decía «tus USDC siguen en tu billetera» | 4 |
| 6 | Si el nodo de Aztec aceptaba la pregunta y no contestaba nunca, la pantalla esperaba sin fin | 4 |
| 7 | Cancelar el depósito en la wallet con la página cerrada lo dejaba «en camino» un día entero, sin poder hacer otro | 4 |
| 8 | Una búsqueda empezada antes podía deshacer un depósito que otra pestaña acababa de terminar | 4 |
| 9 | Un solo registro mal formado de un servidor de Ethereum escondía todos los depósitos | 4 |
| 10 | Un depósito rechazado, o dado por perdido, desaparecía de la lista sin una palabra | 3 |
| 11 | El último paso, enviado y sin confirmar, se volvía a ofrecer en el mismo momento: se podía pagar la comisión dos veces | 3 |
| 12 | Sin Fee Juice para el último paso no se decía dónde estaba el dinero, ni había botón para añadirlo | 3 |
| 13 | **Cualquiera podía cerrarle a otro el formulario** mandándole una millonésima de USDC con un dato que es público en Ethereum | 3 |
| 14 | «No disponible en tu país», «verifica tu documento» y «está apagado» se leían como «Shield no responde» o «vuelve a iniciar sesión» | 3 |
| 15 | Un permiso de Shield para 10 USDC no servía para un segundo intento de 8: media hora de espera | 3 |
| 16 | Al abrir otra cuenta privada, se podía leer el saldo de la nueva para el depósito de la anterior, y en pantalla salía lo de una bajo la otra | 3 |
| 17 | Un servidor de Ethereum con una hora de retraso se daba por bueno | 3 |
| 18 | **De la pasada anterior:** con ese servidor atrasado y el reloj del dispositivo bien, el inicio de sesión llevaba la hora mala. Lo introdujo #1015 | 3 |
| 19 | Fallos de Ethereum en las palabras de su librería, en inglés y con direcciones; y respuestas vacías, con errores de programación | 3 |
| 20 | Un importe como «1.000» o con siete decimales cerraba el botón sin decir por qué | 3 |
| 21 | En los navegadores de dentro de otras apps, si los cerrojos no funcionan, no se podía depositar | 3 |
| 22 | Si la lista se rompía mientras se preguntaba a la wallet, el depósito se daba por parado | 3 |
| 23 | Una aprobación lenta se daba por fallida, cancelar se leía como «Ethereum lo ha rechazado», y una comisión que bajaba, como «no se podría cobrar» | 2 |
| 24 | «Llega en 15 a 50 minutos» y «el último paso no ha salido» seguían en pantalla con el dinero ya dentro | 2 |
| 25 | Sin marcar la casilla, nada decía que faltaba eso; y atrasar el reloj del dispositivo podía parar las lecturas | 2 |

El 13 es el único que podía provocar otra persona. No quita dinero: lo regala. Los demás hacen falta dos cosas mal a la vez, o una mala y un gesto normal de la persona.

## Visto y no tocado, porque es de otra función

- **Cerrar sesión borra también los depósitos de Fee Juice y de Oxide en camino** (`hl.aztec.feejuice.claims.*`, `hl.oxide.deposits.*`). Los dos saben volver a encontrarlos en Ethereum si ya están confirmados y el servidor da registros antiguos. Fee Juice está encendido hoy. Se arregla igual que el 1, en `WALLET_RECORD_PREFIXES`; no se ha hecho sin preguntar.

## No verificado

Lo mismo que en la primera pasada: si el servidor de Ethereum de la app da registros desde el bloque 26578000, Shield con una persona real, un depósito real, un móvil real y un lector de pantalla. Y además:

- Una actualización de Aztec, o un cambio de los contratos fijados, con depósitos en camino: el código nuevo ya no miraría el contrato viejo. Antes de cualquiera de las dos hay que pasar a `finish` y esperar a que no quede ninguno (`ADD_MONEY.md`).
- Tres fallos a la vez.
