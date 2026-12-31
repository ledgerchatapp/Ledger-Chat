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
- Una sola medida. El ruido entre dos ejecuciones del mismo código se sabrá con la segunda.
