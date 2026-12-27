# PROMPT · Auditoría de diez horas del motor de mensajería propio

> Versión 1 · 27-dic-2026 · escrito sobre `main` en `e5f4357`.
> Audita lo que manda construir `docs/plan/PROMPT_MOTOR_PROPIO_2026-12-27.md` (aquí, «el plan»). No lo sustituye.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> Se puede lanzar hoy, sin una línea del motor escrita, y otra vez antes de cada puerta. La Parte 3 dice qué cambia.

**Para arrancar.** Guarda este archivo en `docs/plan/`, abre Claude Code con el modelo más capaz que tengas, en modo automático, y pega esto entero:

```text
/goal Eres el equipo que intenta demostrar que el motor de mensajería propio de Ledger Chat está mal. Sigue docs/plan/PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md: lee enteras las Partes 0 a 5 y, después, solo el bloque en el que estés. Trabaja diez horas de reloj de trabajo, medidas por el tablero, sin esperar respuestas mías.
Permisos: crear ramas claude/auditoria-wire-*, subirlas y abrir PR. No fusiones, no despliegues, no toques secretos ni servicios de pago, no hagas ninguna transacción y no lances nada contra producción.
Reglas que no se negocian: nada cuenta sin una orden ejecutada y su salida guardada; toda prueba se ve fallar antes de creerla; un fallo crítico o alto sin arreglar no se escribe en el repositorio, que es público: me lo cuentas a mí en este chat.
Al final de cada turno ejecuta `node scripts/audit/tablero.mjs ver wire` y deja su salida a la vista.
El objetivo se cumple cuando la última salida del tablero en esta conversación termina en «VEREDICTO: CERRAR» o «VEREDICTO: CERRAR CON PENDIENTES», y después de ella has escrito el informe de la Parte 19, has leído en GitHub el estado de tus PR y me has dado el resumen de la Parte 20. Si el tablero dice «SEGUIR», el objetivo no está cumplido, aunque te parezca que has terminado.
```

## Índice

0. Qué es esto y qué no puede prometer
1. Reglas de la evidencia
2. Cómo se trabaja durante diez horas
3. Los tres modos: diseño, pieza y puerta
4. Lo que ya se ha comprobado, y lo que está mal en el plan
5. Enemigos, activos y leyes
6. Bloque 0 · Arranque, inventario y línea base
7. Bloque 1 · El diseño, contra 42 hipótesis
8. Bloque 2 · Modelos que se pueden ejecutar
9. Bloque 3 · Criptografía y MLS
10. Bloque 4 · Identidad y dispositivos
11. Bloque 5 · Un mensaje, de la tecla a la pantalla
12. Bloque 6 · Grupos, comunidades e invitaciones
13. Bloque 7 · El servidor
14. Bloque 8 · Almacén y navegador
15. Bloque 9 · Historial, corte y vuelta atrás
16. Bloque 10 · Suministro, privacidad y verdad
17. Bloque 11 · Ataques encadenados y segunda lectura
18. Cuando sobra tiempo: vueltas 2, 3 y 4
19. Informe final
20. Resumen para el operador
21. Lo que no se hace
- Anexo A · El tablero
- Anexo B · El experimento con OpenMLS
- Anexo C · De los ataques W1 a W22 y las leyes L1 a L12 a las filas
- Anexo D · Plantillas y fuentes

---

## 0. Qué es esto y qué no puede prometer

El plan construye un motor de mensajería nuevo en 36 días. Un motor nuevo tiene fallos: lo que decide el resultado es cuántos se encuentran antes que la gente. Tu trabajo es encontrarlos.

**No vienes a confirmar que está bien.** Vienes a romperlo. Una fila en verde es un ataque que has intentado de verdad y no ha funcionado, con la salida guardada. Si al cabo de tres horas no has encontrado nada, lo más probable es que tus pruebas no vean, no que el motor sea bueno: repasa los controles negativos (1.3).

**Lo que nadie puede prometer.** Ninguna auditoría demuestra que no queda ningún fallo. Esta deja cuatro cosas, y las cuatro se pueden comprobar:

1. qué se ha intentado, con su orden y su salida;
2. qué se ha encontrado, con su prueba y su arreglo;
3. qué no se ha podido comprobar, y por qué;
4. una estimación, con números, de cuántos fallos quedan (Parte 17).

No escribas «perfecto», «impoluto», «sin fallos», «seguro al 100 %» ni «auditado» en ningún sitio. Esto es una auditoría interna: `"audit"` sigue en `null`.

---

## 1. Reglas de la evidencia

### 1.1 Qué cuenta como prueba

| Cuenta | No cuenta |
|---|---|
| Una orden ejecutada hoy, con su salida en un fichero | «He leído el código y parece correcto» |
| Un test que falla sin el arreglo y pasa con él | Un test que siempre ha pasado |
| Una semilla del simulador que cualquiera puede repetir | «El simulador no encontró nada», sin decir cuántas semillas |
| Una demostración de un modelo, con sus límites escritos | Un comentario del código que lo afirma |
| La lectura de una dependencia en la versión instalada, con fichero y línea | Lo que recuerdas de esa biblioteca |

### 1.2 Las marcas

Cada afirmación lleva una: **[medido]** ejecutado por ti, con fecha · **[código]** leído en el repositorio o en el paquete instalado · **[fuente]** publicado por su autor, con enlace · **[deducido]** se sigue de lo anterior, y dices de qué · **[sin verificar]** no lo sabes.

### 1.3 El control negativo

Antes de creer una prueba en verde, estropea a propósito lo que vigila y mira cómo se pone en rojo. Después deshaz el cambio. Sin control negativo, el tablero no acepta la fila.

- Para una regla del código: quítala o inviértela.
- Para un modelo: cambia una transición para que la ley sea falsa.
- Para un filtro de registros o de secretos: mete uno a propósito.
- Para un test de carga: baja el límite hasta que tenga que saltar.

### 1.4 Los ceros se dicen con su margen

«Cero fallos en N intentos» significa, al 95 %, menos de 3/N. Mil semillas limpias no dicen nada por debajo de 3 de cada mil. Escríbelo así: «0 de 200.000 semillas; con este simulador, menos de 1,5 por cada 100.000». Y añade qué no simula.

### 1.5 La gravedad

| | Significa | Qué pasa |
|---|---|---|
| **C** · crítica | Alguien lee mensajes ajenos, se hace pasar por otra persona, o mucha gente pierde sus chats | Al operador en el chat, ya. No se publica. Detiene el corte |
| **A** · alta | Se pierde o se repite un mensaje, cae el servicio, un expulsado sigue dentro, se abre una puerta que hoy está cerrada | Al operador en el chat. No se publica hasta tener arreglo. Detiene el corte |
| **M** · media | Se filtran metadatos que decimos no filtrar, algo falla sin perder datos, un límite no limita | Al registro |
| **B** · baja | Lo demás | Al registro |

La letra de cada fila de las tablas es la gravedad **si la fila falla**. Al encontrar un fallo real, ponle la que le toque.

### 1.6 El repositorio es público

- Un fallo **C** o **A** sin arreglar no aparece en ningún fichero del repositorio, ni en un commit, ni en el título de una rama, ni en un PR. En el tablero se marca `en-curso --privado "<detalle>"`: el detalle va a `.auditoria-privada/`, que git no ve.
- Cuéntaselo al operador en el chat **en el momento**, no al final. Si la máquina se borra, ese mensaje es lo único que queda.
- El PR que lo arregla describe el cambio sin explicar el ataque. El test se llama por lo que garantiza, no por lo que se podía hacer.
- Si el operador quiere un sitio privado mejor, proponle los avisos de seguridad en borrador de GitHub. No los crees tú.

---

## 2. Cómo se trabaja durante diez horas

### 2.1 El tablero decide, tú no

`scripts/audit/tablero.mjs` (Anexo A) lee las tablas de este documento y crea una fila por cada una. Lleva el reloj, comprueba que cada fila en verde tiene su salida guardada y dice si se puede cerrar.

```bash
P=docs/plan/PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md
mkdir -p scripts/audit
[ -f scripts/audit/tablero.mjs ] || sed -n '/^```js tablero$/,/^```$/p' $P | sed '1d;$d' > scripts/audit/tablero.mjs
node scripts/audit/tablero.mjs iniciar wire $P
node scripts/audit/tablero.mjs ver wire
```

- **`latido`** al menos cada 20 minutos, también con una prueba larga en marcha. Un silencio de más de 45 minutos cuenta como pausa y no suma. Así, un corte por límite de uso no regala horas.
- **`marca`** en cuanto termines una fila, no por tandas. Ejemplo:

```bash
node scripts/audit/tablero.mjs marca wire K-05 probado \
  --prueba "cargo test -p wire-core interop_mls_rs" \
  --salida docs/audit/TABLERO_WIRE/salidas/K-05.txt \
  --control "con un byte cambiado en el commit, mls-rs lo rechaza y el test cae"
```

- Las filas de gravedad C exigen además `--segunda`: quién la releyó y qué intentó.
- `bloqueado` y `no-aplica` exigen un motivo que otra persona entienda. «No da tiempo» no es un motivo: esa fila se queda en `pendiente`.
- Si marcas muchas filas con la misma salida, el tablero lo dice. Una salida genérica no prueba veinte cosas.

### 2.2 El reparto del tiempo, en minutos

| Bloque | Modo A · diseño | Modo C · puerta |
|---|---:|---:|
| 0 · Arranque | 20 | 30 |
| 1 · Diseño | 120 | 50 |
| 2 · Modelos | 110 | 60 |
| 3 · Criptografía y MLS | 90 | 60 |
| 4 · Identidad y dispositivos | 40 | 45 |
| 5 · Mensajes | 55 | 80 |
| 6 · Grupos | 45 | 60 |
| 7 · Servidor | 30 | 65 |
| 8 · Almacén y navegador | 40 | 45 |
| 9 · Historial y corte | 15 | 30 |
| 10 · Suministro y verdad | 10 | 20 |
| 11 · Ataques y segunda lectura | 15 | 40 |
| Informe y resumen | 10 | 15 |
| **Total** | **600** | **600** |

Son límites, no metas. Si un bloque está dando fallos graves, quédate y quita tiempo al que menos riesgo tenga. Si a la mitad de su tiempo no ha dado nada, comprueba tus controles negativos y sigue.

### 2.3 El ciclo de cada fila

1. **Predice.** Una frase: qué crees que va a pasar.
2. **Ataca.** Escribe la prueba que lo haría fallar. La más barata primero.
3. **Ejecuta** y guarda la salida entera en `docs/audit/TABLERO_WIRE/salidas/<ID>.txt`, con la orden y el commit en la primera línea.
4. **Compara** con lo que predijiste. Si no coincide, ahí hay algo: párate y entiéndelo, aunque la prueba haya pasado.
5. **Control negativo.**
6. **Marca.** Si es un fallo, sigue 2.4.

### 2.4 Cuando encuentras un fallo

1. Reduce el caso al más pequeño que falla. Con el simulador, reduce la semilla.
2. Busca la causa, no el síntoma: fichero y línea.
3. **Busca a sus hermanos.** La misma causa en otros sitios. Esto encuentra más que empezar de cero.
4. C o A: al operador, en el chat.
5. Un PR con el test en rojo y el arreglo, pequeño. El arreglo lo relee un agente que no conozca tu razonamiento, con este encargo: «demuestra que este arreglo no arregla, o que rompe otra cosa».
6. Vuelve a pasar el bloque entero, no solo esa fila.

**Lo que arreglas y lo que no.** Arregla en `engine/`, `lib/wire/`, `infra/wire/` y las pruebas. En `vendor/openmls` no se toca una línea: se avisa a sus autores por su canal de seguridad. Un cambio de protocolo va en un PR que solo toca `docs/protocol/WIRE_SPEC.md`. Si otra cuenta trabaja en esos ficheros, el PR lleva solo el test en rojo y se le avisa.

### 2.5 Agentes

- Como mucho tres a la vez, cada uno en su propia copia de trabajo si escribe.
- Sirven para tres cosas: barridos de solo lectura con salida en tabla, una segunda lectura a ciegas y pruebas largas en paralelo.
- A quien relee no le digas qué esperas. Dale el código, la ley que debería cumplir y el encargo de romperla.
- Lo que un agente afirma sin salida guardada es **[sin verificar]**, también si suena seguro.

### 2.6 Si la sesión se corta

La memoria de la conversación se resume y se pierde. El disco y GitHub, no.

- Cada hora: commit de `docs/audit/TABLERO_WIRE/` en `claude/auditoria-wire-registro`, y push.
- Al volver: lee `docs/audit/TABLERO_WIRE/CUADERNO.md`, ejecuta `ver wire` y sigue por la primera fila pendiente más grave. No empieces de nuevo.
- `CUADERNO.md` tiene tres apartados, y nunca pasa de 150 líneas: *dónde estoy*, *qué he aprendido que no está en ninguna fila* y *qué hipótesis sigo*.

