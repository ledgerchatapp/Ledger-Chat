# PROMPT · Encontrar lo que de verdad frena a Ledger Chat, y quitarlo

> Versión 1 · 28-dic-2026 · escrito sobre `main` en `bda16a4`.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> No es otra auditoría. Para buscar fallos de seguridad ya está `PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md`. Este decide **qué merece hacerse**, lo mide y termina lo primero de la lista.

**Para arrancar.** Guarda este archivo en `docs/plan/`, abre Claude Code en la raíz del repositorio, en modo automático y con el modelo más capaz que tengas, y pega esto:

```text
/goal Eres quien decide en qué se gasta el esfuerzo de Ledger Chat. Lee entero docs/plan/PROMPT_NUMERO_UNO.md y síguelo en orden, del Bloque 0 al 6.
Permisos: crear ramas claude/n1-*, subirlas y abrir PR. No fusiones, no despliegues, no toques secretos ni variables de producción, no hagas transacciones con valor y no lances carga contra producción.
Reglas que no se negocian: nada cuenta sin una orden ejecutada y su salida guardada; escribes tu predicción antes de medir; lo que no se ha medido en un móvil real se dice; un fallo crítico o alto sin arreglar no se escribe en el repositorio, que es público: me lo cuentas a mí en este chat.
Límites: diez hallazgos como mucho, tres arreglos como mucho y un solo documento nuevo de dos páginas.
Al final de cada turno ejecuta `TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver n1` y deja su salida a la vista.
El objetivo se cumple cuando el tablero no deja filas C ni A pendientes, un agente que no conoce tu razonamiento ha intentado tumbar tus tres primeras prioridades, los PR de los arreglos están abiertos con su número antes y después, y me has dado la entrega de la Parte 11. Que el tablero diga «CERRAR CON PENDIENTES» no basta.
```

---

## 1. Por qué este encargo es distinto

A este proyecto no le faltan ideas ni auditorías. Solo los prompts de `docs/plan/` suman unas 200.000 palabras; toda la documentación, 763.000. El 28-dic, `main` no tiene ningún tablero de la auditoría del 27. Se escriben encargos más deprisa de lo que se cierran.

Faltan tres cosas, y son tu trabajo:

1. **Elegir.** Decir qué es lo primero y qué se deja de hacer.
2. **Medir con personas y móviles.** Casi todos los números de hoy salen de un ordenador.
3. **Terminar.** Un arreglo fusionable vale más que veinte hallazgos.

Tu trabajo reduce. Si al acabar hay más frentes abiertos que al empezar, ha salido mal.

## 2. La pregunta

> **¿Qué es lo único que, si no cambia, hace que todo lo demás dé igual?**

Una app de mensajes es una cadena, y vale lo que su eslabón más débil:

`recibe un enlace → entra → escribe el primer mensaje → le contestan → vuelve mañana → sus mensajes siguen ahí un mes después → trae a otra persona`

Pon en cada eslabón tres datos: el número, dónde se midió y con cuántos casos. **Un eslabón sin número cuenta como el peor**, porque nadie sabe si está roto. Se trabaja en el eslabón más débil. Mejorar otro no se nota.

Dos cosas saltan esa regla y van siempre delante:

- lo que puede dejar a alguien sin su dinero, sin sus mensajes o a la vista de quien no debe;
- lo que tiene fecha y no se puede mover.

## 3. Cómo se piensa aquí

1. **Predice antes de mirar.** En cada fila escribe qué esperas y con qué seguridad (50, 70 o 90 %). Al final cuenta cuántas acertaste en cada grupo. Si aciertas la mitad de las que dabas al 90 %, tus otras conclusiones también valen menos: dilo.
2. **Tres explicaciones, no una.** Ante un resultado raro, escribe tres causas posibles y busca la prueba barata que las separa. No arregles la primera que encaje.
3. **Di qué te haría cambiar de opinión.** Si nada podría, no es un hallazgo: es una preferencia.
4. **Haz fallar la prueba.** Estropea a propósito lo que vigila y mira cómo se pone en rojo. Para una mejora, quita el cambio y comprueba que el número vuelve a donde estaba.
5. **Los ceros llevan margen.** Cero fallos en N intentos significa, al 95 %, menos de 3/N. Mil mensajes sin pérdidas no dicen nada por debajo del 0,3 %.
6. **El laboratorio no es la calle.** Toda cifra dice dónde se midió: simulador, ordenador, móvil simulado o móvil real. No se comparan entre sí.
7. **Busca a los hermanos.** La misma causa suele estar en más sitios. En C3-027, tres sitios acabaron siendo quince.
8. **Comprueba este documento.** `main` recibe decenas de fusiones al día. Si un dato de aquí ya no es verdad, corrígelo y sigue.

