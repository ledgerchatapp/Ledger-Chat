# PROMPT · Añadir dinero, y que en cada situación en que algo falle nadie pierda dinero ni se quede sin saber dónde está

> Versión 3 · 30-dic-2026 · después de tres pasadas. Lo que salió, en `docs/audit/`: `VERIFICATION_2026-12-30_ANADIR_DINERO_FALLOS.md`, `…_ANADIR_DINERO_SEGUNDA_PASADA.md`, `…_BUSCAR_DEPOSITOS.md` y `…_DEPOSITOS_EN_CAMINO.md` (Fee Juice y Oxide, con las mismas leyes).
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento. Cómo funciona la función: `docs/payments/ADD_MONEY.md`.

## Dónde está

| Encargo | Estado |
|---|---|
| **1 · Romperlo** | Tres pasadas: un fallo cada vez, dos y tres a la vez, y los otros dos depósitos. Las tablas de la Parte 4, con su prueba al lado |
| **2 · Arreglarlo** | Arreglado todo lo encontrado en el código. Lo que queda está en la Parte 8 |
| **3 · En la red y en móviles de verdad** | **Sin empezar.** Necesita al operador |

**Nadie puede prometer que no queda ningún fallo.** Lo que sí se puede exigir: que toda situación que se nos ocurra esté en la tabla, que cada fila tenga una prueba que falla sin el arreglo, y que lo no comprobado esté escrito como no comprobado.

## Para arrancar

Abre Claude Code en la raíz del repositorio, en modo automático y mejor en Linux: las pruebas usan una Ethereum local y la máquina virtual de Aztec. Pega un encargo, y el siguiente cuando ese haya terminado.

**Encargo 1 · Romperlo**

```text
/goal Lee entero docs/plan/PROMPT_ANADIR_DINERO.md y busca situaciones que NO estén en las tablas de la Parte 4.
Usa el método de la Parte 5: cada paso, cada cosa que puede fallar, cada momento. Escribe primero la prueba y ejecútala contra el código de hoy.
Si pasa, no era un fallo: apúntala como cubierta. Si falla, apunta la salida exacta.
Prohibido: transacciones con valor, tocar producción, secretos, fusionar. Un fallo que quite dinero y no esté arreglado no se escribe en el repositorio, que es público: me lo cuentas en este chat.
Se cumple cuando has probado al menos 40 situaciones nuevas, cada una tiene su fila, y las diez últimas seguidas no han encontrado nada.
```

**Encargo 2 · Arreglarlo**

```text
/goal Sigue docs/plan/PROMPT_ANADIR_DINERO.md con las filas en «falla», de más a menos daño.
Cada arreglo: la prueba que falla antes, el cambio más pequeño que la hace pasar, y las seis leyes de la Parte 2 otra vez.
No debilites ningún control para que una prueba pase: si una prueba antigua estorba, explica en el PR por qué estaba mal.
Al acabar, repite el sabotaje de la Parte 6 y las capturas de la Parte 7. Abre un PR. No lo fusiones.
Se cumple cuando no queda ninguna fila en «falla», cada defecto puesto a propósito lo nota alguna prueba, y la CI del PR está entera en verde.
```

**Encargo 3 · En la red y en móviles de verdad** (lo hace el operador; Claude acompaña)

```text
/goal Acompáñame con la Parte 8 de docs/plan/PROMPT_ANADIR_DINERO.md, paso a paso y de uno en uno.
Antes de cada paso dime qué voy a ver, cuánto dinero se mueve y qué hago si no sale. Ninguna transacción sin que yo diga la cantidad y el destino.
Apunta cada resultado en la tabla, también los malos.
```

---

## 1. Qué se busca

Una persona compra USDC en Revolut, lo manda a su dirección de Ethereum, pulsa un botón y lo tiene en su saldo privado. Entre medias hay cinco servicios que no controlamos: su wallet, un servidor de Ethereum, Shield, un nodo de Aztec y su propia conexión. **Todos van a fallar algún día, y a mitad.** El trabajo no es evitarlo, sino que cuando pase el dinero esté donde la pantalla dice que está.