### 2.7 Los límites de la máquina

En la nube de Claude Code hay unas 4 CPU, 16 GB de memoria y 30 GB de disco, y una orden en primer plano dura 10 minutos como mucho **[fuente, documentación de Claude Code, 27-dic]**. Las pruebas largas van en segundo plano, escribiendo a un fichero, con un latido mientras tanto. PostgreSQL 16, Redis 7 y Docker vienen instalados y apagados.

Para compilar a WebAssembly hace falta `static.rust-lang.org`. El plan lo midió bloqueado, y desde otra sesión de Claude también lo está **[medido, 27-dic]**. La documentación lo pone en la lista permitida cuando el entorno tiene marcado «Allow package managers». Compruébalo en el minuto uno: `rustup target add wasm32-unknown-unknown`. Si falla, pídelo al operador **una vez** y compila en GitHub Actions mientras tanto.

---

## 3. Los tres modos

Mira qué existe en `main`. No lo que dice el plan que debería existir.

```bash
git fetch origin main
git ls-tree -r origin/main --name-only | grep -E '^(engine|vendor/openmls|lib/wire|lib/messaging|infra/wire|docs/wire)/|^docs/protocol/WIRE_SPEC.md$' | head -50
git ls-remote --heads origin 'refs/heads/claude/wire-*'
```

El 27 de diciembre por la mañana no había nada de eso en `main` ni una sola rama `claude/wire-*` **[medido]**.

| Modo | Cuándo | Qué se audita | Qué deja |
|---|---|---|---|
| **A · Diseño** | No hay motor, o solo el experimento de F0 | El plan, contra modelos ejecutables y contra el OpenMLS real | Las correcciones al plan **antes** de programarlas, los modelos, el simulador mínimo y los ataques W1 a W22 escritos como pruebas que hoy están en rojo |
| **B · Pieza** | Hay código de alguna fase | Lo que existe, con los minutos del modo C. Lo que falta, con los del modo A | Lo mismo, y cada pieza entregada, atacada |
| **C · Puerta** | F2 a F7 entregadas | Todo, contra el servidor de pruebas y navegadores reales | Un veredicto para la puerta: cortar, recortar o plan B |

**En modo A, el tiempo no se tira.** Los ocho fallos de la Parte 4 se vieron sin una línea del motor, y corregirlos en el plan cuesta mucho menos que corregirlos en febrero. En ese modo:

- Una fila que ataca código que no existe se convierte en una **prueba escrita y en rojo**, en `engine/crates/wire-sim/tests/` o en `test/unit/wire/`, marcada para no romper la CI. Se marca `bloqueado`, con el motivo «escrita en `<fichero>`; espera a F‹n›».
- Lo que se puede comprobar hoy contra OpenMLS, SQLite, PostgreSQL o un navegador **se comprueba hoy**.

---

## 4. Lo que ya se ha comprobado, y lo que está mal en el plan

Hecho el 27 de diciembre, antes de escribir este documento. Repítelo tú: tarda diez minutos y te sirve de calentamiento.

### 4.1 Lo que se sostiene

| Dato del plan | Comprobación |
|---|---|
| Base del plan: `main` en `e5f4357` | Es la cabeza de `main` **[medido]** |
| La red alojada de XMTP cierra el 1 de febrero de 2027 | Lo dice XMTP en su blog **[fuente]** |
| OpenMLS 0.10.0, `openmls_rust_crypto` 0.7.0, mls-rs 0.58.2, ts-mls 2.0.1 | Son las últimas publicadas **[medido, crates.io y npm]** |
| La suite `0x0011` es X25519 con ML-KEM-768, AES-256-GCM, SHA-384 y Ed25519 | Coincide con el borrador 09 del IETF y con `openmls_traits` 0.7.0 **[medido]** |
| El borrador vuelve al IESG el 7 de enero con una objeción | Sigue así: «Has a DISCUSS» **[fuente]** |
| `sqlite-wasm-rs` tiene la opción `sqlite3mc` | Sí, en la 0.7.1 **[código]** |

### 4.2 Lo que el plan da por bueno y no lo es

Ocho correcciones. Las cuatro primeras cambian el diseño. Cada una tiene su fila en el bloque 1; ciérralas antes que nada.

**1 · «Escribiendo» puede dejar un chat mudo. [medido]**
El plan dice en 6.6 que lo efímero va «cifrado igual» y que perder miles no debe impedir abrir el siguiente mensaje. Con OpenMLS 0.10.0 tal como viene, sí lo impide. Cada mensaje cifrado gasta un número de la serie de quien escribe, y quien recibe solo acepta saltarse 1.000 (`SenderRatchetConfiguration`, 5 y 1.000 por defecto). Resultado del experimento del Anexo B, con la suite `0x0011`:

| Señales que se pierden | El siguiente mensaje de verdad |
|---:|---|
| 1.000 | Se abre |
| 1.001 | `TooDistantInTheFuture`. No se abre, ni ese ni los que vienen detrás |

A una señal cada tres segundos, son 50 minutos escribiendo mientras la otra persona tiene el móvil apagado. Subir el número no lo arregla: obliga al móvil a calcular miles de claves por un solo sobre. **Propuesta:** que lo efímero no gaste la serie de los mensajes. Una clave aparte por época, sacada del exportador de MLS, y otra por dispositivo.

**2 · El servidor lee el nombre del grupo. [medido]**
El plan dice en 6.10 que el servidor no sabe los nombres de grupo. Pero guarda la ficha para entrar (`GroupInfo`), y ahí van en claro las extensiones del grupo y las credenciales de todos. En el experimento, el nombre metido en una extensión y la cuenta del miembro se leen con un editor de texto. **Propuesta:** en las extensiones solo va lo que el servidor necesita para comprobar cambios. Nombre, foto y descripción, cifrados con una clave del grupo. Y 6.10 debe decir que el servidor ve también quién es dueño, quién es admin y qué puede hacer cada uno.

**3 · Un mensaje se puede callar copiando su número. [deducido]**
El plan descarta repetidos por `messageId` (6.3, punto 5). Ese número va fuera del sobre: el servidor lo ve. Quien lo conozca y sea miembro puede mandar antes otro mensaje con el mismo número, y los demás tirarán el bueno como repetido, sin avisar. **Propuesta:** la clave para descartar es grupo, dispositivo que firma y `messageId`, y el número de fuera tiene que coincidir con el de dentro.

**4 · La detección de huecos no ve el final. [deducido]**
La mejora M12 y el ataque W7 del plan prometen que, si el servidor calla un mensaje, se nota. Un contador solo descubre un hueco cuando llega el siguiente. Si el servidor calla el último, o todos desde cierto momento, no hay hueco que ver. **Propuesta:** que los dispositivos se digan cada cierto tiempo hasta dónde han visto, dentro del cifrado, y que el texto prometa solo eso.

**5 · «Con la web comprometida no se puede suplantar a un dispositivo» es falso. [deducido]**
Lo dice 6.8. Quien controla la web sirve el programa que tiene las claves: puede hacer lo que quiera. La doble puerta protege si roban la clave que firma los tokens, no si toman la web. Reescríbelo, y enlázalo con `docs/ops/reproducible-builds.md`.

**6 · Las carteras de contrato son una excepción a W1, W2 y L11. [deducido]**
Su firma la comprueba el servidor (6.1). Para esas personas, un servidor malicioso sí puede añadir un dispositivo. O se dice en la pantalla y en `docs/security/THREAT_MODEL.md`, o no se ofrecen.

**7 · El calendario se contradice.**
La puerta del 15 de enero pide «F8 sin fallos críticos ni altos», y F8 va del 13 al 18. Ese día F8 estará a medias. **Propuesta:** F8 empieza por los ataques de gravedad C y A y los cierra el 15; el resto, hasta el 18, con una segunda puerta el mismo 18.

**8 · El mismo código en los dos lados también falla en los dos lados.**
La decisión E8 del plan lo cuenta como ventaja: `wire-policy` es igual en el cliente y en el servidor. Un error ahí lo cometen los dos a la vez y ninguna prueba cruzada lo ve. **Propuesta:** una segunda versión de las reglas, escrita por otra persona a partir de `WIRE_SPEC.md` y en otro lenguaje, solo para comparar en las pruebas.

### 4.3 Avisos de seguridad que ya han tenido estas bibliotecas

OpenMLS 0.10.0 se publicó el 22 de diciembre, y la auditoría externa mira una versión anterior **[fuente]**. Cada aviso pasado es una prueba que el motor debe tener:

| Aviso | Qué era | Arreglado en |
|---|---|---|
| GHSA-qr9h-x63w-vqfm | La clave de un mensaje leído no se guardaba como gastada | **[sin verificar]** |
| GHSA-8x3w-qj7j-gqhf (alta) | Etiquetas de pertenencia y confirmación sin comprobar su longitud | 0.7.2 |
| GHSA-w62v-gv48-63rh | Una lista larga de extensiones cuesta el cuadrado de su tamaño, antes de autenticar | 0.9.0 |
| GHSA-rrmv-c79f-cf5r | Denegación de servicio al leer mensajes | 0.9.0 |
| GHSA-435g-fcv3-8j26 (libcrux) y GHSA-g433-pq76-6cmf (hpke-rs) | Fallos en los proveedores criptográficos | Los trae la 0.8.1 |

Busca los que hayan salido después: `cargo audit`, y las páginas de avisos de `openmls/openmls`, `cryspen/libcrux` y `cryspen/hpke-rs`.

---

## 5. Enemigos, activos y leyes

### 5.1 Quién ataca

| # | Quién | Qué puede hacer |
|---|---|---|
| Q1 | Alguien en Internet, sin cuenta | Abrir conexiones, mandar bytes, medir tiempos |
| Q2 | Una persona con cuenta, o mil cuentas suyas | Todo lo permitido, en bucle y a la vez |
| Q3 | Un contacto o miembro malicioso, con su propio programa | Saltarse todo lo que la app comprueba solo en la pantalla |
| Q4 | Un admin malicioso | Lo mismo, con permisos |
| Q5 | Un expulsado, o un dispositivo revocado, que guardó todo | Conoce claves, números y la ficha antigua del grupo |
| Q6 | **Nuestro servidor**, tomado u obligado | Callar, repetir, reordenar, mentir distinto a cada uno, inventar paquetes de claves, guardar todo |
| Q7 | Quien sirve la web | Dar otro programa. Este motor no lo resuelve: se dice |
| Q8 | Quien tiene el móvil desbloqueado, o copió el perfil del navegador | Leer ficheros, restaurar una copia vieja |
| Q9 | Quien consiguió la firma de la cartera con un engaño | Dar de alta un dispositivo como si fuera la persona |
| Q10 | Quien graba hoy para abrir mañana con un ordenador cuántico | Todo lo que pasó por la red |
| Q11 | Una dependencia de Rust, de npm o de GitHub Actions | Meter código en la compilación |

Las combinaciones cuentan más que los individuos: **Q3 con Q6** (un miembro que se entiende con el servidor), **Q5 con Q6** y **Q9 con Q6** son las tres que más rompen un protocolo así.

### 5.2 Qué se protege

Texto y adjuntos · quién escribió cada cosa · que lo enviado llega, una vez y en orden · quién está dentro · las claves del dispositivo y de la cuenta · el historial local · que la persona sepa la verdad en pantalla · que el servicio siga en pie.

### 5.3 Las leyes

Valen las doce del plan (L1 a L12). Añade estas ocho. Si el simulador no las comprueba, es un hallazgo.

| # | Ley |
|---|---|
| L13 | Si dos dispositivos creen estar en la misma época y no comparten secreto, alguien se entera. Nunca en silencio |
| L14 | Un sobre apartado se cuenta, se ve en algún sitio y no se pierde al reiniciar |
| L15 | Lo efímero no cambia nada que un mensaje de verdad necesite |
| L16 | Repetir cualquier petición, cualquier número de veces y en cualquier orden, deja el servidor igual que hacerla una vez |
| L17 | El servidor nunca puede añadir, solo proponer retirar, y solo con una baja firmada |
| L18 | Un dispositivo que vuelve tras cualquier ausencia acaba dentro o fuera, con una razón. Nunca atascado |
| L19 | Todo lo que crece tiene un tope: colas, tablas, árboles, reintentos, memoria |
| L20 | Ningún dato leído de la red cambia el estado ni la pantalla antes de comprobarse |

---

## 6. Bloque 0 · Arranque, inventario y línea base

**Para qué:** saber qué hay, tener el laboratorio en marcha y comprobar que tus herramientas ven.
**Salida:** `CUADERNO.md` empezado, el laboratorio arranca con una sola orden y todas las filas AR cerradas.

