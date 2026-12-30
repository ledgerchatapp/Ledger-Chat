# Añadir dinero, segunda pasada: dos cosas que fallan a la vez (30-12-2026)

Revisión interna, no una auditoría externa. Sobre `main` en `67f1f4245`, rama `claude/anadir-dinero-segunda-pasada`. Sigue a `VERIFICATION_2026-12-30_ANADIR_DINERO_FALLOS.md`, con los encargos 1 y 2 de `docs/plan/PROMPT_ANADIR_DINERO.md`.
**La función se encendió en producción mientras se hacía esta pasada** (#1023): lo de la columna «Antes» es lo que hay allí hasta que esto se despliegue. A las 14:11 UTC la app que se sirve decía `finish`: sin depósitos nuevos. No se ha enviado ninguna transacción real.

## El resultado

| | Antes | Después |
|---|---:|---:|
| Lo que se dice al fallar, dentro de la parte visible de la hoja (12 casos: 3 tamaños de pantalla, Chrome) | **0 % en 11, 8 % en uno** | 100 % en los 12 |
| Situaciones nuevas, con su prueba (`combined`, `screen-combined`), contra el código de `main`, cada una sola | **52 de 68 fallaban** | 0 |
| Saber qué depósitos hay, en el servidor real de la app («Add money preflight», ejecuciones 52761281801 y 52764312888) | **11,1 s, cada vez** | 12,5 s la primera, 0,2 s las siguientes |
| Lo mismo si un servidor contesta a todo de una vez y tarda 11 s (servidor local, el cliente de la app) | 48,7 s, cada vez | 13,6 s la primera, 1,6 s las siguientes |
| Dos preguntas de un depósito que fallan sin relación entre sí, en un intento o en dos seguidos | Una tanda de 1.400 encontró un fallo | 0 de 2.800, con otras parejas |
| Lo mismo en el último paso: cada pregunta, y las 448 parejas | – | 0 |
| La página se cierra en cada una de las preguntas de un depósito | – | Se cumple en todas |
| Defectos puestos a propósito que notan las pruebas | – | 66 de 66. A la primera, 60: los otros seis pidieron una prueba nueva o más exigente |
| Pantallas medidas: 45 estados, 5 idiomas, 3 anchos | – | 0 de 675 con algo cortado o salido |

## Lo que se encontró y se arregló

| # | Qué pasaba | Daño |
|---|---|---:|
| 1 | **Cerrar sesión borraba los depósitos en camino.** Los confirmados se vuelven a encontrar en Ethereum; uno sin confirmar se perdía de vista, y se podía hacer otra vez | 5 |
| 2 | **Con el dispositivo sin espacio, el último paso no se podía hacer,** y además decía «el depósito no se ha hecho, tus USDC siguen ahí» | 5 |
| 3 | Sin espacio, un depósito encontrado en Ethereum no se enseñaba, y una lista rota no se podía rehacer | 5 |
| 4 | **Lo que se decía al fallar quedaba fuera de la vista.** Se pulsaba el botón y no pasaba nada a la vista | 4 |
| 5 | Con un depósito sin confirmar, un segundo intento sin conexión decía «tus USDC siguen en tu billetera» | 4 |
| 6 | Si el nodo de Aztec aceptaba la pregunta y no contestaba nunca, la pantalla esperaba sin fin, también para enseñar la lista | 4 |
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
| 26 | **Buscar los depósitos anteriores empezaba de cero cada vez.** Son 20 preguntas y 11 segundos con la conexión de un servidor, una pregunta más cada día y cuarto. La pantalla abandonaba a los 60 y volvía a empezar: con una conexión seis veces más lenta, la lista no llegaba nunca y no se podía depositar | 4 |

El 13 es el único que podía provocar otra persona. No quita dinero: lo regala. Casi todos los demás piden dos cosas mal a la vez, o una mala y un gesto normal de la persona. El 4 y el 26 no pedían nada: pasaban siempre.

Del 26: el preflight preguntaba con un cliente que espera 30 segundos por pregunta, y la app espera 10: su verde no decía si en la app funcionaba. Ahora pregunta con el código y la espera de la app, y funciona. La búsqueda (`search.ts`) va por tramos, recuerda lo leído y sigue donde se cortó; lo que el dispositivo ya sabe se ve al momento.

## Pruebas antiguas que cambian, y por qué

- `wallet.test.ts`: un depósito dado por perdido se enseña ahora como «no se hizo», y no desaparece (10). Y el servidor que vuelve, vuelve también a decir su último bloque: la búsqueda lo necesita.
- `deposit.test.ts`: acepta «no se ha hecho» para lo cancelado (23).
- `failures.test.ts`: el reloj acelerado pasa de 20 a 1.000 ms, porque con la máquina cargada fallaba sin motivo.
- `world.ts`: la cadena de prueba dice empezar en el bloque del que parte la wallet, para que se pregunte por los tramos de verdad.

## Visto y no tocado, porque es de otra función

- **Cerrar sesión borra también los depósitos de Fee Juice y de Oxide en camino** (`hl.aztec.feejuice.claims.*`, `hl.oxide.deposits.*`). Los dos saben volver a encontrarlos en Ethereum si ya están confirmados y el servidor da registros antiguos. Fee Juice está encendido hoy. Se arregla igual que el 1, en `WALLET_RECORD_PREFIXES`; no se ha hecho sin preguntar.

## No verificado

Lo mismo que en la primera pasada: Shield con una persona real, un depósito real, un móvil real y un lector de pantalla. Que el servidor de la app da los registros antiguos ya se sabe (#1023). Y además:

- Una actualización de Aztec, o un cambio de los contratos fijados, con depósitos en camino: el código nuevo ya no miraría el contrato viejo. Antes de cualquiera de las dos hay que pasar a `finish` y esperar a que no quede ninguno (`ADD_MONEY.md`).
- Tres fallos a la vez.
- La primera búsqueda crece unas ocho décimas de tramo al día. Hoy son 19 tramos; en un año, unos 300. La pantalla ya no la abandona, pero tardará más de un minuto. Antes de eso, conviene un servidor que admita el rango entero o guardar hasta dónde se leyó.
