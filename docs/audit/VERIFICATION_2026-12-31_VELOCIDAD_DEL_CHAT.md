# Cuánto tarda el chat de verdad · 31-dic-2026

Revisión interna. Fila VEL-01 de `PROMPT_2_UNIFICADO.md`, y parte de VEL-14.

**Antes no se sabía.** Los arneses dibujan trozos del chat y ninguno dibuja el chat (`LedgerChatV2`). `perf-baseline.yml` decía contar los redibujados «al escribir», y lo hacía en `/chat?e2e=payments`, donde no está.

**Ahora se mide** en la app entera, con su servidor, su base de datos y su motor, que GitHub levanta y tira en 16 minutos. Dos personas se escriben: una en un ordenador y otra en un móvil simulado con la CPU cuatro veces más lenta. Cada tiempo va del toque a lo que se ve.

## La primera medida

Ejecución [53008052296](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/53008052296), con el motor propio y un chat de pocos mensajes. Mitad y peor caso.

| Qué | Ordenador | Meta | Móvil simulado | Meta |
|---|---:|---:|---:|---:|
| **Abrir la app y ver los chats** | 971 · 1.030 ms | 500 | **1.719 · 1.881 ms** | 1.000 |
| **Abrir un chat y ver sus mensajes** | 97 · 115 ms | 100 | **419 · 485 ms** | 200 |
| De la tecla a la letra | menos de 16 ms | 32 | 16 · 24 ms | 50 |
| De «enviar» a ver la burbuja | 39 · 42 ms | 50 | 82 · 98 ms | 100 |
| Hasta que la otra persona lo ve | 185 · 217 ms | 1.000 | 333 · 607 ms | 1.500 |
| El fotograma más largo al desplazarse | 18 ms | 50 | 52 ms | 50 |
| Lo que salta al abrir | 0 | 0,02 | 0 | 0,02 |

**Escribir, enviar y recibir ya están en la meta. Abrir, no:** la app tarda casi el doble de lo que debe en el móvil, y un chat también. Es lo siguiente que hay que arreglar (VEL-02 y VEL-03).

## Que no vuelva atrás

`chat-speed.yml` corre en cada PR que toca lo que dibuja el chat, y cada noche. `perf/chat-budgets.json` tiene los límites: lo medido, con margen para una máquina lenta. Solo bajan.

## Lo que esto no dice

- **No es un móvil.** Una máquina de GitHub con la CPU frenada sirve para comparar un cambio con el anterior.
- Las dos personas están en la misma máquina: en «hasta que la otra persona lo ve» no hay red.
- Un chat con pocos mensajes. Falta la cuenta de 500 chats y 10.000 mensajes: la app frena a quien manda más de cinco en diez segundos.
- Producción usa hoy XMTP y no el motor propio. Lo que se dibuja es el mismo código; lo que llega, no.
- Chromium solo: la llave de acceso de prueba es suya.

## Cuánto baila una medida

Cuatro ejecuciones del mismo chat, en cuatro máquinas de GitHub ([1](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/53008052296), [2](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/53009725525), [3](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/53012989120), [4](https://github.com/ledgerchatapp/Ledger-Chat/actions/runs/53012337964)). La mitad de cada una:

| Qué | Ordenador | Móvil simulado |
|---|---|---|
| Abrir la app y ver los chats | 971 · 1.048 · 982 · 982 ms | 1.719 · 1.919 · 1.750 · 1.593 ms |
| Abrir un chat y ver sus mensajes | 97 · 118 · 100 · 92 ms | 419 · 475 · 442 · 384 ms |
| De «enviar» a ver la burbuja | 39 · 21 · 39 · 39 ms | 82 · 74 · 71 · 55 ms |
| Hasta que la otra persona lo ve | 185 · 244 · 190 · 171 ms | 333 · 394 · 305 · 290 ms |

**Una diferencia de menos del 20 % entre dos ejecuciones no dice nada.** Para comparar un cambio hay que medir los dos en la misma máquina, uno detrás de otro.

## Menos que bajar antes de ver el chat

Medido con el chat entero en una máquina, sin nada guardado de antes.

| Lo que se baja antes de poder pintar el chat | Antes | Ahora |
|---|---:|---:|
| JavaScript, comprimido | 1.473 KB | **1.349 KB** |
| JavaScript que el móvil tiene que leer | 5.395 KB | **4.700 KB** |

Una línea de la cartera, que casi nadie abre, pedía `viem/chains` de una forma que webpack no sabe recortar, y entonces lo mete entero: 800 redes, en la primera descarga de todos. Lo mismo pasaba con `viem` y con `@wagmi/core`. `test/unit/perf/only-what-is-used.test.ts` no deja que vuelva.

Además, el código del chat se pide a la vez que se pregunta si hay sesión, y no después de la respuesta: con una red de móvil y sin nada guardado, ese código llega unos 0,3 s antes. Con todo guardado no se nota.

**Lo siguiente que más pesa:** la librería que conecta wallets, 197 KB comprimidos, que hoy baja todo el mundo. Una cuenta con llave de acceso no la usa. Separarla toca cómo se entra con una wallet, y no se hace sin probarlo en dos teléfonos.