El laboratorio es: dos copias del servidor con una base PostgreSQL y un repartidor delante; tres navegadores con Playwright; un proxy que corta, retrasa, repite y reordena; y el SDK 5.2 real para el historial (`scripts/xmtp/lab/old-network.mjs`). Hay piezas hechas en `scripts/xmtp/lab/` y en `scripts/ui/slow-link.mjs`: reutilízalas.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| AR-01 | El modo (A, B o C) sale de lo que hay en `main` | Las tres órdenes de la Parte 3, con su salida | B |
| AR-02 | Hay una línea base: qué pruebas fallan ya hoy sin tocar nada | `npm run test:run`, `cargo test --workspace` si existe, y la lista de fallos con nombre | M |
| AR-03 | `sha256(dirección en minúsculas + "1")` da el identificador que ya usa cada persona | 50 direcciones, incluidas con mayúsculas mezcladas, contra el SDK 5.2 real | C |
| AR-04 | Cuántas personas tienen un identificador que **no** sale de esa cuenta | Buscar en el código quién se registra con otro número, y qué pasa con quien enlazó una segunda dirección al mismo buzón. Si hace falta leer datos de producción, prepara la consulta para el operador | C |
| AR-05 | Los tamaños de 3.4 del plan se repiten byte a byte | El mismo programa, en esta máquina. Los tiempos pueden variar; los bytes, no | M |
| AR-06 | El experimento del Anexo B da lo mismo | Ejecutarlo | A |
| AR-07 | No hay avisos de seguridad nuevos en las versiones fijadas | `cargo audit` y las tres páginas de avisos, con la hora de la consulta | A |
| AR-08 | El laboratorio arranca con una orden y se apaga sin dejar nada | La orden, dos veces seguidas | M |
| AR-09 | El proxy corta de verdad: mata la conexión después de que el servidor guarde y antes de que conteste | Un mensaje guardado en la base y sin respuesta en el cliente | A |
| AR-10 | Las herramientas ven: un fallo metido a propósito en cada una sale en rojo | Un control negativo por herramienta: simulador, fuzzing, análisis estático y búsqueda de secretos | A |
| AR-11 | Los números del plan sobre el repositorio siguen siendo ciertos | Recontar ficheros que nombran XMTP, y quién importa el SDK fuera de `lib/xmtp/client.ts` y `lib/xmtp/v8/` | B |

---

## 7. Bloque 1 · El diseño, contra 42 hipótesis

**Para qué:** encontrar los fallos que no se arreglan con código porque están en la idea.
**Cómo:** cada hipótesis afirma que el diseño está mal. Intenta **demostrarla**. Si no puedes, escribe qué lo impide, citando la parte del plan o de `WIRE_SPEC.md`. «Ya se verá al programarlo» es una demostración de que falta.
**Salida:** un PR que corrige el plan o `WIRE_SPEC.md`, con una línea por hipótesis demostrada.

### 7.1 Mensajes y orden

| ID | Hipótesis: el diseño está mal porque… | Cómo se demuestra o se descarta | G |
|---|---|---|---|
| H-01 | …lo efímero gasta la serie de los mensajes y, tras 1.001 perdidos, el chat no abre nada más | Anexo B. Después, el diseño corregido con 100.000 señales perdidas | A |
| H-02 | …un miembro calla el mensaje de otro repitiendo su `messageId` | Dos clientes y un servidor que deja pasar antes el falso. Mirar qué ve la víctima | C |
| H-03 | …el servidor mira la época antes que el repetido: un mensaje ya aceptado recibe `EpochTooOld`, se cifra otra vez y queda guardado dos veces | Aceptar, perder la respuesta, cambiar de época, reenviar los mismos bytes | A |
| H-04 | …al volver a cifrar tras `EpochTooOld` el contador del dispositivo avanza, y los demás leen «Falta un mensaje de Ana» sin que falte | Seguir el contador en ese camino | M |
| H-05 | …en un grupo con cambios frecuentes, un mensaje se vuelve a cifrar una y otra vez y no sale nunca | 250 dispositivos, un cambio por segundo y un cliente con 2 s de retraso | A |
| H-06 | …el servidor calla los últimos mensajes y nadie lo nota | Callar los últimos diez y esperar. Decir qué ve cada persona y cuándo | A |
| H-07 | …el orden único depende de que el servidor sea honrado: puede dar un cambio a unos y otro a otros para la misma época | Un servidor que miente. Los dos lados deben enterarse. OpenMLS da un testigo de época que se puede comparar (`epoch_authenticator`) | C |
| H-08 | …lo que no se puede abrir se aparta en silencio, y una partición de H-07 parece «unos cuantos fallos» | Qué umbral avisa, a quién y con qué palabras | A |
| H-09 | …la hora la pone quien escribe, y con ella se reordena, se falsea o se evita que un mensaje desaparezca | Reloj a un año, en los dos sentidos, con mensajes que desaparecen | M |
| H-10 | …los tramos de tamaño (256 B a 64 KB) se calculan antes de añadir firma y cabeceras, y el tamaño real delata el texto | Medir el sobre final de 1.000 textos de longitudes seguidas | M |

### 7.2 Quién entra y quién sale

| ID | Hipótesis: el diseño está mal porque… | Cómo se demuestra o se descarta | G |
|---|---|---|---|
| H-11 | …una firma de cartera conseguida con un engaño abre todos los chats en segundos y sin que nadie esté conectado. Es la mejora M3 del plan vista desde el otro lado | Recorrer el camino de Q9 paso a paso. Qué ven la dueña y sus contactos, y en cuánto tiempo | C |
| H-12 | …el servidor esconde la última baja de la cadena de una cuenta, y un dispositivo revocado vuelve a entrar en los grupos que no se enteraron | Servidor que congela la cadena. Los clientes deben exigir una punta reciente o compararla entre ellos | C |
| H-13 | …quien puede *proponer* desde fuera puede proponer más que salidas. MLS y OpenMLS permiten también altas, cambios de extensiones, claves previas y reinicios (`external_proposals.rs`) | Con la clave del servidor, mandar los cinco tipos. Solo la salida, y solo con la baja firmada, puede pasar | C |
| H-14 | …una invitación es un enlace que cualquiera reenvía, y W9 supone que es de una cuenta | Separar los dos tipos. Para el enlace: usos, caducidad, anulación, y qué sabe el servidor de él | A |
| H-15 | …el servidor da una ficha de grupo vieja, con un expulsado dentro, y quien entra cree que ese es el grupo | Ficha de la época anterior a la expulsión | A |
| H-16 | …el servidor inventa un grupo entero con cuentas falsas y se lo da a quien entra con un enlace | Qué ata el enlace al grupo verdadero | C |
| H-17 | …el identificador de un chat privado se calcula con las dos cuentas, y las cuentas salen de direcciones públicas: cualquiera puede preguntar si dos personas hablan | Pedir ese identificador sin ser parte. La respuesta, y su tiempo, deben ser iguales exista o no | A |
| H-18 | …alguien crea antes el chat privado de otras dos personas y lo ocupa | Crear con una cuenta que no es ninguna de las dos, y con una de las dos usando claves falsas de la otra | C |
| H-19 | …quien te bloqueó recibe igualmente un grupo nuevo, una bienvenida o un aviso | Los tres casos | M |
| H-20 | …con diez dispositivos como máximo, un Safari que borra el almacén tras días sin uso gasta uno cada vez, y la persona se queda fuera de su cuenta | Contar cuántas altas hace una persona normal en un año. Quién retira los muertos, y con qué firma | A |
| H-21 | …quien entra puede leer lo anterior a su entrada, o la app se lo promete | Las dos mitades: la criptografía y el texto de la pantalla | M |

### 7.3 Lo que el servidor sabe, guarda y olvida

| ID | Hipótesis: el diseño está mal porque… | Cómo se demuestra o se descarta | G |
|---|---|---|---|
| H-22 | …el nombre del grupo y las reglas van en claro en la ficha | Anexo B, y el diseño corregido | M |
| H-23 | …`accountId` parece anónimo y se deshace con la lista de direcciones de Ethereum | Un programa que lo haga con un millón de direcciones. Corregir 6.10 | M |
| H-24 | …los cambios de grupo caducan a los 90 días y un dispositivo apagado más tiempo no puede volver | Apagarlo 91 días de reloj simulado. Debe volver a entrar y decir lo que falta | A |
| H-25 | …un grupo callado 90 días pierde su ficha o su último cambio al borrar una partición | La ficha y el árbol no pueden vivir en lo que caduca | A |
| H-26 | …«nunca escribe en disco» falla con dos máquinas: si se avisan con `NOTIFY` de PostgreSQL, el aviso tiene un tope de unos 8.000 bytes y puede pasar por disco | Elegir el camino entre máquinas y mirar el disco | M |
| H-27 | …el aviso vacío a un iPhone tiene que enseñar algo, y ese algo cuenta más de lo que decimos | Qué se ve con la app cerrada, en cada sistema | B |
| H-28 | …«mis dispositivos» guarda leídos, bloqueos y ajustes: quien entra ahí lo sabe todo, y un dispositivo revocado sigue dentro hasta que alguien lo saque | Medir ese hueco. Debe ser el primer grupo del que sale | A |

### 7.4 Claves, almacén y fallos comunes

| ID | Hipótesis: el diseño está mal porque… | Cómo se demuestra o se descarta | G |
|---|---|---|---|
| H-29 | …restaurar una copia vieja del almacén reutiliza claves, y el dispositivo no puede saberlo solo | Quién se lo dice, y en qué momento: tiene que ser **antes** de cifrar nada | C |
| H-30 | …la clave del almacén vive junto al almacén y no protege del que copia el perfil | Decir de quién protege cada opción de O4, sin adornos | M |
| H-31 | …el cifrado de SQLite puede no autenticar las páginas, o dejar fuera el diario y los temporales | Qué cifra usa, qué ficheros cubre y qué pasa si se cambia un byte | A |
| H-32 | …borrar un secreto de una tabla no lo borra del fichero | Buscarlo en las páginas libres | A |
| H-33 | …`wire-policy` es el mismo en los dos lados y un error pasa por los dos | La segunda implementación de la corrección 8 | A |
| H-34 | …la firma que da de alta un dispositivo se puede confundir con otra que la app ya pide: entrar, abrir la private wallet o vincular un ordenador | Una tabla con todas las firmas que se piden hoy. Ojo a `lib/aztec/wallet/keys.ts`: esa firma **es** la llave del dinero | C |
| H-35 | …el teléfono aprueba solo textos conocidos (`lib/link/known-asks.ts`) y el nuevo no está: nadie podrá vincular un ordenador, o aprobará algo que no ha leído | Leer ese fichero y añadir el texto nuevo a la especificación | A |
| H-36 | …el número de la suite puede cambiar: esta misma suite era `0x004E` en `openmls_traits` 0.6.0 y es `0x0011` en la 0.7.0 **[medido]** | Qué se guarda en disco, y qué pasa al subir de versión con grupos ya creados | A |
| H-37 | …quedan sin proteger de un ordenador cuántico las firmas, y alguien lo lee como «todo es poscuántico» | Revisar cada frase pública que lo diga | M |

### 7.5 El paso a la gente

| ID | Hipótesis: el diseño está mal porque… | Cómo se demuestra o se descarta | G |
|---|---|---|---|
| H-38 | …el historial importado resucita mensajes borrados o caducados | Una base con los tres casos: borrado para mí, borrado para todos y desaparecido | A |
| H-39 | …quien no abra la app antes del 1 de febrero pierde lo que no se había descargado, y nadie se lo dice | Qué recupera, y qué se le avisa | A |
| H-40 | …en la vuelta atrás, lo escrito en la red nueva desaparece, y quien la sufre cree que se lo han borrado | El texto exacto y el ensayo | A |
| H-41 | …las communities solo renacen si el dueño o un admin abre la app: las demás mueren | Contar cuántas tienen un dueño activo. Decidir qué pasa con las otras | A |
| H-42 | …las pruebas G7 atan pagos al identificador antiguo: para quien no lo conserve (AR-04), un contacto «verificado» deja de serlo, o peor, sigue pareciéndolo | Leer `lib/aztec/peer-binding.ts` y probar los dos casos | C |

---

## 8. Bloque 2 · Modelos que se pueden ejecutar