## 2. Las seis leyes

Valen en cualquier momento y con cualquier fallo. Una prueba que rompa una es un fallo crítico.

1. **La pantalla no miente sobre el dinero.** «Tus USDC siguen en tu billetera» solo se dice si es verdad. Ante la duda se dice «no se sabe», nunca «no».
2. **Lo que salió se encuentra.** En este dispositivo y en uno nuevo, sin copia de nada, solo con la wallet privada.
3. **Nada sale dos veces por su cuenta.** Reintentar es seguro siempre.
4. **No contestar no es decir que no.** Un servidor caído no convierte un depósito en perdido, ni un saldo en cero.
5. **Un botón cerrado dice por qué,** y se abre solo cuando se arregla la causa.
6. **Nada de fuera se cree sin comprobar.** Ni Shield, ni el servidor de Ethereum, ni lo que hay guardado en el dispositivo.

## 3. Reglas que no se negocian

- **Ninguna transacción con valor** sin que el operador diga cantidad y destino.
- **No se tocan** `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta, el modo de solo salidas ni `lib/docs/pages/legal.ts`.
- `NEXT_PUBLIC_ADD_MONEY` está en `on` desde el 30-dic-2026, por decisión del operador (#1023). Cambiarlo es suyo. **Lo que se rompa aquí lo usa gente:** cada cambio llega con su prueba.
- **Evidencia o nada.** «Funciona» es una prueba, una orden con su salida o una captura.
- Los textos nuevos van en los cuatro idiomas, en su fragmento, y dicen dónde está el dinero.
- El diseño de la wallet privada no cambia. Lo que haga falta se ajusta solo en esta pantalla.
- Un fallo sin arreglar que permita quitar dinero **no se escribe en el repositorio**: se cuenta en el chat.

---

## 4. Las situaciones

**Daño:** 5, se pierde dinero o parece perdido · 4, la persona queda atrapada o se le dice algo falso · 3, tiene que adivinar qué hacer · 2, molesta · 1, feo.
**Pruebas** en `test/unit/aztec/add-money/`: `F` = `failures.test.ts`, `P` = `screen-failures.dom.test.ts`, `T` = `every-call.test.ts`, `D` = `deposit.test.ts`, `W` = `wallet.test.ts`, `S` = `shield-api.test.ts`, `C` = `client.test.ts`, `Q` = `claim.test.ts`, `R` = `route.test.ts`, `G` = `gates.test.ts`, `2` = `combined.test.ts`, `2P` = `screen-combined.dom.test.ts`, `TT` = `every-pair.test.ts`, `U` = `every-finish.test.ts`, `B` = `search.test.ts`, `L` = `test/unit/aztec/l1-logs.test.ts`.

### 4.1 Antes de que salga nada

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| A1 | Se cae la conexión en cualquier pregunta | Lo dice con nuestras palabras y con dónde está el dinero. Reintentar funciona | 4 | F, T |
| A2 | Shield no responde, o responde un error | Se distingue de «no tienes conexión» | 3 | S |
| A3 | Shield sube la comisión con la pantalla abierta | Se para, enseña el importe nuevo, y el siguiente intento lo usa | 4 | D, P |
| A4 | Shield cierra los depósitos o cambia de contrato | No se firma nada | 5 | D |
| A5 | El reloj del dispositivo va mal | El inicio de sesión lleva la hora de Ethereum | 4 | S |
| A6 | No se puede leer el saldo de cUSDC | El tope de 100 no se calcula con un saldo viejo | 4 | C |
| A7 | Ningún servidor de Ethereum da los registros, ni el de la app ni los tres de respaldo | No se deposita, y se dice | 4 | D, P, L |
| A8 | Shield retiene la autorización de un intento que no terminó | El siguiente intento usa la que ya dio | 3 | F |
| A9 | El nodo de Aztec acepta la pregunta y no contesta nunca | A los dos minutos se para. No se ha movido nada | 4 | 2 |
| A10 | El servidor de Ethereum va una hora atrasado | No se firma nada con lo que él diga | 3 | 2 |
| A11 | No está disponible en el país, falta el documento o está apagado | Se dice eso, y no que Shield no responde | 3 | 2 |
| A12 | El segundo intento es por menos dinero | Sirve la autorización que Shield ya dio | 3 | 2 |
| A13 | Hay un depósito sin confirmar, y el segundo intento se queda sin conexión | No dice que el dinero sigue en la billetera | 4 | 2, TT |
| A14 | Se escribe «1.000», dos separadores o siete decimales | Dice qué está mal | 3 | 2P |
| A15 | El servidor de Ethereum tarda en decir qué depósitos hay, o se corta a la mitad | Se va por tramos y se sigue donde se quedó. Lo que el dispositivo sabe se ve ya, y se dice qué se espera | 4 | B, 2P |
| A16 | El servidor de Ethereum de la app se niega a buscar, una vez o siempre | Se pregunta a otro, y el depósito sigue. El otro no sabe de quién es | 4 | L, B, T |
| A17 | Un servidor de respaldo dice «no hay ninguno» porque olvidó esos bloques, va por detrás o contesta sin datos | No cuenta como respuesta: se pregunta al siguiente | 5 | L |

### 4.2 Mientras se pregunta a la wallet

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| B1 | La wallet del móvil no contesta nunca | A los 5 o 10 minutos se deja de esperar, y se dice qué mirar | 4 | F |
| B2 | Contesta que sí cuando ya nadie espera | Se apunta igual | 5 | F |
| B3 | Lo envió, y su respuesta se perdió por el camino | Se ve en Ethereum y la pantalla sigue sola | 5 | F |
| B4 | Dice que no | Se cierra al momento y se puede repetir | 2 | D |
| B5 | Está bloqueada, en otra cuenta, en otra red o con otra pregunta abierta | Se sabe que no salió nada: se puede repetir al momento | 3 | F |
| B6 | Da un error que no aclara si envió | Se trata como «puede que sí»: se busca, y no se hace otro mientras | 5 | D, F |
| B7 | Contesta con algo que no es una transacción | No rompe la lista guardada. Se busca el depósito | 5 | F |
| B8 | La persona cambia de cuenta con la pantalla abierta | No se firma con una cuenta distinta de la que se enseña | 4 | P |
| B9 | La persona está en otra app firmando | La página no se recarga sola, ni la wallet privada se cierra | 4 | F |
| B10 | Hay otra pestaña haciendo lo mismo | Solo una a la vez, desde la primera pregunta | 4 | F, D |
| B11 | La persona abre otra cuenta privada | Lo de una no se lee, ni se envía, ni se dice en la otra | 3 | C, 2P |
| B12 | La lista guardada se rompe mientras tanto | El depósito sigue | 3 | 2 |
| B13 | La aprobación tarda más de tres minutos | «Aún sin confirmar», y no «ha fallado» | 2 | 2 |

### 4.3 Después de enviar

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| C1 | Se cae la conexión justo entonces | «Enviado, sin confirmar». Nunca «no se envió» | 5 | F, T |
| C2 | El dispositivo ya no puede escribir | El depósito sigue. Ethereum lo tiene | 5 | F, T |
| C3 | No se descarga un trozo de la página | Igual que C1 | 5 | F |
| C4 | La persona cierra la página | Al volver está en la lista | 5 | D, T |
| C5 | La wallet acelera o cancela la transacción | Cuenta el depósito que haya en Ethereum, no el número de la transacción | 4 | D |
| C6 | Ethereum lo rechaza | «Rechazado», y se puede repetir | 3 | D |
| C7 | Ethereum reordena sus últimos bloques | El depósito toma su mensaje nuevo y sigue siendo uno | 5 | D |
| C8 | «Sin confirmar» y luego se confirma | El aviso desaparece y el último paso sale solo | 3 | P |
| C9 | La persona lo cancela en la wallet, con la página abierta o cerrada | Se nota en un par de minutos, y se dice «cancelado» | 4 | 2 |
| C10 | La wallet lo manda en privado y nadie lo ve | Se espera. No se da por cancelado | 5 | 2 |
| C11 | Se rechaza, o se da por perdido, con la página cerrada | Se dice durante una semana. No desaparece sin más | 3 | 2, 2P |
| C12 | Se cierra sesión con uno en camino | Sigue en este dispositivo al volver | 5 | 2 |

### 4.4 De camino a Aztec, y el último paso

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| E1 | El nodo de Aztec no contesta | Sigue «en camino». **Nunca se da por perdido** | 5 | F |
| E2 | El servidor de Ethereum olvida los registros | Se pregunta por el recibo antes de decidir nada | 5 | F, W |
| E3 | Se dio por perdido y vuelve a aparecer | Vuelve a la lista | 5 | F |
| E4 | Tarda horas | Se explica, y se dice que no se pierde | 2 | P |
| E5 | El último paso se envía y no hay respuesta | No se repite en diez minutos. Si entró, cuenta como hecho | 4 | W |
| E6 | Se pulsa dos veces, o en dos pestañas | Se envía una vez | 3 | W |
| E7 | Falta Fee Juice | Se avisa antes del depósito, y se nota cuando llega | 3 | P, D |
| E8 | Se apaga la función con depósitos en camino | Se pueden terminar (`finish`) | 5 | W |
| E9 | El puente de Shield cambia de código | No se deposita. Lo que esté en camino no se envía a otro sitio | 5 | Q |
| E10 | El reloj del dispositivo iba adelantado y se corrige | No bloquea durante meses ni un depósito nuevo ni el último paso | 4 | F |
| E11 | El último paso se envía, y a los diez minutos nadie lo ha confirmado | Se esperan otros diez antes de ofrecerlo | 3 | 2 |
| E12 | Se gastó el Fee Juice mientras tanto | Se dice, con dónde está el dinero y el botón para añadir | 3 | 2, 2P |
| E13 | Se termina en otro dispositivo | Lo que dice la pantalla deja de decirse | 2 | 2P |

### 4.5 Lo que guarda este dispositivo

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| G1 | La lista no se puede leer | Se dice, y un botón la rehace desde Ethereum. La vieja se guarda aparte | 5 | F, P |
| G2 | Una respuesta lenta llega tarde | No deshace un estado más nuevo | 4 | F, D |
| G3 | Se borra todo, o es otro dispositivo | Los depósitos se encuentran con la wallet privada | 5 | D, W, T |
| G4 | Hay muchos depósitos terminados | El que falta por terminar sale primero, siempre | 4 | F, P |
| G5 | No queda espacio en el dispositivo | No se hace uno nuevo, y los que hay se ven y se terminan | 5 | 2 |
| G6 | Dos pestañas escriben a la vez | Lo más avanzado gana | 4 | 2 |

### 4.6 Quien quiere hacer daño

| # | Quién y cómo | Qué lo para | Prueba |
|---|---|---|---|
| X1 | Un servidor de Ethereum inventa depósitos, comisiones o transacciones | Cada depósito tiene que dar el mismo mensaje que calculamos aquí | D |
| X2 | Shield mete líneas en el texto que se firma | El número de un solo uso solo admite letras y cifras | S |
| X3 | Shield da un permiso para otro, menor, caducado o falso | Forma exacta, y el contrato lo comprueba en la simulación | S, D |
| X4 | Shield manda una respuesta sin fin a nuestro servidor | Se corta a los 20 KB, sin leer el resto | F |
| X5 | Alguien usa nuestro servidor para llegar a otro sitio | Cuatro preguntas fijas, un solo destino fijado, sin cabeceras del que pide | R |
| X6 | Alguien sin sesión, sin documento o desde un país cerrado | Se para antes de llegar a Shield | R |
| X7 | Alguien aprende el secreto del último paso | El destinatario va escrito en el mensaje: solo puede pagarte a ti | Q |
| X8 | Un contrato pide permiso sin límite | Se aprueba el importe exacto | D |
| X9 | Se pide un depósito en nombre de otro | El contrato de Shield lo rechaza | D |
| X10 | Texto o enlaces de un servidor acaban en la pantalla | Ninguna frase viene de fuera, y las transacciones tienen forma fija | D, S |
| X11 | Alguien manda una millonésima de USDC a otra persona, con el dato público de un depósito suyo, para cerrarle el formulario | Menos de 1 USDC no cierra nada. Más, sale caro: es dinero regalado | 2 |
| X12 | Un servidor de Ethereum manda un registro mal formado para tapar los demás | Se salta ese y se leen los otros | 2 |

### 4.7 Los otros dos depósitos: Fee Juice y Oxide

Hay tres maneras de que salga dinero de una wallet de Ethereum hacia aquí, y las tres usan la misma pieza (`lib/aztec/deposits/`): apuntar, autorizar, enviar una vez, buscar y rehacer la lista. **Un arreglo de las tablas de arriba se hace ahí, y vale para las tres.** Lo que es propio de cada una:

| # | Si pasa esto | Tiene que pasar esto | Daño | Prueba |
|---|---|---|---:|---|
| J1 | Se cierra la página antes de que Ethereum confirme un depósito de Fee Juice | Al volver está en la lista, y no se hace otro. El Fee Juice no se puede devolver | 5 | `fee-juice/deposit` |
| J2 | Un depósito de Fee Juice ya se usó en otro dispositivo | No se ofrece: todos los pagos de aquí fallarían en él | 5 | `fee-juice/wallet`, `fee-juice/deposit` |
| J3 | Dos depósitos comparten secreto | Son dos. Usar uno no esconde el otro | 5 | `fee-juice/deposit` |
| J4 | Se han hecho quince | Se puede hacer otro | 4 | `fee-juice/deposit` |
| J5 | El nodo de Aztec no contesta mientras se espera el depósito | Se vuelve a preguntar. La wallet no se queda en error | 4 | `fee-juice/wallet` |
| J6 | Un contacto paga las comisiones desde un enlace, y se le cierra la página | Al volver a abrir el enlace ve lo que ya envió | 5 | `fee-juice/screen.dom`, `every-call` |
| J7 | Cada pregunta de un depósito de Fee Juice o de Oxide falla, de una en una y de dos en dos | Las leyes 1, 2 y 3 | 5 | `fee-juice/every-call`, `oxide/deposit` |
| J8 | Se cierra sesión con algo a medias | Se conserva todo lo que hace falta para no pagar dos veces, y nada más | 5 | `kept-on-sign-out` |

---

## 5. Cómo se busca lo que no está en la tabla

**Tres listas, y se cruzan.** No se prueba «lo que se me ocurre»: se recorre.

| Pasos | Qué falla | Cuándo |
|---|---|---|
| Leer saldos · precio · buscar depósitos · puente · Fee Juice · sesión en Shield · permiso · aprobar · esperar la aprobación · simular · depositar · confirmar · cruzar · último paso | No contesta nunca · tarda dos minutos · dice que no · responde basura · responde algo de hace una hora · responde a otra pregunta · **lo hace y se pierde la respuesta** | Una vez · desde ahí en adelante · al cambiar de cuenta · al cerrar la página · al volver a los tres días · con otra pestaña abierta · con el reloj mal · sin espacio en el disco |

1. **`every-call.test.ts` ya hace el grueso:** cuenta las preguntas de un depósito y rompe cada una, de cinco maneras, comprobando las leyes 1, 2 y 3. **Si añades una pregunta nueva al código, entra sola.** Amplíalo antes de escribir pruebas sueltas.
2. **`every-pair.test.ts` rompe dos, y tres.** En la CI, una muestra pequeña. Antes de cada PR, una larga y con otra semilla: `PAIRS=700 SEED=<la que quieras> npx vitest run test/unit/aztec/add-money/every-pair.test.ts` (unos ocho minutos). La segunda pasada encontró así un fallo que nadie había imaginado. `every-finish.test.ts` hace lo mismo con el último paso (`PAIRS=1000` son todas), y `../fee-juice/every-call.test.ts` con el Fee Juice.
3. **Lee el código al revés.** Busca cada `catch`, cada valor por defecto y cada `?? 0`: ¿qué cree la persona cuando pasa por ahí? El peor fallo de la primera pasada era un `catch(() => false)`.
4. **Busca cada frase que promete algo** («siguen en tu billetera», «no se pierde nada») y demuestra que es falsa. Si no puedes, está bien.

## 6. El sabotaje

Una prueba que no falla cuando el código está mal no prueba nada. Por cada arreglo, quita la línea que lo arregla y ejecuta la carpeta entera:

```bash
npx vitest run test/unit/aztec/add-money test/unit/aztec/fee-juice test/unit/aztec/oxide --retry=0
```

Si pasa, falta una prueba. Se apunta el número en el informe: puestos y notados.

## 7. La pantalla

Con la app compilada, o montando `AddMoney.tsx` con datos de ejemplo:

- **Estados:** sin wallet, otra red, sin dinero, listo, cada paso, cada error, sin conexión, saldo sin leer, wallet sin contestar, en camino, tarde, listo para terminar, terminando, lista ilegible, pausado, sin cUSDC.
- **Anchos:** 320, 390 y 768. **Letra:** normal y al 150 %. **Idiomas:** en, es, de, ru, zh. El alemán y el ruso son los que rompen.
- **En una hoja con su altura real:** después de pulsar, lo que se dice tiene que estar a la vista. En una página larga siempre lo está, y por eso la primera pasada no lo vio.
- **Se mide, no se mira:** nada se sale de la pantalla, nada se corta con puntos suspensivos, nada pisa a su vecino. Después se mira.
- Con el teclado y con un lector de pantalla: cada cambio de paso se anuncia, y cada error.

## 8. Lo que no se puede comprobar aquí

En este orden. Cada paso depende del anterior.

| # | Qué | Quién | Cómo se sabe |
|---|---|---|---|
| 1 | **El servidor de Ethereum de la app da registros desde el bloque 26740000,** en un tiempo razonable. Sin ellos nadie puede depositar | Hecho: «Add money preflight» lo pregunta con el código y la espera de la app | Su línea dice los milisegundos y cuántas preguntas hicieron falta |
| 2 | La decisión sobre BN254 (`docs/beta/BN254_DECISION_2026-12.md`) | Hecha | Escrita |
| 3 | Que Shield acepte el inicio de sesión de una página de ledgerchat.org | Operador, en la copia de prueba | Una firma, sin dinero |
| 4 | El primer depósito real: **5 USDC** | Operador | Los dos números de transacción, en `ADD_MONEY.md` |
| 5 | Otro, cortando el wifi al confirmar en la wallet | Operador | Aparece en la lista al volver |
| 6 | Otro, cerrando la app a mitad, y terminándolo en otro dispositivo | Operador | «En tu billetera» |
| 7 | iPhone y Android, con la wallet en otra app | Operador | `docs/play/HOJA_DOS_MOVILES.md` |

**Riesgos que ningún código quita:** una actualización de Aztec, o un cambio de los contratos fijados, con depósitos en camino (antes hay que pasar a `finish` y esperar); Shield es dueño de su contrato y puede pausarlo o mover fondos después de un depósito; si se aprueba y no se deposita, queda aprobado ese importe exacto; y dos dispositivos a la vez pueden hacer un depósito cada uno, porque el segundo no ve el primero hasta que Ethereum lo confirma. Los dos llegan.

## 9. La entrega

Un PR, sin fusionar, y un informe en `docs/audit/VERIFICATION_<fecha>_ANADIR_DINERO_*.md` con:

1. Cada situación probada, con «antes» y «después» en la salida de la prueba.
2. La cuenta: `situaciones N = ya iban bien + arregladas + no comprobables aquí + sin arreglar`. Lo último, a cero o contado en el chat.
3. El sabotaje: cuántos defectos puestos y cuántos notados.
4. La pantalla: cuántas combinaciones medidas y cuántas con algo.
5. **Qué no se ha comprobado,** sin adornos.
