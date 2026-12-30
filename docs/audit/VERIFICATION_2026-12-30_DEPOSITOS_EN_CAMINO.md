# Todo lo que está en camino: Fee Juice, Oxide y lo que se conserva al cerrar sesión (30-12-2026)

Revisión interna, no una auditoría externa. Es la tercera pasada con `docs/plan/PROMPT_ANADIR_DINERO.md`; sigue a `VERIFICATION_2026-12-30_ANADIR_DINERO_SEGUNDA_PASADA.md`, que dejó escrito que cerrar sesión borraba también los depósitos de Fee Juice y de Oxide. No se ha enviado ninguna transacción real.

## Qué pasaba

Hay tres maneras de que salga dinero de una wallet de Ethereum hacia aquí: USDC (Añadir dinero), AZTEC (Fee Juice, para las comisiones) y DAI (Oxide, apagado). Cada una tenía su propio código para apuntar, enviar y buscar un depósito. Las dos pasadas anteriores arreglaron solo la primera. **Ahora las tres usan la misma pieza,** `lib/aztec/deposits/`, y un arreglo vale para las tres.

El Fee Juice importa más de lo que parece: lo necesita todo el mundo, incluido quien añade dinero, y **no se puede devolver**. Un depósito repetido es dinero gastado.

## Un error mío que llegó a producción

**Qué pasó.** #1034 se fusionó antes de estar terminado, y llevaba un fallo que introduje yo: el mensaje que la app calcula para un depósito de Fee Juice no era el que Aztec escribe. Desde ese despliegue, y hasta #1035, añadir Fee Juice se paraba siempre, y los depósitos hechos desde otro sitio no aparecían. Se para **antes** de enviar los AZTEC: nadie los pierde, pero se puede haber pagado el gas de la aprobación.

**La causa.** El Inbox de Aztec no pone como remitente el contrato del Fee Juice, como hace con cualquier otro: pone la dirección del propio Fee Juice.

**Por qué no lo vio ninguna prueba.** Usaban un doble del Inbox que hacía lo mismo que mi fórmula: la prueba me daba la razón a mí, no a Aztec. Lo vio la comprobación contra la red de verdad, que añadí en esta misma pasada (ejecución 52786102727).

**Qué cambia para que no vuelva a pasar.** Las pruebas usan el Inbox de Aztec, byte a byte el de mainnet, y no un doble: con él, la fórmula mala hace fallar 38 pruebas. Cuatro depósitos reales quedan escritos en `mainnet.test.ts`. Y «Add money preflight» compara cada semana los últimos depósitos reales con lo que calcula la app.

## El resultado

| | Antes | Después |
|---|---:|---:|
| Situaciones de la wallet con Fee Juice, con su prueba, contra el código de antes (`fee-juice/wallet.test.ts`) | **11 de 11 fallaban** | 0 |
| Cada pregunta de un depósito de Fee Juice falla, de cinco maneras; el propio y el de un contacto | – | Se cumplen las leyes del dinero en todas |
| Lo mismo en Oxide | – | Se cumplen en todas |
| Tres preguntas de Añadir dinero que fallan a la vez, y la mitad de las veces con el servidor de Ethereum negándose | No se había probado | 0 fallos en 700 |
| Dos a la vez en Añadir dinero, con parejas nuevas | – | 0 fallos en 1.400 |
| Dos a la vez en Fee Juice | – | 0 fallos en 1.400 |
| El mensaje de un depósito de Fee Juice, contra depósitos reales de mainnet | – | 4 de 4 |
| Defectos puestos a propósito que notan las pruebas | – | 50 de 51. A la primera, 44; seis pidieron una prueba nueva o más exigente. El que queda es una comprobación repetida: sin ella lo para la siguiente |
| Pantallas medidas de Fee Juice, contacto y Oxide: 70 estados, 5 idiomas, 3 anchos | **93 de 1.050 con algo cortado o salido** | 0 de 1.050 |

## Lo que se encontró y se arregló