**Para qué:** un modelo pequeño recorre **todos** los órdenes posibles. Las pruebas, solo los que se te ocurren.
**Con qué:** para el protocolo de mensajes, TLA+, Quint o Stateright (este último es Rust, y sus trazas se pueden pasar al código). Para quién puede leer qué, Tamarin: el proyecto ya lo usó con `lib/crypto/pq-envelope/pq-session.spthy`, y `FORMAL.md` cuenta dónde se quedó sin memoria.
**Tamaño:** empieza por tres clientes, un grupo, dos mensajes, un cambio y un corte. Crece solo si termina en minutos.
**Trampa:** un modelo sin comprobación de que *algo bueno puede pasar* demuestra cualquier cosa. Es lo que ocurrió con el primer lema de Tamarin de este proyecto. FM-09 no es opcional.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| FM-01 | Modelo del registro de un grupo: servidor doble, N clientes, cortes, repeticiones y muertes a mitad. Cumple L1, L2, L3, L5, L8 y L9 | Exploración completa del tamaño declarado. Escribe cuántos estados | A |
| FM-02 | La máquina de estados del envío no tiene ningún final que la persona no vea | Dibujar todos los estados y transiciones. Cada uno, con su texto en pantalla | A |
| FM-03 | Respuesta perdida, cambio de época y reenvío, en cualquier orden, dan un solo mensaje | H-03 y H-04, en el modelo | A |
| FM-04 | Dos altas a la vez del mismo chat privado acaban en un solo grupo, y nadie se queda con mensajes en el que perdió | L10 | C |
| FM-05 | Entrar por su cuenta, expulsar y renovar claves, a la vez, no dejan a nadie atascado | L18, con justicia declarada | A |
| FM-06 | Tamarin: con el servidor malicioso, nadie lee un chat sin una autorización firmada por una cuenta miembro | Lema de secreto y lema de autorización. Declara qué queda fuera | C |
| FM-07 | Tamarin: un dispositivo revocado, con ayuda del servidor, no vuelve si algún miembro vio la baja. Y qué pasa si nadie la vio | H-12, en el modelo | C |
| FM-08 | Una invitación no sirve en otro grupo, después de caducar ni más veces de las permitidas | Lema por cada una | A |
| FM-09 | Cada modelo tiene una traza en la que todo sale bien, y una versión estropeada en la que la ley cae | Las dos salidas, por cada modelo | A |
| FM-10 | Las trazas del modelo, ejecutadas contra `wire-core` y el servidor reales, dan el mismo resultado | Pasar 1.000 trazas al código. En modo A, dejar el traductor escrito | A |
| FM-11 | Cada modelo dice lo que **no** cubre | Una lista en su cabecera. Sin ella, la fila no cuenta | M |

---

## 9. Bloque 3 · Criptografía y MLS

**Para qué:** OpenMLS hace la parte difícil. Los fallos estarán en cómo se le llama, en lo que deja a la aplicación y en lo que cambia al compilar para el navegador.
**Regla:** todo lo de este bloque se ejecuta en WebAssembly y en nativo. Un vector que pasa solo en nativo no dice nada del móvil.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| K-01 | No se puede crear ni aceptar un grupo con otra suite que no sea la elegida | Intentarlo por los tres caminos: crear, bienvenida y entrar por su cuenta | C |
| K-02 | El acuerdo híbrido necesita sus dos mitades | Cambiar solo la parte ML-KEM, y luego solo la X25519: el secreto debe cambiar en los dos casos. Contrastar con los vectores del borrador | C |
| K-03 | ML-KEM-768, SHA-384, AES-256-GCM, HKDF y Ed25519 dan los vectores oficiales en los tres navegadores | Vectores de NIST ACVP y de los RFC, dentro de la página | A |
| K-04 | Los vectores de RFC 9420 pasan en la copia de `vendor/`, compilada como en producción | La batería de vectores, con las mismas opciones que el paquete final | A |
| K-05 | Otra biblioteca entiende nuestros mensajes, y nosotros los suyos | Con mls-rs y con ts-mls: crear, añadir, escribir, expulsar y renovar. Si no tienen la suite `0x0011`, con la `0x0001`, y se dice | A |
| K-06 | El paquete de producción no lleva opciones de prueba | `cargo tree -e features`: fuera `test-utils`, `crypto-debug`, `content-debug`, `generate-kats` y todas las `*-draft` que no se usen. `content-debug` y `crypto-debug` pueden escribir secretos | C |
| K-07 | Lo que OpenMLS deja a la aplicación está hecho, punto por punto | Buscar en su código cada «caller must» y «application is responsible». Una línea por cada uno: dónde lo hacemos y con qué prueba | C |
| K-08 | Las credenciales se comprueban en cada entrada: bienvenida, alta, cambio, entrada por su cuenta, propuesta y árbol recibido | OpenMLS no las mira: en los seis casos, una credencial falsa debe caer en nuestro código | C |
| K-09 | El azar viene del navegador; si falla, todo se detiene | Sustituir `crypto.getRandomValues` por uno que falla, uno que repite y uno que da ceros | C |
| K-10 | Ninguna pareja de clave y número se usa dos veces (L7) | Apuntar el resumen de cada pareja en el simulador y buscar repetidas, con muertes a mitad y con copias restauradas | C |
| K-11 | Un secreto usado desaparece de la memoria y del disco | Volcar la memoria del WebAssembly y el fichero, y buscar la clave conocida. Decir lo que no se puede garantizar en un navegador | A |
| K-12 | Las comparaciones de secretos no dependen del contenido | Medir con dos grupos de entradas y una prueba estadística. En WebAssembly, decir el límite | M |
| K-13 | Las firmas Ed25519 se comprueban en modo estricto, igual en los dos lados | Puntos de orden bajo y firmas maleadas: cliente y servidor contestan lo mismo | A |
| K-14 | Un paquete de claves caducado, del futuro o ya usado se rechaza. El de reserva se cambia pronto | Los tres casos, y el servidor que da siempre el de reserva para debilitar | A |
| K-15 | Cada firma y cada resumen llevan una etiqueta propia que no vale en otro sitio | Tabla de todas las etiquetas, y probar cada valor firmado en el lugar de los demás. Ampliar `docs/security/DOMAINS.md` | C |
| K-16 | Las claves que se sacan del exportador llevan nombre, contexto y longitud distintos por uso | Lista de usos: efímero, nombre del grupo, llamadas y adjuntos | A |
| K-17 | Los números de tolerancia están elegidos, no heredados | Desorden 5, salto 1.000 y épocas pasadas 0 son los de fábrica **[código]**. Justificar cada uno con lo que hace el servidor | A |
| K-18 | Cambiar de suite con el grupo en marcha funciona y no pierde mensajes | Ensayo de `reinit` con diez dispositivos, uno de ellos apagado a mitad | A |
| K-19 | Nadie puede forzar una suite o una versión más débil | Servidor que solo ofrece paquetes viejos, o que esconde los nuevos | C |
| K-20 | Lo desconocido se trata bien: extensiones, propuestas y versiones futuras | Valores de relleno (GREASE) y sobres de una versión 2 inventada | M |
| K-21 | Los seis avisos de 4.3 tienen cada uno su prueba en nuestro código | Uno por uno | A |
| K-22 | `vendor/openmls` es, byte a byte, lo publicado | Descargar el paquete de crates.io, comparar huellas y comprobar `VENDORED.json` | A |
| K-23 | Los dos proveedores criptográficos dan los mismos bytes | Cifrar con uno y abrir con el otro, y al revés | M |
| K-24 | Ninguna clave pasa de sus límites de uso | Calcular el peor caso con una semana sin renovar y el máximo de mensajes | M |
| K-25 | Todo lo que lee bytes ajenos aguanta basura | Fuzzing de cada lector, con los vectores buenos como semillas. Una hora en total, y cada caída, a la batería | A |

---

## 10. Bloque 4 · Identidad y dispositivos

**Para qué:** aquí se decide quién es quién. Si esto falla, el cifrado protege la conversación con la persona equivocada.
**Lee:** 6.1 del plan, `lib/link/known-asks.ts`, `lib/auth/linkedDevices.ts`, `lib/same-person/core.ts`, `lib/transparency/log.ts`, `docs/design/SAME_PERSON.md` y `docs/security/NAME_TRANSPARENCY.md`.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| I-01 | El texto que se firma dice qué se autoriza, para qué red, hasta cuándo, y no vale en otro sitio | Firmarlo y usar la firma como inicio de sesión, como private wallet, en la otra red y mañana | C |
| I-02 | La cadena de una cuenta no se puede alterar, bifurcar, recortar ni reordenar sin que se note | Los cuatro ataques, con el servidor mintiendo | C |
| I-03 | Dos altas a la vez desde dos dispositivos no rompen la cadena | Simultáneas, 1.000 veces | A |
| I-04 | El tope de diez no deja fuera a nadie honrado | Diez dispositivos muertos y uno nuevo. Recuerda C2-036 y C1-010: ya pasó con XMTP | A |
| I-05 | Un dispositivo revocado no puede leer, escribir, reconectar, entrar por su cuenta, recibir avisos ni dejar paquetes de claves | Los seis intentos, con todo lo que sabía antes de la baja | C |
| I-06 | Cuánto tarda una baja en tener efecto en todos los grupos | Medirlo con 1, 50 y 300 chats, con y sin alguien conectado. Decirlo en la pantalla | A |
| I-07 | Un dispositivo nuevo avisa a los demás de la cuenta y a los contactos, sin depender del servidor | Servidor que calla el aviso | C |
| I-08 | Quien entra solo con llave de acceso firma sus altas con la clave correcta y puede volver desde otro dispositivo | Seguir `lib/g8/passkeyAccount.ts`. Alta en un móvil, entrada en otro | A |
| I-09 | Una cartera de contrato está marcada como comprobada por el servidor, y el contacto lo ve | Pantalla y dato. Proveedores que se contradicen o no contestan: se rechaza | A |
| I-10 | Vincular un ordenador desde el teléfono sigue funcionando, y el teléfono no firma nada que no entienda | Texto cambiado en una letra: no se firma. Es el fallo C2-018, que ya ocurrió | C |
| I-11 | El registro de altas no puede enseñar una versión a unos y otra a otros sin que se descubra | Dos clientes comparan lo que han visto dentro de su chat (`lib/transparency/gossip.ts`) | A |
| I-12 | «Misma persona», el número de seguridad y los contactos verificados siguen valiendo tras el cambio | `test/unit/same-person` con el motor propio. Nada pasa a verificado por sí solo | C |
| I-13 | Borrar la cuenta retira todos sus dispositivos y sus grupos, y nadie puede heredar el identificador | Borrar, y volver a crear con la misma cartera | A |
| I-14 | Dos cuentas en el mismo navegador no comparten claves, ficheros ni avisos | Entrar con una, salir, entrar con la otra y buscar restos | C |
| I-15 | El agente (`packages/ledgerchat-agent`) usa el mismo motor y las mismas reglas, y no puede más de lo que le dieron | Un agente que intenta expulsar, invitar y leer otro chat | A |

---

## 11. Bloque 5 · Un mensaje, de la tecla a la pantalla

**Para qué:** que ningún mensaje se pierda, se repita, se desordene ni mienta sobre su estado.
**Herramienta principal:** `wire-sim`. Si no existe, escribe el mínimo: tres clientes, un servidor, red y reloj inventados, y las leyes comprobadas después de cada paso.
**Referencia de lo que ya pasó:** C1-011 a C1-019 en `docs/audit/PRODUCCION/CUENTA_1.md`. Casi todos eran mensajes que se veían como enviados y no lo estaban. Cada uno debe ser imposible aquí, con su prueba.

### 11.1 El simulador

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| S-01 | El simulador ejecuta el código de producción, no una copia | Leer sus dependencias: `wire-core` y `wire-server` de verdad, sin ramas `cfg(test)` que cambien la lógica | A |
| S-02 | La misma semilla da siempre lo mismo, también en otra máquina | La misma semilla tres veces, y en la CI. Comparar el resumen de la traza entera | A |
| S-03 | Ve: cada ley L1 a L20 cae si se estropea su regla | Veinte versiones estropeadas. La que no salte es un hallazgo del simulador | A |
| S-04 | Los cortes caen **entre** instrucciones que escriben, no solo entre funciones | Matar en cada escritura a disco de un envío, una recepción y un cambio de grupo, una por una | A |
| S-05 | El azar del simulador llega a los rincones | Medir la cobertura del código por semilla. Lo que nadie visita en 10.000 semillas, visitarlo a propósito | M |
| S-06 | Un millón de mensajes con todo encendido: ninguno perdido y ninguno repetido | La orden, el tiempo y el margen de 1.4 | C |

### 11.2 Enviar

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| S-07 | «Enviado» significa guardado en el servidor, en las dos máquinas | Matar la máquina justo después de contestar. El mensaje tiene que seguir | C |
| S-08 | Cerrar la app en cualquier punto del envío no lo pierde ni lo repite | Matar en cada uno de los pasos de 6.3, 1.000 veces cada uno. Es C1-015, que hoy falla 1 de cada 20 | A |
| S-09 | La respuesta se pierde, y el reenvío no crea otro | El proxy corta la vuelta. Mismos bytes, mismo número de orden | A |
| S-10 | Un mensaje que no puede salir se queda a la vista, con su motivo y un botón | Sin red, sin sesión, expulsado, bloqueado, demasiado grande, disco lleno, versión vieja | A |
| S-11 | Escribir diez mensajes sin red y volver los entrega en orden | Con un cambio de grupo por medio | A |
| S-12 | Escribir desde dos dispositivos a la vez da el mismo orden en todos | 10.000 rondas | A |
| S-13 | Un mensaje de 0 letras, de 64 KB, de 64 KB y una letra, y solo de emojis | Límite claro antes de cifrar. Nunca un error después de decir «enviado» | M |
| S-14 | Lo que se envía en la primera milésima, antes de que el chat termine de abrir, llega | Automatizarlo con un clic a los 0, 50 y 200 ms | A |