Marca cada afirmación: **[medido]** · **[código]** · **[fuente]**, con enlace o ruta · **[deducido]** · **[sin verificar]**.

---

## 4. Bloque 0 · Arranque

```bash
P=docs/plan/PROMPT_NUMERO_UNO.md
git fetch origin main && git switch -c claude/n1-registro origin/main
TABLERO_HORAS=1 node scripts/audit/tablero.mjs iniciar n1 $P
```

`tablero.mjs` lee las tablas de este archivo y crea una fila por cada una. Manda un `latido` cada 20 minutos y una `marca` al cerrar cada fila. La última columna es la gravedad si la fila sale mal: **C** crítica, **A** alta, **M** media, **B** baja.

- Una fila C o A que sale mal y no está arreglada se marca `en-curso --privado "<detalle>"` y se cuenta en el chat.
- Lo que solo puede hacer una persona con un móvil se marca `bloqueado`, con su motivo, y pasa a la hoja de E-04.
- El tablero pide siempre un `--control`. En las filas que no son una prueba, escribe ahí qué dato te habría hecho contestar otra cosa.

| # | Qué hay que saber antes de empezar | Orden o lugar | |
|---|---|---|---|
| N-01 | Qué ha cambiado desde `bda16a4` y qué datos de este documento ya no valen | `git log --oneline bda16a4..origin/main` | A |
| N-02 | Qué PR hay abiertos y qué ficheros tocan. No edites nada que otro tenga entre manos | `gh api "repos/ledgerchatapp/Ledger-Chat/pulls?state=open&per_page=100"` | A |
| N-03 | Qué puertas siguen en rojo o sin verificar | `docs/audit/PRODUCCION/PUERTAS.md` y las 24 de `PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md`, C.6 | A |
| N-04 | La batería de pruebas, antes de tocar nada. El 28-dic, en Linux y sin el cliente de Prisma: 8.683 pasan, 97 se saltan y 15 ficheros fallan, los 15 porque falta ese cliente. En nueve minutos | `npx vitest run --reporter=dot` | M |

---

## 5. Bloque 1 · El marcador

Es la única tabla de números del proyecto. Vive en `docs/audit/MARCADOR.md`, se actualiza en el sitio y no se copia en otros documentos. Cada celda de «hoy» lleva fecha, lugar de la medida y número de casos.

Las metas sin fuente son propuestas de este documento. El operador las confirma.