| # | Qué pasaba | Daño |
|---|---|---:|
| 1 | **Fee Juice:** se cierra la página antes de que Ethereum lo confirme, y el depósito se olvida. Nada en pantalla decía que había salido | 5 |
| 2 | **Fee Juice:** uno ya usado en otro dispositivo se ofrecía aquí, y **todos los pagos fallaban en él** | 5 |
| 3 | **Fee Juice:** dos con el mismo secreto. Al usar uno, el otro desaparecía para siempre | 5 |
| 4 | **Fee Juice:** con el dispositivo sin espacio, los AZTEC salían sin quedar apuntados | 5 |
| 5 | **Fee Juice de un contacto (`/fees`):** si se le cerraba la página, al volver no veía nada y podía pagar otra vez | 5 |
| 6 | **Cerrar sesión borraba** los depósitos de Fee Juice y de Oxide, el diario de pagos de Oxide (un pago se podía repetir), los retiros a medias del puente propio, que aún no está en uso, los regalos pagados cuyo mensaje no había salido, y los límites de pago | 5 |
| 7 | **Fee Juice:** después de quince depósitos, nunca otro | 4 |
| 8 | **Fee Juice:** un solo tropiezo del nodo mientras se esperaba el depósito dejaba la wallet en error | 4 |
| 9 | **Fee Juice:** a los 45 minutos se dejaba de esperar, sin decirlo | 4 |
| 10 | **Fee Juice:** una wallet que no contesta dejaba la pantalla esperando sin fin | 4 |
| 11 | **Oxide:** un error justo después de enviar decía «se cortó antes de enviarlo» | 4 |
| 12 | **Fee Juice:** el depósito salía bien, no se podía leer el saldo, y se enseñaba como un error del depósito | 4 |
| 13 | **`/fees`:** en otra red, un botón apagado y sin salida | 4 |
| 14 | Los errores del Fee Juice se leían todos como «no tienes bastante Fee Juice», también los de la conexión | 3 |
| 15 | El depósito se daba por bueno sin comparar su mensaje con lo que se pidió | 3 |
| 16 | «Encontrado» cada vez que se buscaba, aunque no hubiera nada nuevo | 2 |
| 17 | En las dos pantallas y en Oxide, un botón cerrado no decía por qué | 3 |
| 18 | «Listo, lo usará tu próxima transacción» se salía de la pantalla en alemán y en ruso, y tapaba el importe | 3 |
| 19 | Los saldos largos se cortaban con puntos suspensivos: «0.000000…» | 3 |
| 20 | Cuatro textos sin traducir en ninguna lengua, y en alemán, «du» y «Sie» en la misma pantalla | 2 |

## Qué se conserva al cerrar sesión, y qué no

`test/unit/aztec/kept-on-sign-out.test.ts` recorre **todas** las claves que la wallet escribe en el dispositivo: cada una está en un lado o en el otro, con su motivo. Una clave nueva sin clasificar hace fallar la prueba.

- Se conserva lo que hace falta para no pagar dos veces o para terminar algo. **Ninguna de esas claves guarda secretos ni permite gastar.**
- De un regalo sin entregar se conserva el regalo y se borra la nota (`lib/gifts/forget.ts`).
- **Coste, dicho claro:** en un ordenador compartido, quien venga después puede ver en el navegador importes y direcciones de depósitos, como ya pasaba con el registro de pagos. La página de Seguridad lo dice ahora, en los cinco idiomas.

## Pruebas antiguas que cambian, y por qué

- `fee-juice.test.ts`: se quitan los bloques de «claims» y «bridgeFeeJuice». Probaban funciones que ya no existen; lo que comprobaban está en `fee-juice/deposit.test.ts`, contra los contratos de verdad.
- `fee-sponsor.test.ts`: se quita. Leía el texto del código de la pantalla; ahora se prueba la pantalla (`fee-juice/screen.dom.test.ts`).
- `private-fees.test.ts`: se quita «el siguiente número no se reutiliza nunca». Era el fallo 7, escrito como prueba.
- `oxide/deposit.test.ts`: una lista ilegible y una transacción cancelada tienen ahora su propia frase, y la segunda pestaña dice «hay otra abierta».
- `l1-logs.test.ts`: la wallet presta los servidores de respaldo a tres depósitos, y no a dos.
- `human-gate-track.test.ts`: el límite era del 95 % de 120 personas (114), y la muestra daba 114 en unas máquinas y menos en otras. Ahora exige lo que su frase dice: que alguien se quedara fuera. En ocho muestras, entre 4 y 9 de cada 120. Lo que importa, que hoy entren las 120, no cambia.

## Superficies protegidas

`WalletUI.tsx` no se toca. Cambian tres huellas: `AddMoney.tsx` (una línea, de dónde se lee un archivo que se ha movido), `OxideCard.tsx` y `OxideDeposit.tsx` (dicen por qué un depósito no se hizo, y ofrecen rehacer la lista).

## No verificado

- **Un depósito real de Fee Juice, de USDC o de DAI hecho con la app.** El mensaje coincide con cuatro reales, y el paso de Ethereum se prueba con los contratos de Aztec; el camino entero con dinero, no.
- Que Aztec diga «usado» de un depósito real. Se pregunta igual que lo hace la wallet de Aztec antes de cobrarlo (hay una prueba que lo compara), y el nodo real contesta; con uno usado de verdad no se ha visto.
- Ningún móvil real, ni una persona con lector de pantalla.
- Los textos nuevos en alemán, ruso y chino no los ha leído nadie que hable esas lenguas.
- La primera búsqueda de Fee Juice recorre desde el 11 de noviembre: 24,6 segundos con el servidor real de la app (ejecución 52795723266), una vez por página. Crece un tramo cada día y cuarto. Mientras tanto se ve lo que el dispositivo ya sabe.

## Para el operador

1. **#1035 primero,** si no está fusionado ya.
2. Mejor no fusionar una rama de Claude antes de que Claude diga que está terminada: GitHub ofrece el botón en cuanto se sube algo, aunque esté a medias. Así entraron #1029 y #1034.
3. El primer depósito real de Fee Juice, pequeño, después de desplegar.