### 11.3 Recibir

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| S-15 | Abrir, guardar y mover el cursor es una sola transacción | Matar entre cada par de escrituras | A |
| S-16 | Un sobre que no se abre no detiene a los demás, se cuenta y sobrevive al reinicio | Sobre estropeado en la posición 1, en medio y al final | A |
| S-17 | Repetidos, desordenados y de hace una semana | Repetir cada sobre tres veces, en otro orden. Ni un duplicado en pantalla | A |
| S-18 | El hueco se dice con las palabras justas, y desaparece si el mensaje llega | H-04 y H-06 en la pantalla real | M |
| S-19 | Con 50.000 mensajes esperando, la app abre y se puede usar | Tiempo hasta escribir, y memoria. Los nuevos no esperan a los viejos | A |
| S-20 | Un mensaje para un grupo al que todavía no he entrado se guarda hasta que entre | Adelantar el mensaje a la bienvenida | A |
| S-21 | Volver del modo avión, del reposo y de un cambio de red no abre dos conexiones ni deja un hueco | 200 ciclos en cada navegador | A |

### 11.4 Efímero, contenido y control

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| S-22 | 100.000 señales efímeras perdidas no cambian nada | H-01 con el diseño corregido | A |
| S-23 | Lo efímero no llega al disco del servidor, ni en registros, ni en la copia de seguridad, ni en el aviso entre máquinas | Buscar una marca conocida en todos los ficheros del servidor | M |
| S-24 | Nadie edita, borra, fija o reacciona en nombre de otro | Cada acción, mandada por quien no debe. `lib/chat/message-authority.ts` decide hoy: que decida igual | A |
| S-25 | Borrar para todos borra en todos, también en quien estaba desconectado, y en el índice de búsqueda | Buscar el texto después, en la pantalla y en el fichero | A |
| S-26 | Lo que desaparece, desaparece aunque la app esté cerrada, y no vuelve al importar ni al sincronizar | Reloj adelantado, dispositivo apagado y dispositivo nuevo | A |
| S-27 | Un mensaje de control inventado no hace nada ni se ve como código | Cada tipo `__…__` y `hl.*` de `lib/xmtp/message-kind.ts`, mandado por un extraño. Es W16 | A |
| S-28 | Mandar un tipo que la otra app no conoce se dice, y no se pierde | Versión nueva con versión vieja | M |
| S-29 | El reloj a un año no impide nada | W21, con enviar, recibir, entrar, renovar y caducar | A |
| S-30 | La misma batería pasa contra el adaptador de Labs y contra el propio | Un solo fichero de pruebas y dos adaptadores. Las diferencias, una por una, con su decisión | A |

---

## 12. Bloque 6 · Grupos, comunidades e invitaciones

**Para qué:** los cambios de miembros son donde los protocolos de grupo se rompen y donde entran los intrusos.
**Método:** escribe primero la tabla completa de quién puede hacer qué: filas, los papeles (dueño, admin, miembro, invitado, expulsado, servidor, extraño); columnas, cada acción. Cada casilla es una prueba, en el servidor **y** en cada cliente. No vale probar solo una esquina.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| G-01 | Cada casilla de la tabla de permisos, en los dos lados | Generar las pruebas desde la tabla. Un cliente modificado manda lo que no puede | C |
| G-02 | Las dos versiones de `wire-policy` deciden igual | Un millón de cambios al azar, válidos y no. Cada diferencia es un hallazgo | A |
| G-03 | Un cambio aceptado por el servidor y rechazado por un cliente no deja a ese cliente mudo sin saberlo | Servidor con las reglas quitadas. Los móviles se niegan, avisan y dicen qué hacer | A |
| G-04 | Dos cambios a la vez: gana uno, y el otro se rehace sin perder su intención | Expulsar a A y añadir a B a la vez, 10.000 veces | A |
| G-05 | Expulsar a quien está entrando, y entrar mientras te expulsan | Las dos carreras. El resultado final cumple la última orden aceptada | C |
| G-06 | Quien sale no lee ni un mensaje posterior, tampoco los que estaban a mitad de envío | Guardar todos sus bytes y claves, e intentar abrir lo siguiente. Con la ayuda del servidor | C |
| G-07 | Quien entra no lee nada anterior por el motor | Lo mismo, al revés | A |
| G-08 | La entrada por su cuenta solo pasa con autorización comprobada por cada miembro | Sin firma, con firma de otra cuenta, de otro grupo, caducada, ya usada, y de alguien que ya no puede invitar | C |
| G-09 | Echar a quien invitó no deja vivas sus invitaciones | Decidir la regla, escribirla y probarla | A |
| G-10 | Una invitación por enlace se puede anular, y se nota en segundos | Anular con el enlace abierto en otra ventana | A |
| G-11 | El secreto del enlace no llega al servidor ni a sus registros | Va detrás de `#`. Buscarlo en los registros, en la analítica y en la vista previa de enlaces | A |
| G-12 | El último dueño no puede desaparecer | Salir, borrar la cuenta y perder el único dispositivo. Qué pasa con la community | A |
| G-13 | Quien se atasca se repara solo, una vez, y no en bucle | Estropear el estado de un cliente. Contar los reintentos y los avisos a los demás | A |
| G-14 | Mil reparaciones a la vez no tumban un grupo de 250 | Todos los clientes fallan al mismo tiempo | A |
| G-15 | Una renovación de claves semanal repartida no se junta | Un año de reloj simulado con 250 dispositivos. Máximo de cambios por minuto | M |
| G-16 | Añadir de golpe a 249 dispositivos funciona en un móvil modesto con mala red | 685 KB **[medido en el plan]**, a 300 kbps. Tiempo, memoria y qué ve la persona | A |
| G-17 | Llegar al tope de 250 se dice antes, no con un error | 249, 250 y 251. Recuerda que son dispositivos, no personas: ¿cuántas personas caben? | M |
| G-18 | Una bienvenida perdida no deja a nadie fuera | Tirar la bienvenida. Entra por su cuenta, sin ayuda | A |
| G-19 | Un cambio mal hecho por un miembro no rompe el grupo | Fuzzing con estructura: un cambio bueno con un campo cambiado, 100.000 veces, contra el servidor y contra un cliente sin servidor | A |
| G-20 | El nombre, la foto y la descripción los ve quien está dentro, y el servidor no | H-22 corregido. Buscar el nombre en la base de datos entera | M |
| G-21 | Nombre, foto o reglas cambiados a la vez por dos admins acaban igual para todos | 1.000 rondas | M |
| G-22 | Una community abierta y una cifrada nunca se confunden en pantalla, y la abierta se ve aunque el motor no arranque | Mejora M14 del plan. Motor bloqueado a propósito | A |
| G-23 | Cada community tiene su grupo nuevo una sola vez, aunque dos admins abran a la vez | Dos admins, el mismo segundo. Un grupo, no dos | A |
| G-24 | El expulsado de antes del cambio no vuelve a entrar con la migración | La lista de miembros sale de la base; el grupo antiguo, de XMTP. Comparar las dos y decidir quién manda | C |

---

## 13. Bloque 7 · El servidor

**Para qué:** el servidor es a la vez el árbitro y un enemigo. Se audita dos veces: que aguante a los demás, y que los demás aguanten al servidor.
**Regla:** nunca contra producción. Contra el laboratorio, o contra un despliegue de pruebas que el operador haya creado para esto.

### 13.1 Quién entra

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| V-01 | Sin token, con token caducado, de otra audiencia, de pruebas, firmado con otro algoritmo o sin algoritmo: fuera | Los siete casos, por WebSocket y por HTTP | C |
| V-02 | Con token bueno y sin la firma del dispositivo: fuera | Y con la firma de otro dispositivo de la misma cuenta | C |
| V-03 | El reto es de un solo uso, caduca y va atado a esta conexión y a este servidor | Repetirlo, llevarlo a otra conexión, y pasarlo por un intermediario | C |
| V-04 | Una sesión revocada deja de servir en las conexiones **ya abiertas** | Revocar con el WebSocket abierto y medir cuánto tarda | A |
| V-05 | Un dispositivo solo lee y escribe en sus grupos | Todos los mensajes del protocolo, con el identificador de un grupo ajeno. Sin decir si existe | C |
| V-06 | Una página de otro sitio no puede abrir el WebSocket con la sesión de la víctima | Comprobar `Origin`, y que el token no va en una cookie ni en la dirección | A |
| V-07 | Cambiar la clave que firma los tokens no echa a nadie ni deja entrar a nadie | Cambio con las dos claves vivas, y retirada de la vieja | A |

### 13.2 Guardar y ordenar

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| V-08 | El orden no tiene huecos ni repeticiones con las dos máquinas escribiendo | 10.000 mensajes por grupo desde 50 conexiones. Matar una máquina a mitad | A |
| V-09 | Contesta solo cuando está en disco | Matar PostgreSQL de golpe tras la respuesta. `synchronous_commit` y la réplica, comprobados y no supuestos | C |
| V-10 | Quien lee no se salta un mensaje que se estaba guardando | Lector y escritores a la vez, con esperas metidas entre reservar el número y confirmar | A |
| V-11 | Repetir cualquier petición no cambia nada (L16) | Cada petición, tres veces, y dos veces a la vez | A |
| V-12 | La base no se queda bloqueada por un cliente lento | Un cambio enorme en un grupo no detiene a los otros. Tiempo máximo del bloqueo | A |
| V-13 | Caducar borra de verdad, y no borra lo que hace falta | Tamaño antes y después (mejora M11 del plan). H-24 y H-25 | A |
| V-14 | Las migraciones se aplican con el servicio en marcha y se pueden deshacer | Con carga. La versión vieja y la nueva conviven durante el despliegue | A |
| V-15 | Restaurar una copia de ayer no rompe el protocolo | Los clientes van por delante del servidor: números de orden, épocas y cursores. **Este caso casi nunca se prueba** | C |

### 13.3 Aguantar

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| V-16 | Todo tamaño se comprueba antes de reservar memoria | Longitudes falsas, listas anidadas, árboles de 100.000 hojas, compresión explosiva | A |
| V-17 | Comprobar un cambio cuesta un tiempo acotado | El peor cambio válido con 250 dispositivos poscuánticos, y mil a la vez | A |
| V-18 | Cada petición cara tiene un límite por cuenta y otro por red, y se cuenta lo que cuesta | Crear grupos, pedir paquetes de claves, entrar, suscribirse. Mil cuentas a la vez | A |
| V-19 | Nadie agota los paquetes de claves de otro | W11. Y qué pasa cuando solo queda el de reserva | A |
| V-20 | Conexiones lentas, mudas o que no leen no se comen la memoria | 10.000 conexiones que no leen. Tope de cola por conexión y corte | A |
| V-21 | 1.000 y 10.000 dispositivos, 300 mensajes por segundo durante una hora | Latencia al 50, 95 y 99 %, memoria y conexiones a la base. El punto exacto donde se rompe | A |
| V-22 | Matar una máquina en plena carga no pierde nada aceptado | Diez veces, en momentos distintos | C |
| V-23 | Todos vuelven a la vez tras una caída y el servidor no se vuelve a caer | 10.000 reconexiones, con espera repartida | A |
| V-24 | Base de datos caída, lenta, llena o de solo lectura: se dice que no, y nunca «enviado» | Los cuatro casos | A |
| V-25 | Un mensaje hace pánico en el código y el proceso sigue | Fuzzing con el servidor en marcha. Ningún `unwrap` que llegue desde la red | A |

### 13.4 El servidor como enemigo

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| V-26 | Añadir un dispositivo suyo a un chat | W1. Todos los clientes lo rechazan y lo dicen | C |
| V-27 | Dar claves falsas de un contacto, en el primer contacto y en uno antiguo | W2. En el primero, decir con claridad de qué protege y de qué no | C |
| V-28 | Dar historias distintas a dos personas | W3 y H-07 | C |
| V-29 | Callar, repetir, reordenar y retrasar | W7, con el límite de H-06 escrito | A |
| V-30 | Proponer algo que no sea una salida firmada | H-13 | C |
| V-31 | Devolver un estado viejo a un cliente recién abierto | Ficha, cadena y paquetes de hace un mes | A |
| V-32 | Los registros, las métricas, los errores y los volcados no llevan cuentas, grupos, direcciones, tokens ni texto | W18. Ejecutar la batería entera con marcas conocidas y buscarlas en **todo** lo que el servidor escribe | A |
| V-33 | Lo que sí sabe está escrito, completo, en el modelo de amenazas | Con la base de datos en la mano: qué se deduce de una persona en un mes. Comparar con 6.10 | M |
| V-34 | Una copia de seguridad se restaura de verdad en una base vacía | Ensayo cronometrado. Es P7 de `docs/audit/PRODUCCION/PUERTAS.md`, que nunca se ha hecho | A |
| V-35 | `infra/wire` no abre nada de más | Puertos, métricas, base sin dirección pública, imagen fijada por huella, usuario sin privilegios | A |
| V-36 | Un cambio en `main` no despliega el servidor solo | Es lo que pasa hoy con el de XMTP en Fly. Proponer la puerta | M |

