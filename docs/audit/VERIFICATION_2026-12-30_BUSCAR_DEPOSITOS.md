# Buscar los depósitos cuando el servidor de Ethereum de la app se niega (30-12-2026)

Revisión interna, no una auditoría externa. Sigue a `VERIFICATION_2026-12-30_ANADIR_DINERO_SEGUNDA_PASADA.md`. Todo es de solo lectura: no se ha enviado ninguna transacción.

## Qué pasaba

Antes de cada depósito la app busca los anteriores en Ethereum, para no hacer ninguno dos veces. Sin esa búsqueda no se puede depositar. La hace con el servidor de Reown (`rpc.walletconnect.org`), que pasa cada pregunta a un proveedor suyo. Si el habitual falla, pregunta a otro que en su plan gratuito admite 100 bloques, y la app pide 9.000: «ranges over 100 blocks are not supported on free plan». El segundo servidor de la app, Cloudflare, admite 800.

Lo vio «Add money preflight» en la ejecución 52768533770, a mitad de una búsqueda. **Una sola negativa bastaba para que esa persona no pudiera depositar,** con «Your earlier deposits could not be looked up on Ethereum». No se perdía dinero: se paraba antes de la primera firma.

## Lo medido

| | Resultado | Ejecución |
|---|---|---|
| Servidor de la app, tramos de 9.000 bloques | **13 negativas de 188 (7 %)**, 9 de ellas seguidas. Ninguna respuesta vacía por olvido | 52781574447 |
| Depósitos públicos de cualquiera en el contrato de Shield | 11 desde el 2 de noviembre. **Ninguno desde el bloque 26.578.000 hasta el 26.744.042** | 52781574447 |
| `public-eth.nownodes.io` | 40 de 40 tramos, 0,6 s cada uno | 52781574447 |
| `eth.api.pocket.network` | 39 de 40, 0,5 s | 52781574447 |
| `rpc.mevblocker.io` | 36 de 40, 0,4 s; los otros 4 no contestaron en 8 s | 52781574447 |

Descartados, entre unos cuarenta: Flashbots (admite 2.000 bloques y 14 de 40 veces dice que ya borró esos), Sentio (**contesta sin error y sin datos**), Tenderly y thirdweb (límite de preguntas), PublicNode (pide una clave para lo antiguo), y los que admiten entre 10 y 100 bloques o ya no existen.

## Qué cambia

1. **Tres servidores de respaldo** (`lib/aztec/l1-logs.ts`), de tres empresas. Si el de la app se niega, contesta algo que no es una lista o calla 5 segundos, se pregunta al siguiente, y hasta tres vueltas. Si el de la app contesta, no se pregunta a nadie más.
2. **No saben de quién son los depósitos que se buscan.** Se les piden los de todo el mundo y los de la persona se eligen en su dispositivo.
3. **Un «no hay ninguno» suyo tiene que venir con prueba.** Cada pregunta pide también los pagos de comisiones de Aztec en Ethereum, que aparecen de 18 a 71 veces en cada tramo. Una respuesta sin ninguno es de un servidor que olvidó esos bloques, y no cuenta. Tampoco cuenta la de uno que va por detrás.
4. **Lo que digan no se cree sin más:** cada depósito tiene que dar el mismo mensaje que se calcula aquí, como antes.
5. **Se empieza a buscar en el bloque 26.740.000,** no en el 26.578.000: antes no hay ningún depósito de nadie. Hoy es una pregunta y no veinte.
6. **Cada tramo leído queda leído** (`search.ts`). Antes, una negativa tiraba también los otros tres de su grupo.
7. **Vale también para Fee Juice y para Oxide,** que buscan sus depósitos igual y tenían el mismo fallo. Los presta la wallet abierta (`client.ts`), así que ninguna pantalla cambia.

## El resultado

| | Antes | Después |
|---|---:|---:|
| El servidor de la app se niega a todo: ¿se puede depositar? | **No** | Sí |
| Lo mismo en las redes reales, solo con los respaldos: depósitos encontrados de los 11 que hay en dos meses | – | **11, en 12 s** (52783016071) |
| Primera búsqueda, servidor real de la app | 12,0 s y 20 preguntas | **1,1 s y 1 pregunta** (52783016071) |
| Cada pregunta de un depósito falla, de cuatro maneras, y además el servidor de la app se niega a buscar (`every-call`) | – | Se cumplen las leyes del dinero en todas |
| Defectos puestos a propósito que notan las pruebas | – | 32 de 32. A la primera, 30: los otros dos pidieron una prueba más exigente |

«Add money preflight» pregunta ahora con los dos servidores de la app, repite la búsqueda con el suyo negándose a todo, y mide cada respaldo por su cuenta: si uno da menos de la mitad, falla y dice que hay que cambiarlo.

**Un error mío, y cómo se notó.** La primera prueba pedida a los respaldos era un evento de depósito que no está en todos los tramos: parecía que NOWNodes olvidaba 5 de 18. Los dos servidores fallaban en los mismos, y eso no lo hace el olvido.

## No verificado

- Un depósito real con el servidor de la app negándose, y un móvil real.
- Los respaldos dejan que una página los lea (sus cabeceras lo dicen), pero no se ha probado desde un navegador en ledgerchat.org.
- **Son gratuitos y pueden cambiar sin avisar.** Por eso son tres y se miden cada semana. Un servidor propio o de pago sigue siendo mejor: con `NEXT_PUBLIC_ETH_RPC_URL` pasa a ser el segundo de la app.
- **Con una versión nueva de Aztec cambia el contrato que sirve de prueba.** Hasta que tenga historia, los respaldos no cuentan y queda solo el servidor de la app, como hasta hoy. No se cree nada falso.
- La búsqueda crece ocho décimas de tramo al día. Dentro de un mes volverá a ser de unos 24.