| # | Qué se mide | Hoy, 28-dic | Meta | |
|---|---|---|---|---|
| M-01 | El chat funciona sin la red de XMTP Labs, que cierra el 1-feb-2027 | Rojo. La app sigue en XMTP; el motor propio está desplegado y apagado | Puerta P1 en verde, o decisión escrita, antes del 15-ene | C |
| M-02 | Mensajes perdidos o repetidos entre dos móviles reales | En móviles, nunca. En navegador y con la red de hoy, 0 de 1.000. En el simulador del motor nuevo, 0 de 321.003 | 0 de 1.000, con cortes de red | C |
| M-03 | Qué queda tras una semana sin abrir la app, en un iPhone sin instalarla | Nunca medido | Vuelve todo, o la persona lo sabe antes de perderlo | C |
| M-04 | Una copia real de producción, restaurada y comparada | Cero veces. En local, tres | Una, con su fila en `docs/ops/restore-log.md` | C |
| M-05 | Minutos hasta que el operador se entera de una caída | El 25-dic, 233 intentos de aviso y ninguno llegó a un aparato | Menos de 10, visto en su teléfono | C |
| M-06 | Del enlace al primer mensaje enviado, con una persona nueva | Entero, nunca. Solo un tramo: 48 s del toque al chat dibujado, con 300 kbps simulados | Mediana de 60 s en 4G | A |
| M-07 | De la tecla a la pantalla de la otra persona: mediana y peor 5 % | En móviles, nunca. En un ordenador de GitHub, menos de 0,9 s | Peor 5 % por debajo de 1,5 s en 4G | A |
| M-08 | Personas nuevas que reciben una respuesta en 24 horas | No se mide | Primero, tener el número | A |
| M-09 | Personas que vuelven al día 1, 7 y 30 | No se mide. Referencia del sector: 32, 12 y 6 % (en el plan de Google Play) | Primero, tener el número | A |
| M-10 | Llamadas que conectan entre dos móviles en redes distintas | En móviles, nunca | 60 de 60, que significa menos del 5 % de fallos | A |
| M-11 | Cambios que llegan a `main` sin toda la CI en verde | 22 de 23 PR el 23-dic. El 28, #955 entró como borrador y en rojo | 0 | A |
| M-12 | Minutos hasta tener en verde las comprobaciones obligatorias | Mediana de 142 el 23-dic. Tras #687 no se ha vuelto a medir | 30 | M |
| M-13 | Redibujados de la pantalla del chat al escribir 20 letras | Nunca. No existe `perf/baseline.json` y `perf/experiments/` solo tiene la plantilla | 70 % menos que la línea base | M |
| M-14 | Sabotajes que nota la batería de pruebas: 30 controles de `app/api` y `lib/security` quitados de uno en uno | Hecho por piezas: contratos, regalos, atestaciones y motor. En las rutas de la app, sin dato | 30 de 30. Cada uno que se escape es una prueba que falta | A |

**M-08 y M-09, sin espiar a nadie.** El móvil de cada persona ya sabe qué día empezó. Diseña un aviso que mande una sola vez «he llegado al día 7» o «me han contestado», sin cuenta, sin identificador y sin hora exacta, sumado en un contador por semana. No se enseña ninguna cifra con menos de 20 personas. Eso cambia lo que dice la Política: deja la propuesta en `docs/legal/` (OD-8) y no lo enciendas.

---

## 6. Bloque 2 · La caza

Tres agentes a la vez, cada uno en su copia de trabajo y sin leer lo que escriben los otros:

- **La persona.** Recorre la cadena de la Parte 2 como alguien que no sabe qué es una clave. Cuenta toques, segundos y palabras que no entendería.
- **Quien rompe.** Tiempo, almacén, red y dos dispositivos: qué pasa si tardas una semana, si se borra algo, si vuelve la red a medias.
- **Quien cuenta.** Mira las medidas y el proceso: qué se afirma sin dato y qué dato se tira.

### 6.1 Pistas comprobadas el 28 de diciembre

No son conclusiones. Son sitios donde el código o los documentos dicen algo que merece una prueba.