---

## 14. Bloque 8 · Almacén y navegador

**Para qué:** el móvil cierra la app cuando quiere, borra ficheros cuando quiere y abre dos pestañas a la vez.
**Dato que condiciona el diseño:** `/chat` no está aislado entre orígenes a propósito (comentario en `middleware.ts`), así que no hay memoria compartida entre hilos. Y `sqlite-wasm-vfs` 0.3.1 avisa de que **no admite varias conexiones a la misma base ni el modo WAL** **[código]**. Todo lo que dependa de eso está mal.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| N-01 | La frase escrita no aparece en ningún fichero del navegador | `scripts/xmtp/local-db-encryption.mjs` adaptado: base, diario, temporales, caché, IndexedDB, `localStorage` y registro de la consola | A |
| N-02 | Tampoco los nombres, las cuentas, los números de grupo ni el índice de búsqueda | La misma búsqueda con esas marcas | A |
| N-03 | Un byte cambiado en el fichero se detecta | En la cabecera, en una página y en el diario | A |
| N-04 | Una copia de ayer restaurada se detecta antes de cifrar nada | H-29 en un navegador real: copiar el perfil, escribir, restaurar, escribir | C |
| N-05 | Cerrar en cualquier escritura deja la base legible | `scripts/xmtp/cut-writes.mjs` adaptado. Es C1-001, que dejó a gente sin chats | C |
| N-06 | Sin espacio: se dice, no se pierde nada y se recupera al liberar | Cuota llena al enviar, al recibir, al importar y al entrar en un grupo | A |
| N-07 | El sistema borra el almacén: la persona vuelve a sus chats sin ayuda y sin gastar dispositivos sin fin | H-20 en Safari | A |
| N-08 | Modo privado, almacenamiento bloqueado y navegador viejo: se explica | Los tres, en los tres navegadores | M |
| N-09 | Solo hay un motor por cuenta aunque haya cinco pestañas | Web Locks. Abrir y cerrar pestañas al azar, 10.000 veces | C |
| N-10 | Si la pestaña que lleva el motor muere, se congela o se cierra, otra sigue en menos de un segundo | Matar el proceso, suspenderlo y cerrarlo. En la congelada, el candado no se suelta: comprobar que no hay dos motores al despertar | C |
| N-11 | Dos versiones de la app abiertas a la vez no dañan la base | Pestaña vieja y pestaña nueva, con migración de por medio | A |
| N-12 | La migración de la base se puede cortar y repetir | Cortar en cada paso | A |
| N-13 | El Worker cae y la pantalla sigue; el Worker vuelve y nada se repite | Provocar un pánico en cada función del puente | A |
| N-14 | El puente no se fía de nadie | Mensajes al Worker con tipos, tamaños y órdenes imposibles | M |
| N-15 | Cada `unsafe` tiene su motivo, y su prueba | Lista completa. `cargo miri` donde se pueda | A |
| N-16 | El resto del código no puede entrar en pánico con datos ajenos | `clippy` con `unwrap_used`, `expect_used`, `indexing_slicing` y `arithmetic_side_effects` en los crates que leen de la red | A |
| N-17 | El Worker no guarda claves en la consola, en los errores ni en los informes | Provocar cada error y leer lo que sale | A |
| N-18 | Cerrar sesión borra lo que se dice que borra, y conserva lo que se dice que conserva | `scripts/ui/after-sign-out.mjs` con el motor propio | A |
| N-19 | El WebAssembly que carga la página es el que se compiló | Huella fijada en la app. Un byte cambiado: no arranca, y lo dice | A |
| N-20 | El tamaño, el arranque y la memoria cumplen | 2 MB en brotli de meta, 4 de tope; arranque por debajo de 3 s con el procesador seis veces más lento | A |
| N-21 | 10.000 mensajes y 300 chats: abrir, buscar y escribir siguen siendo inmediatos | Tiempos al 50 y al 95 %, en un perfil de móvil modesto | M |
| N-22 | Una hora abierta y otra en segundo plano no gasta batería ni memoria sin razón | Contar despertares, conexiones y memoria | M |
| N-23 | Con `NEXT_PUBLIC_WIRE` apagado, el paquete no lleva nada del motor | Buscar el fichero y una marca suya en `.next`. Los presupuestos de `perf/budgets.json` no cambian | A |
| N-24 | La política de seguridad de contenido no se afloja | Comparar `buildCsp` de antes y de después. `wasm-unsafe-eval` ya está; no hace falta más | A |

---

## 15. Bloque 9 · Historial, corte y vuelta atrás

**Para qué:** la gente perdona un botón feo. No perdona perder sus conversaciones.
**Trampa:** el importador lee ficheros de otro programa, dañados a veces y escritos por contactos maliciosos. Es una entrada hostil más.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| Z-01 | El recuento importado coincide por chat, por autor y por tipo, no solo en total | Una base real del laboratorio con todos los tipos de `docs/audit/PRODUCCION/CUENTA_1.md`, matriz A | A |
| Z-02 | Cada mensaje conserva autor, hora, orden, respuesta, edición, reacción y adjunto que aún se abre | Comparar campo a campo 1.000 mensajes al azar | A |
| Z-03 | Lo borrado y lo desaparecido no vuelve | H-38 | A |
| Z-04 | Las dos conversaciones que XMTP guardaba debajo de un mismo chat se unen sin repetir ni perder | El caso C1-011, con una base que lo tenga | A |
| Z-05 | Lo guardado con la capa `pq-envelope` se sigue leyendo | Base con mensajes de esa capa, sus claves y una clave que falta | A |
| Z-06 | Los ficheros antiguos no cambian ni un byte | Huella antes y después, en cada corte posible | C |
| Z-07 | Importar se puede cortar, repetir y cancelar, y nunca duplica | Cortar en cada mil mensajes | A |
| Z-08 | Una base dañada o preparada para hacer daño no rompe la app | Fuzzing del lector, y texto hostil dentro de los mensajes | A |
| Z-09 | 10.000 mensajes, 100 MB y un móvil sin espacio | Tiempo, memoria y qué ve la persona. El chat se usa mientras tanto | A |
| Z-10 | Bloqueados, silenciados, archivados, contactos verificados y ajustes pasan | Uno por uno. Un bloqueado que vuelve a poder escribir es un fallo **alto** | A |
| Z-11 | Lo que estaba sin enviar se ofrece, una vez, y no se manda solo | C1-003 | M |
| Z-12 | Nada nuestro vuelve a hablar con XMTP | Capturar toda la red durante una hora de uso, con todas las pantallas. Cero peticiones a sus dominios | A |
| Z-13 | `check:no-xmtp` ve | Meter un import, una dependencia indirecta y una dirección, y ver los tres en rojo | A |
| Z-14 | Quien no ha actualizado la app se entera, y no escribe al vacío | Pestaña abierta desde antes del corte, app de Android vieja y agente viejo | A |
| Z-15 | Dos personas, una en cada red, no creen que se están leyendo | Qué dice cada pantalla | A |
| Z-16 | El corte se ensaya de principio a fin con el reloj en la mano | F9 del plan: tres personas con historial, un chat y una community | A |
| Z-17 | La vuelta atrás se ensaya de verdad, y se mide qué se pierde | Con mensajes escritos en la red nueva. El aviso ya redactado | A |
| Z-18 | Los umbrales de vuelta atrás se pueden **medir** ese día | 2 % de envíos y 5 % de entradas: de dónde sale cada número, quién lo mira y cada cuánto | A |
| Z-19 | Todo lo que cuelga del chat sigue funcionando | La lista de F6 del plan, cada fila con dos dispositivos: pagos, acuerdos, regalos, llamadas, adjuntos, voz, encuestas, avisos y agente | A |
| Z-20 | Una llamada suena y se sella con el motor propio | La oferta de `lib/calls/seal` viaja en un mensaje del chat y se apoya en su cifrado y en su firma | A |
| Z-21 | El plan B está listo de verdad, o se dice que no lo está | Qué fases le faltan y cuántos días. Sin esto, el operador decide a ciegas | A |

---

## 16. Bloque 10 · Suministro, privacidad y verdad

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| P-01 | Cada dependencia de Rust está fijada, con huella, y alguien la ha mirado | `cargo deny check`, `cargo vet` o una tabla propia: quién la mantiene, qué hace y si tiene `build.rs` | A |
| P-02 | Compilar dos veces, en dos máquinas, da el mismo WebAssembly | Comparar huellas. Seguir `docs/ops/reproducible-builds.md` | A |
| P-03 | Railway no necesita Rust, y lo que publica es lo que compiló la CI | Seguir la huella de punta a punta | A |
| P-04 | Las Actions nuevas van fijadas por SHA y con los permisos mínimos | Las reglas de `test/unit/security/supply-chain-pins.test.ts` | A |
| P-05 | No se ha copiado código de libxmtp sin citarlo | Buscar parecidos de más de diez líneas. `NOTICE` | M |
| P-06 | Lo que dice la app coincide con lo que hace el motor | Cada frase de `lib/privacy/server-sees.ts`, `docs/privacy/DATA_INVENTORY.md` y las páginas públicas, con su prueba | M |
| P-07 | Ya no queda la frase de que un mensaje puede ir por nuestro servidor sin cifrar | `lib/privacy/server-sees.ts` lo dice, y esa entrada se retiró el 29 de octubre (`app/api/chat/queue/route.ts`). Decidir con el operador cuál de los dos manda | M |
| P-08 | Los formularios de Google siguen siendo ciertos | `docs/play/SEGURIDAD_DE_LOS_DATOS.md`, fila por fila | M |
| P-09 | Borrar la cuenta borra lo del servidor nuevo | `lib/account/deletion.ts`: cada tabla nueva, con su fila | A |
| P-10 | Cada formato nuevo está apuntado | `lib/security/crypto-formats.ts` y su test | B |
| P-11 | Hay alertas para lo que puede ir mal el primer día | Envíos fallidos, sobres apartados, reparaciones, particiones y disco. Provocar cada una y verla llegar | A |
| P-12 | Alguien que no lo escribió sabe apagarlo, volver atrás y restaurar | Un runbook por cada cosa, seguido al pie de la letra por otro agente | M |

---

## 17. Bloque 11 · Ataques encadenados y segunda lectura

**Para qué:** un atacante de verdad no usa un fallo: une tres pequeños.

### 17.1 Las campañas

Por cada una: escribe el guion, ejecútalo eslabón a eslabón en el laboratorio y apunta **qué control la detuvo y qué habría pasado sin él**. Una campaña que se detiene en un solo control es frágil: apúntalo como hallazgo medio.

| ID | Campaña | Hasta dónde llega si nadie la para | G |
|---|---|---|---|
| X-01 | Engaño para firmar → alta de un dispositivo → entrada en todos los chats → el servidor calla el aviso | Leer todo desde ese momento, sin que nadie lo sepa | C |
| X-02 | Expulsado que guardó la ficha → servidor que esconde la baja → vuelta a entrar | Seguir leyendo la community | C |
| X-03 | Miembro y servidor juntos → repetir números de mensaje → callar a una persona en un grupo sin que se note | Censura invisible | C |
| X-04 | Servidor → dos historias del mismo grupo → cada mitad cree estar completa | Conversaciones distintas con el mismo nombre | C |
| X-05 | Copia del perfil → restaurar → escribir desde los dos | Reutilizar claves, o suplantar al dispositivo | C |
| X-06 | Enlace de community reenviado → mil cuentas entran → cambios sin parar | Tumbar el grupo y los móviles de sus miembros | A |
| X-07 | Fichero de historial preparado → importar → texto hostil en pantalla → acción en nombre de la víctima | Ejecutar algo en la app | C |
| X-08 | Dependencia de Rust cambiada → WebAssembly distinto → nadie compara la huella | Código ajeno en todos los móviles | C |
| X-09 | Caída a propósito el día del corte → todos vuelven a la vez → la app da por perdidos los mensajes → reenvío masivo | Duplicados y caída larga | A |
| X-10 | Cuenta nueva → community → miembro → admin por una carrera de permisos | Quedarse con la community | C |
| X-11 | Contacto que cambia de dispositivo a propósito, veinte veces → la víctima deja de leer los avisos → entra el falso | Suplantar a un contacto de confianza | A |
| X-12 | Pago dentro del chat: identificador nuevo → prueba G7 antigua → dirección del atacante | Desviar un pago | C |

### 17.2 La segunda lectura, a ciegas

1. Un agente que no ha visto nada recibe el código, este documento sin tus resultados y el encargo de encontrar fallos en los bloques 4, 5 y 6. Dos horas de trabajo como máximo, o su parte proporcional.
2. Compara su lista con la tuya. Sea *a* los fallos que encontraste tú, *b* los suyos y *c* los que están en las dos.
3. Estimación del total: `(a+1)·(b+1)/(c+1) − 1`. Resta los encontrados: eso es, más o menos, lo que queda. Con *c* igual a 0, el número no vale y se dice.
4. Es una estimación grosera: supone que todos los fallos son igual de fáciles de encontrar, y no lo son. Quedan **más** de los que dice, y serán los más difíciles.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| X-13 | La segunda lectura se hizo sin contaminar | El encargo tal como se le dio, y su informe entero | A |
| X-14 | La estimación está calculada, con sus tres números | En el informe, con la frase del punto 4 | M |

---

## 18. Cuando sobra tiempo: vueltas 2, 3 y 4

Si la tabla está completa y el tablero sigue diciendo «SEGUIR», no repases lo verde por encima. Haz esto, en orden:

**Vuelta 2 · Mutación.** `cargo-mutants` sobre `wire-policy`, después `wire-core` y después el adaptador de TypeScript. Cada mutante que sobrevive es una regla que nadie vigila: escribe la prueba. Empieza por lo que decide permisos y épocas.

**Vuelta 3 · Muestreo.** Elige al azar, con una semilla que escribas, 25 filas en verde. Que otro agente las repita desde cero, solo con la orden guardada. Si más de dos no se repiten, el bloque de donde salieron vuelve a `pendiente` entero.

**Vuelta 4 · Tiempo de máquina.** El simulador y el fuzzing, sin parar, con semillas nuevas, hasta el final. Mientras corren, lee en busca de lo que no está en ninguna tabla. Tres preguntas que suelen dar algo:

- ¿Qué supone este código que nadie ha escrito?
- ¿Qué pasa si esto ocurre dos veces? ¿Y si no ocurre nunca?
- Si yo quisiera hacer daño y supiera cómo se audita esto, ¿dónde me pondría?

Todo lo que encuentres fuera de las tablas entra como fila nueva: añádela a este documento con el identificador `Y-01`, `Y-02`… en una tabla con el mismo formato, y vuelve a ejecutar `iniciar`. No borra lo que ya hay.

---

## 19. Informe final

En `docs/audit/VERIFICATION_<fecha>_AUDITORIA_WIRE.md`. Cuatro páginas como mucho; el detalle está en el tablero. En este orden:

1. **Veredicto**, en una línea: *cortar*, *cortar si antes se cierra X*, *recortar a Y* o *plan B*. En modo A: *programar tal como está* o *programar con estas correcciones*.
2. **Lo que detiene el corte.** Los C y A abiertos: solo su número y su bloque. El detalle ya lo tiene el operador.
3. **Lo encontrado y arreglado**, con PR y prueba.
4. **La tabla del tablero**, tal cual.
5. **Los números**: semillas, mensajes, horas de fuzzing, estados del modelo y mutantes vivos. Cada cero, con su margen.
6. **Cuántos fallos quedan**, según 17.2, con su advertencia.
7. **Lo que no se ha comprobado**, y qué hace falta: un iPhone, un Android, un permiso, dinero o un criptógrafo.
8. **Las leyes L1 a L20**: demostrada en modelo, comprobada por simulación, comprobada por prueba o sin comprobar.
9. **Los ataques W1 a W22**, con el Anexo C relleno.
10. **Lo que harías tú** con los días que quedan hasta la puerta, por orden.

Después: una entrada en `EXECUTION_LEDGER.md`, los PR abiertos y sin fusionar, y su estado releído en GitHub.

---

## 20. Resumen para el operador

En el chat, en español llano y diez líneas como mucho:

```text
Veredicto:
Horas de trabajo y filas cerradas (de cuántas):
Lo más grave que he encontrado, y si está arreglado:
Lo que te conté en privado y sigue abierto (cuántos):
Lo que ya funciona, y con qué prueba:
Lo que NO está comprobado:
Cuántos fallos calculo que quedan, y por qué puede ser más:
PR abiertos, por orden de fusión:
Lo que necesito de ti:
Lo que haría mañana:
```

---

## 21. Lo que no se hace

- Fusionar, desplegar, cambiar secretos, contratar servicios o mover dominios.
- Lanzar carga, fuerza bruta o pruebas de ataque contra `ledgerchat.org`, Fly, Railway, la red de XMTP o cualquier sistema que no sea el laboratorio.
- Usar datos, cuentas o mensajes de personas reales.
- Hacer transacciones. En Aztec Alpha hay valor real.
- Tocar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes ni los textos legales (OD-8).
- Cambiar una línea de `vendor/openmls`, o inventar criptografía.
- Apagar la autenticación, ni en pruebas.
- Saltar, borrar o debilitar una prueba. Una prueba que falla a veces es un fallo.
- Subir el tablero a verde sin haber ejecutado la orden. Si una fila no se ha hecho, `pendiente` es la respuesta correcta y no pasa nada.

---

## Anexo A · El tablero

Guárdalo en `scripts/audit/tablero.mjs` con la orden de 2.1. Probado con Node 22.

```js tablero
#!/usr/bin/env node
// Audit scoreboard. No dependencies. It decides whether a session may close; the agent does not.
//   node scripts/audit/tablero.mjs iniciar <prog> <prompt.md>   seeds one row per table line that starts with an ID
//   node scripts/audit/tablero.mjs latido  <prog> [note]        at least every 20 minutes while working
//   node scripts/audit/tablero.mjs marca   <prog> <ID> <estado> [--prueba c] [--salida f] [--control t] [--segunda t] [--pr n] [--motivo t] [--privado t]
//   node scripts/audit/tablero.mjs ver     <prog> [bloque]
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const [cmd, prog, ...rest] = process.argv.slice(2);
const HOURS = Number(process.env.TABLERO_HORAS || 10);
const GAP_MIN = 45; // a longer silence is a pause (usage limit, closed laptop) and does not count
const STATES = ['pendiente', 'en-curso', 'probado', 'fallo', 'arreglado', 'bloqueado', 'no-aplica'];
const die = (m) => { console.error('ERROR: ' + m); process.exit(2); };
if (!/^[a-z][a-z0-9-]{1,20}$/.test(prog || '')) die('usage: tablero.mjs iniciar|latido|marca|ver <prog> ...');

const dir = `docs/audit/TABLERO_${prog.toUpperCase()}`;
const file = `${dir}/MATRIZ.jsonl`;
const clock = `${dir}/RELOJ.txt`;
const secretDir = '.auditoria-privada'; // git does not see it
const secrets = `${secretDir}/${prog}.jsonl`;
const load = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : die(`no matrix: run "iniciar ${prog} <prompt.md>" first`));
const save = (rows) => writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const beat = (note = '') => appendFileSync(clock, `${new Date().toISOString()} ${note.replace(/\s+/g, ' ').trim()}\n`);

function seed(prompt) {
  const out = [];
  let block = '';
  for (const line of readFileSync(prompt, 'utf8').split('\n')) {
    const h = /^##+ (?:[\d.]+ )?(Bloque .+)$/.exec(line);
    if (h) block = h[1].trim();
    const cells = line.startsWith('|') ? line.split('|').slice(1, -1).map((c) => c.trim()) : [];
    const id = /^\**([A-Z]{1,3}\d{0,2}-\d{2,3})\**$/.exec(cells[0] || '')?.[1];
    if (id && cells.length >= 4 && /^[CAMB]$/.test(cells.at(-1))) out.push({ id, bloque: block, que: cells[1].slice(0, 200), g: cells.at(-1), estado: 'pendiente' });
  }
  return out;
}

/** Why a row does not count, or null. */
function problem(r) {
  if (!STATES.includes(r.estado)) return 'unknown state';
  if (r.estado === 'probado' || r.estado === 'arreglado') {
    if (!r.prueba) return 'no command';
    if (!r.salida || !existsSync(r.salida) || statSync(r.salida).size === 0) return 'the output file is missing or empty';
    if (!r.control) return 'no negative control';
    if (r.g === 'C' && !r.segunda) return 'critical row without a second reader';
    if (r.estado === 'arreglado' && !r.pr) return 'fixed without a PR';
  }
  if ((r.estado === 'bloqueado' || r.estado === 'no-aplica') && (r.motivo || '').length < 15) return 'no reason';
  return null;
}

function activeMinutes() {
  const t = existsSync(clock) ? readFileSync(clock, 'utf8').split('\n').filter(Boolean).map((l) => Date.parse(l.split(' ')[0])).filter(Number.isFinite) : [];
  let ms = 0;
  for (let i = 1; i < t.length; i++) { const d = t[i] - t[i - 1]; if (d > 0 && d <= GAP_MIN * 60_000) ms += d; }
  return ms / 60_000;
}

if (cmd === 'iniciar') {
  if (!rest[0] || !existsSync(rest[0])) die('the prompt file does not exist');
  const seeded = seed(rest[0]);
  const dup = seeded.map((r) => r.id).filter((x, i, a) => a.indexOf(x) !== i);
  if (dup.length) die('repeated IDs in the prompt: ' + dup.join(', '));
  if (!seeded.length) die('no rows found in the prompt');
  mkdirSync(`${dir}/salidas`, { recursive: true });
  const old = existsSync(file) ? load() : [];
  const have = new Set(old.map((r) => r.id));
  const fresh = seeded.filter((r) => !have.has(r.id));
  save([...old, ...fresh]);
  mkdirSync(secretDir, { recursive: true });
  const ex = '.git/info/exclude';
  if (existsSync('.git/info') && !(existsSync(ex) && readFileSync(ex, 'utf8').includes(secretDir))) appendFileSync(ex, `\n${secretDir}/\n`);
  beat('iniciar');
  console.log(`${seeded.length} rows in the prompt, ${fresh.length} new, ${old.length} kept.`);
} else if (cmd === 'latido') {
  load(); beat(rest.join(' '));
  console.log(`beat · ${(activeMinutes() / 60).toFixed(2)} h of work`);
} else if (cmd === 'marca') {
  const [id, estado, ...flags] = rest;
  const rows = load();
  const r = rows.find((x) => x.id === id) || die(`unknown ID ${id}`);
  if (!STATES.includes(estado)) die('state must be one of ' + STATES.join(', '));
  const f = {};
  for (let i = 0; i < flags.length; i += 2) {
    if (!/^--(prueba|salida|control|segunda|pr|motivo|privado)$/.test(flags[i]) || !flags[i + 1]) die('bad flag ' + flags[i]);
    f[flags[i].slice(2)] = flags[i + 1];
  }
  if (estado === 'fallo' && /[CA]/.test(r.g)) die('a critical or high failure is not published before its fix: use "en-curso --privado <detail>" and tell the operator in the chat');
  if (f.privado) { mkdirSync(secretDir, { recursive: true }); appendFileSync(secrets, JSON.stringify({ id, at: new Date().toISOString(), detalle: f.privado }) + '\n'); delete f.privado; } // never in the public matrix
  const next = { ...r, ...f, estado, at: new Date().toISOString() };
  const why = problem(next);
  if (why) die(`${id}: ${why}`);
  Object.assign(r, next); save(rows); beat(`${id} ${estado}`);
  console.log(`${id} → ${estado}`);
} else if (cmd === 'ver') {
  const rows = load();
  const list = [...new Set(rows.map((r) => r.bloque))];
  const count = (rs, s) => rs.filter((r) => r.estado === s).length;
  const bad = rows.map((r) => [r.id, problem(r)]).filter(([, p]) => p);
  console.log(['Bloque'.padEnd(46), 'filas', 'pend', 'curso', 'prob', 'fallo', 'arreg', 'bloq', 'n/a'].join('  '));
  for (const b of list) {
    const rs = rows.filter((r) => r.bloque === b);
    console.log([b.slice(0, 46).padEnd(46), String(rs.length).padStart(5), ...STATES.map((s) => String(count(rs, s)).padStart(4))].join('  '));
  }
  const open = rows.filter((r) => r.estado === 'pendiente');
  const told = new Set(existsSync(secrets) ? readFileSync(secrets, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
  const reserved = rows.filter((r) => told.has(r.id) && r.estado === 'en-curso');
  const running = rows.filter((r) => r.estado === 'en-curso' && !told.has(r.id));
  const useOf = {};
  for (const r of rows) if (r.salida) useOf[r.salida] = (useOf[r.salida] || 0) + 1;
  const reused = Object.entries(useOf).filter(([, n]) => n > 12);
  const h = activeMinutes() / 60;
  if (rest[0]) for (const r of rows.filter((x) => x.bloque.includes(rest[0]))) console.log(`${r.id.padEnd(7)} ${r.g} ${r.estado.padEnd(10)} ${r.que.slice(0, 110)}`);
  console.log(`\nHoras de trabajo: ${h.toFixed(2)} de ${HOURS} · Filas: ${rows.length} · Pendientes: ${open.length} · En curso: ${running.length} · Reservadas para el operador: ${reserved.length}`);
  if (bad.length) console.log('Filas que no valen: ' + bad.map(([i, p]) => `${i} (${p})`).join('; '));
  if (reused.length) console.log('Una misma salida sirve a demasiadas filas: ' + reused.map(([s, n]) => `${s} ×${n}`).join('; '));
  if (open.length) console.log('Siguientes: ' + [...open].sort((a, b) => 'CAMB'.indexOf(a.g) - 'CAMB'.indexOf(b.g)).slice(0, 12).map((r) => `${r.id}(${r.g})`).join(' '));
  const clean = !open.length && !running.length && !bad.length && !reused.length;
  if (h < HOURS) console.log(clean ? 'VEREDICTO: SEGUIR (tabla completa: pasa a la vuelta siguiente)' : 'VEREDICTO: SEGUIR');
  else console.log(clean && !reserved.length ? 'VEREDICTO: CERRAR' : 'VEREDICTO: CERRAR CON PENDIENTES');
} else die('unknown command');
```