| # | La pista y de dónde sale | La prueba barata que la confirma o la tumba | |
|---|---|---|---|
| P-01 | **El chat nunca pide al navegador que conserve sus datos.** `git grep -nE "storage\??\.persist" -- app lib components hooks` da un solo sitio: la pantalla del asistente de IA. Safari borra el almacén de una web tras siete días de uso sin tocarla, salvo si está instalada ([web.dev](https://web.dev/articles/storage-for-the-web)). Dos comentarios del código ya lo saben: `lib/communities/mls.ts:595` y `lib/xmtp/groups.ts:345`. Además, instalarla en el iPhone crea un almacén aparte | En WebKit y en un iPhone: `navigator.storage.persisted()` dentro del chat. Después borra OPFS e IndexedDB, vuelve a entrar y apunta qué falta, qué se dice y si se gasta uno de los diez dispositivos. Repítelo con `NEXT_PUBLIC_WIRE` encendido | C |
| P-02 | **El plan B llega tarde.** `docs/wire/DIA_DEL_PASO.md`: con un «no» el 15-ene, «se prepara» el servidor de XMTP. Su propio plan pide F3 y F4 en verde el 8-ene, y el del motor dice que no está listo | Lista lo que falta de F3 a F7 en el plan B y estima si cabe en 17 días. Si no cabe, no hay plan B: el operador tiene que saberlo esta semana | C |
| P-03 | **La puerta del 15-ene pide una semana de pruebas sin perder un mensaje.** La copia de prueba no está creada, así que tiene que funcionar el 8-ene como tarde, con una pausa de fusiones el 31-dic desde las 18:00 UTC | Escribe el calendario hacia atrás, día a día, con quién hace cada cosa. Marca el primer día en que ya no da tiempo | C |
| P-04 | **Los avisos de caída no llegan.** `docs/ops/alerts.md:24`. Puede ser que falte encender las notificaciones, o que los avisos fallen también para el resto de la gente | Separa las dos causas: manda un aviso normal del chat a ese mismo aparato. Si tampoco llega, el problema es de todos | C |
| P-05 | **El servidor desplegado es más viejo que el código**, y desde entonces cambió el protocolo (`Hello.now`) | Compara la versión que contesta con la de `main`. Comprueba qué ve una app nueva contra un servidor viejo | A |
| P-06 | **Quien no abra la app antes del 1-feb** se queda en la red antigua. Lo que le hayan escrito y no haya descargado puede perderse **[deducido]** | En el laboratorio: tres mensajes a una persona apagada, cambio de red, y que vuelva después | A |
| P-07 | **Las carteras que son un contrato (ERC-1271) no pueden entrar** en el motor nuevo, y nadie las ha contado | Prepara la consulta de solo lectura que las cuenta, para que la lance el operador | A |
| P-08 | **Las estadísticas se borran a las 48 horas** (`lib/ops/counters.ts`, `TTL_S`). No puede haber una mejor marca sin historia. `docs/GO_TO_MARKET.md` §8 da las cifras semanales por pendientes | Un resumen diario, solo con sumas, que se guarde. Es un cambio pequeño y hay que hacerlo antes que cualquier récord | A |
| P-09 | **Se puede publicar código que no compila bien.** `next.config.js` ignora los errores de tipos y de estilo; la CI sí los mira, pero se fusiona sin esperarla | ¿Railway espera a la CI para publicar? Mete un error de tipos en una rama y sigue el camino hasta donde llegue, sin tocar producción | A |
| P-10 | **Dos pruebas de permisos no prueban la app.** `test/api/auth-matrix.test.ts` recorre ocho rutas y no llama a ninguna: repite ocho veces la misma función. `test/api/idor.test.ts` compara dos constantes entre sí. Las buenas son `route-perimeter.test.ts`, que sí llama a cada ruta sin sesión, y `scripts/audit/matriz-autorizacion.mjs`, que ningún flujo de GitHub ejecuta | Quita el control de sesión de una de esas ocho rutas y mira quién se queja. Después borra o reescribe las dos huecas, mete la matriz en la CI y busca más pruebas que no puedan fallar | A |
| P-11 | **Todo cuelga de un dominio y de un nombre.** Las llaves de acceso solo abren en `ledgerchat.org`, y LEDGER es marca de otra empresa. El segundo dominio está construido y apagado desde el 13-dic, por decisión del operador (`docs/design/BACKUP_DOMAIN.md`) | No cambies nada. Escribe en cinco líneas qué pasa con 100, 10.000 y un millón de cuentas si se pierde el dominio, y vuelve a preguntárselo | C |
| P-12 | **La pantalla del chat crece.** `LedgerChatV2.tsx` pasó de 11.390 líneas el 3-dic a 13.890, y de 96 a 125 `useEffect`. Es el fichero más tocado: 156 cambios en dos semanas | Mide M-13 antes de partir nada. Si escribir va fluido en un móvil modesto, esto no es lo primero | M |
| P-13 | **Los documentos públicos cuentan otro plan.** `README.md`, `docs/TRUST.md` y `docs/audit/START_HERE.md` hablan del servidor de XMTP y no nombran el motor propio | `grep -ci "own engine\|wire" README.md docs/TRUST.md docs/audit/START_HERE.md`. `CLAUDE.md` §1 exige que coincidan con lo que hay | M |
| P-14 | **El objetivo de envíos admite un 5 % de fallos** (`docs/ops/slo.md`): uno de cada veinte mensajes | Mira cuál es el dato real de las últimas 48 horas en `/api/status/alpha` y propón una cifra que alguien aceptaría | M |
| P-15 | **EE. UU. está cerrado por defecto** (`lib/security/geoPolicy.ts`), y X tiene allí a mucha de su gente | Averigua qué ve esa persona y si entiende por qué. Pregunta al operador qué valor tiene la variable en producción | M |
| P-16 | **48 de 185 dependencias parecen sin uso.** `node scripts/perf/deps-audit.mjs` | Mira antes la rama `claude/total-paquetes-sin-uso`: puede estar hecho | B |

### 6.2 Preguntas que nadie ha contestado aquí

| # | La pregunta | Cómo se contesta | |
|---|---|---|---|
| Q-01 | ¿Por qué invitaría alguien a otra persona mañana, y no a WhatsApp? | Una frase que se pueda comprobar en la app. Después, los pasos exactos para «hablar con mi madre esta tarde», contados | A |
| Q-02 | Si el operador desaparece 72 horas, ¿qué se para primero? | Certificados, saldos de Fly y Railway, denuncias sin contestar, avisos. Contrasta con `docs/runbooks/continuidad.md` | A |
| Q-03 | ¿Qué fallo tardaríamos más en ver? | Provoca cinco en el laboratorio y cronometra cuánto tarda en decirlo algo que no seas tú | A |
| Q-04 | ¿Qué se puede esconder sin que nadie lo eche de menos? | Lista las funciones y busca cuáles tienen algún dato de uso. Propón cinco para quitar de la vista. No borres código | M |
| Q-05 | ¿Qué frase pública no se puede comprobar desde fuera? | Recorre `lib/landing/claims.ts` y `docs/TRUST.md` como alguien que desconfía | M |

**Añade las tuyas:** cinco como mucho, y solo si apuntan al eslabón más débil. Las mejores salen de donde se juntan dos piezas, donde algo pasa dos veces, donde algo tarda una semana y donde la pantalla dice una cosa y el código otra.

---

## 7. Bloque 3 · Elegir

Puntúa cada hallazgo de 1 a 5 y enseña siempre los cinco números, no solo el resultado:

`valor = personas afectadas × daño × certeza × urgencia ÷ esfuerzo`

| Nota | Personas | Daño | Certeza | Urgencia | Esfuerzo |
|---:|---|---|---|---|---|
| 1 | Casi nadie | Molesta | Lo sospecho | Cuando se pueda | Un cambio de pocas líneas |
| 3 | Una de cada tres | Abandona | Lo dice el código | Este mes | Varios PR |
| 5 | Todas | Pierde mensajes, dinero o intimidad | Lo he visto fallar | Tiene fecha antes del 1-feb | Una fase entera |

Dos ejemplos, para calibrar. No los copies: puntúa con lo que hayas medido.

- **P-01**, pedir que se conserven los datos: 4 × 5 × 3 × 4 ÷ 1 = **240**.
- **P-12**, partir la pantalla del chat: 5 × 2 × 3 × 2 ÷ 5 = **12**.

**Fuera de concurso, delante de todo:** lo que tenga daño 5 y fecha antes del 1-feb, por mucho que cueste.

| # | Lo que sale de aquí | Se da por bueno si | |
|---|---|---|---|
| D-01 | La lista ordenada, de diez como mucho | Cada fila tiene sus cinco números y la orden que la prueba | C |
| D-02 | **Lo que se para.** Al menos tres cosas en marcha que no se tocan hasta el 1-feb, con su motivo | El operador puede decir que sí o que no a cada una | A |
| D-03 | La cadena de la Parte 2 con un número en cada eslabón, o «sin medir» | Se ve de un vistazo cuál es el más débil | A |

---

## 8. Bloque 4 · Intentar tumbarlo

Antes de arreglar nada, un agente nuevo recibe solo tu lista y el repositorio, con este encargo:

> «Demuestra que la primera prioridad no es la primera. Busca el dato que la hunde, la prueba que mide otra cosa, y algo más grave que no esté en la lista. Si no lo consigues, di qué has intentado.»

| # | Qué se intenta tumbar | Se da por bueno si | |
|---|---|---|---|
| X-01 | Las tres primeras prioridades | Hay tres intentos distintos por cada una, con su salida | C |
| X-02 | Las predicciones: aciertos en cada grupo de 50, 70 y 90 % | La tabla está en la entrega, también si sale mal | A |
| X-03 | Las cifras del marcador: otra persona repite tres con la misma orden | Salen parecidas, o se explica por qué no | A |

Si el agente tumba una, cámbiala. Una prioridad que cae aquí ha costado una hora; la misma, después de construirla, semanas.

---

## 9. Bloque 5 · Arreglar, tres como mucho

En orden de la lista. Se empieza el segundo cuando el primero tiene su PR abierto.

| # | Qué lleva cada arreglo | Se da por bueno si | |
|---|---|---|---|
| E-01 | Primer arreglo: prueba en rojo, cambio, prueba en verde, y el número antes y después con la misma orden | El PR se puede fusionar solo y tiene menos de 600 líneas | A |
| E-02 | Segundo arreglo, igual | Ídem | A |
| E-03 | Tercer arreglo, igual | Ídem | M |
| E-04 | **Una sola tarde con dos móviles.** Una hoja para el operador, de 45 minutos, que cierre de una vez el mayor número de filas: P3, P9, `/direct`, mensajes por Bluetooth, llamadas en grupo, M-02, M-03 y el motor nuevo en la copia de prueba | Parte de `docs/play/HOJA_PARA_EL_TELEFONO.md`. Cada paso dice qué se ve si va bien y qué puerta cierra | C |

**E-04 puede ser lo más valioso de todo el encargo.** «Sin probar en teléfonos reales» aparece en el motor, en Bluetooth, en el enlace directo, en las llamadas y en Ledger Zero. Ningún agente puede quitar esa frase; una persona con dos móviles, sí.

---

## 10. Bloque 6 · Ser el número uno en algo que se pueda comprobar

«El número uno de la historia de la comunicación» no lo puede medir nadie. Ser el primero en tres pruebas concretas, sí. Se mide a Ledger Chat y a los demás **con los mismos dos móviles, la misma red y el mismo día**, y se publica todo, también lo que se pierda.

| # | La prueba | Cómo se mide | |
|---|---|---|---|
| R-01 | **Hablar sin dar ningún dato.** Segundos desde el enlace hasta el primer mensaje entregado, y qué datos personales se piden | Diez altas por app: Ledger Chat, Signal, WhatsApp, Telegram, SimpleX y Session. Mediana y peor caso | M |
| R-02 | **Llegar cuando la red es mala.** Mensajes entregados con 64 kbps y un 20 % de pérdidas, y sin internet entre dos móviles juntos | Cien mensajes por app y situación. Donde una app no pueda, se dice «no lo ofrece», no «cero» | M |
| R-03 | **Saber menos de ti.** Qué guarda el servidor de un mensaje, campo por campo, y durante cuánto tiempo | De Ledger Chat, del código y de la base de datos. De los demás, solo de lo que ellos publican, con enlace | M |

Prepara el método y la hoja. **No publiques ninguna comparación** hasta que estén hechas las medidas y otra persona las haya repetido. Si Ledger Chat pierde las tres, eso también es un hallazgo: dice dónde trabajar.

---

## 11. La entrega

Un solo documento, `docs/audit/N1.md`, de dos páginas como mucho, sin fallos C o A abiertos. Y en el chat, esto:

1. **El eslabón más débil,** en una frase, con su número.
2. **Las tres prioridades,** con sus cinco notas y qué respondió quien intentó tumbarlas.
3. **Tres cosas para el operador,** en orden, con los minutos que le llevan a él y la fecha en que dejan de servir.
4. **Lo que se para,** y por qué.
5. **Los arreglos:** PR, número antes y número después.
6. **En qué me equivoqué:** predicciones falladas y datos de este documento que ya no eran verdad.
7. **Lo que no se pudo comprobar.** Sin suavizarlo.

Los fallos C o A sin arreglar van aparte, solo en el chat.

**Cada lunes** se repiten los Bloques 1 y 3, y nada más. Si una cifra del marcador lleva tres semanas sin moverse, o se quita o pasa a ser la primera prioridad.

## 12. Lo que no se hace

- Escribir otro prompt, otro plan u otra auditoría. Si hace falta algo así, se dice en una línea.
- Construir funciones nuevas. Ni una, hasta que M-01 esté en verde.
- Tocar `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta o `lib/docs/pages/legal.ts`.
- Subir una meta para que quede bonita, o bajarla para que salga en verde. Las metas las cambia el operador.
- Escribir «perfecto», «imposible de hackear», «auditado», «el más seguro» o «el número uno» en ningún sitio público.
- Poner el nombre del operador. Se escribe «el operador».