---

## Anexo B · El experimento con OpenMLS

Demuestra las correcciones 1 y 2 de la Parte 4. Dos minutos en una máquina con Rust. Dependencias exactas: `openmls` 0.10.0, `openmls_traits` 0.7.0, `openmls_rust_crypto` 0.7.0 y `openmls_basic_credential` 0.7, las cuatro con la opción `draft-ietf-mls-pq-ciphersuites`.

```rust
use openmls::prelude::*;
use openmls_basic_credential::SignatureKeyPair;
use openmls_rust_crypto::OpenMlsRustCrypto as P;
use openmls_traits::{types::Ciphersuite, OpenMlsProvider};
use openmls::prelude::tls_codec::Serialize as _;
const S: Ciphersuite = Ciphersuite::MLS_128_MLKEM768X25519_AES256GCM_SHA384_Ed25519;
const X: u16 = 0xff00;
fn caps() -> Capabilities { Capabilities::new(None, Some(&[S]), Some(&[ExtensionType::Unknown(X)]), None, Some(&[CredentialType::Basic])) }
fn who(name: &str, p: &P) -> (CredentialWithKey, SignatureKeyPair) {
    let k = SignatureKeyPair::new(S.signature_algorithm()).unwrap(); k.store(p.storage()).unwrap();
    (CredentialWithKey { credential: BasicCredential::new(name.as_bytes().to_vec()).into(), signature_key: k.to_public_vec().into() }, k)
}
struct G { pa: P, pb: P, ka: SignatureKeyPair, a: MlsGroup, b: MlsGroup }
fn pair(ratchet: Option<SenderRatchetConfiguration>) -> G {
    let (pa, pb) = (P::default(), P::default());
    let (ca, ka) = who("cuenta-de-ana", &pa); let (cb, kb) = who("cuenta-de-bruno", &pb);
    let kpb = KeyPackage::builder().leaf_node_capabilities(caps()).build(S, &pb, &kb, cb).unwrap();
    let mut cfg = MlsGroupCreateConfig::builder().ciphersuite(S).capabilities(caps()).padding_size(256).use_ratchet_tree_extension(true)
        .with_group_context_extensions(Extensions::try_from(vec![Extension::Unknown(X, UnknownExtension(b"nombre=Abogados del divorcio;duena=ana".to_vec()))]).unwrap());
    if let Some(r) = ratchet { cfg = cfg.sender_ratchet_configuration(r); }
    let cfg = cfg.build();
    let mut a = MlsGroup::new(&pa, &ka, &cfg, ca).unwrap();
    let (_c, w, _i) = a.add_members(&pa, &ka, &[kpb.key_package().clone()]).unwrap();
    a.merge_pending_commit(&pa).unwrap();
    let w = match MlsMessageIn::from(w).extract() { MlsMessageBodyIn::Welcome(w) => w, _ => panic!() };
    let b = StagedWelcome::new_from_welcome(&pb, a.configuration(), w, None).unwrap().into_group(&pb).unwrap();
    G { pa, pb, ka, a, b }
}
fn say(g: &mut G, t: &str) -> MlsMessageOut { g.a.create_message(&g.pa, &g.ka, t.as_bytes()).unwrap() }
fn read(g: &mut G, m: MlsMessageOut) -> String {
    match g.b.process_message(&g.pb, MlsMessageIn::from(m).try_into_protocol_message().unwrap()) {
        Ok(p) => match p.into_content() { ProcessedMessageContent::ApplicationMessage(m) => format!("abre: {}", String::from_utf8(m.into_bytes()).unwrap()), _ => "otro".into() },
        Err(e) => format!("NO ABRE: {e:?}"),
    }
}
fn main() {
    println!("suite {:#06x}", u16::from(S));
    for lost in [0usize, 5, 999, 1000, 1001, 1200, 3000] {
        let mut g = pair(None);
        for _ in 0..lost { let _ = say(&mut g, "escribiendo"); }
        let m = say(&mut g, "hola"); let r = read(&mut g, m);
        let m2 = say(&mut g, "hola otra vez"); let r2 = read(&mut g, m2);
        println!("perdidos {lost:>5} -> {r} | siguiente -> {r2}");
    }
    let mut g = pair(None);
    let olds: Vec<_> = (0..8).map(|i| say(&mut g, &format!("m{i}"))).collect();
    let last = olds.len() - 1;
    print!("desorden (llega primero el ultimo): ");
    let r = read(&mut g, olds[last].clone()); print!("m{last} {} ", &r[..4.min(r.len())]);
    for i in 0..last { let r = read(&mut g, olds[i].clone()); print!("| m{i} {} ", if r.starts_with("abre") { "abre" } else { "NO" }); }
    println!();
    let r = read(&mut g, olds[last].clone()); println!("repetido -> {r}");
    let info = g.a.export_group_info(g.pa.crypto(), &g.ka, true).unwrap().tls_serialize_detached().unwrap();
    let has = |s: &[u8]| info.windows(s.len()).any(|w| w == s);
    println!("GroupInfo {} B · nombre del grupo en claro: {} · cuenta de bruno en claro: {}", info.len(), has(b"Abogados del divorcio"), has(b"cuenta-de-bruno"));
    let tarde = say(&mut g, "enviado antes del cambio");
    let c = g.a.self_update(&g.pa, &g.ka, LeafNodeParameters::default()).unwrap().into_commit(); g.a.merge_pending_commit(&g.pa).unwrap();
    if let ProcessedMessageContent::StagedCommitMessage(s) = g.b.process_message(&g.pb, MlsMessageIn::from(c).try_into_protocol_message().unwrap()).unwrap().into_content() { g.b.merge_staged_commit(&g.pb, *s).unwrap(); }
    println!("mensaje de la epoca anterior, tras el cambio -> {}", read(&mut g, tarde));
    println!("mismo testigo de epoca en los dos: {}", g.a.epoch_authenticator().as_slice() == g.b.epoch_authenticator().as_slice());
}
```

Salida del 27 de diciembre de 2026:

```text
suite 0x0011
perdidos     0 -> abre: hola | siguiente -> abre: hola otra vez
perdidos     5 -> abre: hola | siguiente -> abre: hola otra vez
perdidos   999 -> abre: hola | siguiente -> abre: hola otra vez
perdidos  1000 -> abre: hola | siguiente -> abre: hola otra vez
perdidos  1001 -> NO ABRE: ValidationError(UnableToDecrypt(SecretTreeError(TooDistantInTheFuture))) | siguiente -> NO ABRE: (lo mismo)
perdidos  1200 -> NO ABRE: (lo mismo) | siguiente -> NO ABRE: (lo mismo)
perdidos  3000 -> NO ABRE: (lo mismo) | siguiente -> NO ABRE: (lo mismo)
desorden (llega primero el ultimo): m7 abre | m0 NO | m1 NO | m2 NO | m3 abre | m4 abre | m5 abre | m6 abre
repetido -> NO ABRE: ValidationError(UnableToDecrypt(SecretTreeError(SecretReuseError)))
GroupInfo 5511 B · nombre del grupo en claro: true · cuenta de bruno en claro: true
mensaje de la epoca anterior, tras el cambio -> NO ABRE: ValidationError(UnableToDecrypt(SecretTreeError(TooDistantInThePast)))
mismo testigo de epoca en los dos: true
```

---

## Anexo C · De los ataques W1 a W22 y las leyes L1 a L12 a las filas

Rellena la última columna en el informe: *no funciona*, *funciona* o *sin comprobar*.

| Ataque del plan | Filas | Resultado |
|---|---|---|
| W1 · dispositivo del servidor en un chat | V-26, K-08, G-08 | |
| W2 · clave falsa de un contacto | V-27, I-01, FM-06 | |
| W3 · listas distintas a cada uno | V-28, I-11, H-12 | |
| W4 · dos cambios en la misma época | G-04, FM-01 | |
| W5 · cambio mal hecho | G-19, G-03, V-25 | |
| W6 · miembro sin permiso | G-01, G-02 | |
| W7 · callar, repetir y reordenar | V-29, H-06, S-17, S-18 | |
| W8 · el expulsado vuelve | I-05, G-06, G-08, X-02 | |
| W9 · invitación fuera de sitio | G-08, G-09, G-10, FM-08 | |
| W10 · tokens malos | V-01, V-02, V-03 | |
| W11 · agotar claves o dispositivos | V-19, I-04 | |
| W12 · sobres imposibles | V-16, V-17, K-25 | |
| W13 · copiar los ficheros | N-01, N-02, H-30 | |
| W14 · restaurar una copia | N-04, K-10, X-05 | |
| W15 · dos pestañas, cuentas o versiones | N-09, N-10, N-11, I-14 | |
| W16 · control inventado | S-27, S-24 | |
| W17 · prueba G7 de otra persona | H-42, X-12, Z-19 | |
| W18 · registros y métricas | V-32, N-17 | |
| W19 · tiempos y tamaños | H-10, H-17, V-33 | |
| W20 · paquete cambiado | P-01, P-02, K-22, X-08 | |
| W21 · reloj a un año | S-29, H-09, K-14 | |
| W22 · tirar la web | V-23, V-24 y una prueba propia: con la web caída, las sesiones abiertas siguen hasta que caduque el token | |

| Ley | Dónde se demuestra |
|---|---|
| L1, L2, L3, L8, L9 | FM-01, S-06, S-07, S-08, S-15, S-17 |
| L4, L5 | FM-01, V-28, H-07 |
| L6 | G-06, G-07, FM-06 |
| L7 | K-10, N-04 |
| L10 | FM-04, Z-04 |
| L11 | FM-06, G-08, V-26 |
| L12 | S-04, S-08, N-05, N-10 |

---

## Anexo D · Plantillas y fuentes

**Hallazgo** (en el PR si está arreglado; en el chat del operador si es C o A y sigue abierto)

```text
ID de la fila · gravedad · fecha · commit
Qué puede pasar, en una frase que entienda cualquiera:
Quién puede hacerlo (Q1 a Q11) y qué necesita antes:
Cómo se repite (semilla u orden):
Causa (fichero:línea):
Hermanos buscados, y dónde:
Arreglo, prueba en rojo y prueba en verde:
Quién lo releyó y qué intentó:
Qué queda sin cubrir:
```

**Correo a los autores de una biblioteca**, solo como borrador para el operador: versión, caso mínimo, efecto y plazo propuesto de 90 días. Por su canal de seguridad, nunca en una incidencia pública.

**Fuentes**, consultadas el 27 de diciembre de 2026. Vuelve a mirarlas antes de decidir.

- [RFC 9420](https://www.rfc-editor.org/rfc/rfc9420.html), el protocolo MLS, y [RFC 9750](https://www.rfc-editor.org/rfc/rfc9750.html), su arquitectura: qué se le pide al servidor y qué no se le puede confiar.
- [Suites poscuánticas para MLS, borrador 09](https://datatracker.ietf.org/doc/draft-ietf-mls-pq-ciphersuites/)
- [OpenMLS, avisos de seguridad](https://github.com/openmls/openmls/security/advisories) · [resumen de su auditoría](https://blog.phoenixrd.com/openmls-independent-security-audit/)
- [Cierre de la red alojada de XMTP](https://blog.xmtp.org/self-hosted-xmtp/)
- [SQLite3 Multiple Ciphers](https://utelle.github.io/SQLite3MultipleCiphers) · [sqlite-wasm-rs](https://github.com/Spxg/sqlite-wasm-rs)
- [`/goal` en Claude Code](https://code.claude.com/docs/en/goal) · [límites de la nube](https://code.claude.com/docs/en/cloud-environments)
- En el repositorio: el plan, `docs/audit/PRODUCCION/CUENTA_1.md`, `docs/audit/XMTP_HISTORY_2026-12-25.md`, `docs/security/THREAT_MODEL.md`, `docs/security/DOMAINS.md`, `docs/sync/HOW_SYNC_WORKS.md` y `lib/crypto/pq-envelope/FORMAL.md`.
