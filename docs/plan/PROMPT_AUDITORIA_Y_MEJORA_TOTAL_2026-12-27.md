# PROMPT · Auditoría y mejora total de Ledger Chat, en diez horas

> Versión 1 · 27-dic-2026 · escrito sobre `main` en `e5f4357`.
> Sigue a `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md` y no repite lo que aquel cerró. Si se contradicen, manda este.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre los dos.
> El motor de mensajería propio tiene su propia auditoría (`PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md`). Aquí se audita todo lo demás, y el chat tal como funciona hoy.

**Para arrancar.** Guarda este archivo en `docs/plan/`, abre Claude Code con el modelo más capaz que tengas, en modo automático, y pega esto entero:

```text
/goal Eres a la vez quien ataca Ledger Chat y quien lo arregla y lo mejora. Sigue docs/plan/PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md: lee enteras las Partes 0 a 5 y, después, solo el bloque en el que estés. Trabaja diez horas de reloj de trabajo, medidas por el tablero, sin esperar respuestas mías.
Permisos: crear ramas claude/total-*, subirlas y abrir PR. No fusiones, no despliegues, no toques secretos ni variables de producción, no hagas ninguna transacción con valor y no lances nada contra producción.
Reglas que no se negocian: nada cuenta sin una orden ejecutada y su salida guardada; toda prueba se ve fallar antes de creerla; toda mejora lleva un número antes y otro después; un fallo crítico o alto sin arreglar no se escribe en el repositorio, que es público: me lo cuentas a mí en este chat.
Al final de cada turno ejecuta `node scripts/audit/tablero.mjs ver total` y deja su salida a la vista.
El objetivo se cumple cuando la última salida del tablero en esta conversación termina en «VEREDICTO: CERRAR» o «VEREDICTO: CERRAR CON PENDIENTES», y después de ella has escrito el informe de la Parte 21, has leído en GitHub el estado de tus PR y me has dado el resumen de la Parte 22. Si el tablero dice «SEGUIR», el objetivo no está cumplido, aunque te parezca que has terminado.
```

## Índice

0. Qué es esto y qué no puede prometer
1. Reglas de la evidencia
2. Cómo se trabaja durante diez horas
3. Las fechas que mandan
4. De dónde se parte: lo cerrado, lo abierto y las pistas nuevas
5. Enemigos, activos y verdades que tienen que cumplirse
6. Bloque 0 · Arranque, dependencias y línea base
7. Bloque 1 · Identidad, sesiones y permisos
8. Bloque 2 · Mensajes, adjuntos y varios dispositivos
9. Bloque 3 · Llamadas y videollamadas: seguridad
10. Bloque 4 · Llamadas y videollamadas: que funcionen siempre
11. Bloque 5 · La private wallet: claves, almacén y nodo
12. Bloque 6 · Pagos y transacciones
13. Bloque 7 · Comunidades, historias, regalos, agente y soporte
14. Bloque 8 · Navegador, apps y cadena de suministro
15. Bloque 9 · Servidor, base de datos, escala e incidentes
16. Bloque 10 · Contratos y circuitos
17. Bloque 11 · Mejorar y optimizar
18. Bloque 12 · Ataques encadenados y segunda lectura
19. Cuando sobra tiempo: vueltas 2, 3 y 4
20. Cómo se elige qué mejorar
21. Informe final
22. Resumen para el operador
23. Lo que no se hace
- Anexo A · El tablero
- Anexo B · Órdenes que ya existen
- Anexo C · Hoja para dos teléfonos
- Anexo D · Plantillas y fuentes

---

## 0. Qué es esto y qué no puede prometer

Ledger Chat hace cuatro cosas en las que un fallo hace daño de verdad: lleva mensajes privados, lleva la voz y la cara de la gente, guarda la llave de su dinero y mueve ese dinero. Tu trabajo tiene dos mitades, en este orden:

1. **Encontrar y cerrar** lo que permite leer, suplantar, robar, perder o tirar el servicio.
2. **Mejorar** lo que la gente nota: que abra antes, que la llamada no se corte, que un pago no dé miedo.

**Lo que nadie puede prometer.** Ninguna auditoría demuestra que no queda ninguna brecha. Esta deja cuatro cosas que cualquiera puede comprobar: qué se ha intentado, qué se ha encontrado, qué no se ha podido comprobar y cuántos fallos se calcula que quedan. No escribas «perfecto», «impoluto», «sin fallos», «imposible de hackear» ni «auditado» en ningún sitio. Es una auditoría interna: `"audit"` sigue en `null`.

**No vienes a confirmar que está bien.** Este proyecto ya tiene más de 8.000 pruebas en verde **[fuente, `EXECUTION_LEDGER.md`]** y dos revisiones en diciembre. Los fallos que quedan son los que esas pruebas no ven. Busca donde se juntan dos piezas, donde algo pasa dos veces, donde algo tarda más de lo previsto y donde la pantalla dice una cosa y el código hace otra.

---

## 1. Reglas de la evidencia

### 1.1 Qué cuenta como prueba

| Cuenta | No cuenta |
|---|---|
| Una orden ejecutada hoy, con su salida en un fichero | «He leído el código y parece correcto» |
| Un test que falla sin el arreglo y pasa con él | Un test que siempre ha pasado |
| Un recorrido en un navegador real, con dos personas | Un SDK o un servidor inventado que contesta lo que quieres |
| Un número antes y otro después, con la misma orden | «Ahora va más fluido» |
| La lectura de una dependencia en la versión instalada, con fichero y línea | Lo que recuerdas de esa biblioteca |

La tercera fila es una lección de aquí: C1-001 y C1-004 llevaban semanas con todas las pruebas en verde, porque el SDK de las pruebas era inventado.

### 1.2 Las marcas

Cada afirmación lleva una: **[medido]** ejecutado por ti, con fecha · **[código]** leído en el repositorio o en el paquete instalado · **[fuente]** publicado por su autor, con enlace · **[deducido]** se sigue de lo anterior · **[sin verificar]** no lo sabes.

### 1.3 El control negativo

Antes de creer una prueba en verde, estropea a propósito lo que vigila y mira cómo se pone en rojo. Después deshaz el cambio. Sin control negativo, el tablero no acepta la fila. Para una mejora, el control negativo es medir otra vez **sin** el cambio: el número tiene que volver a donde estaba.

### 1.4 Los ceros se dicen con su margen

«Cero fallos en N intentos» significa, al 95 %, menos de 3/N. Cien llamadas sin cortes no dicen nada por debajo del 3 %. Escríbelo así, y añade en qué se diferencia el laboratorio de la calle.

### 1.5 La gravedad

| | Significa | Qué pasa |
|---|---|---|
| **C** · crítica | Leer lo ajeno, hacerse pasar por otra persona, mover o perder dinero, meter código en producción | Al operador en el chat, ya. No se publica |
| **A** · alta | Perder un mensaje o un pago de vista, tirar el servicio, seguir dentro tras una expulsión, escuchar sin permiso un instante | Al operador en el chat. No se publica hasta tener arreglo |
| **M** · media | Filtrar metadatos que decimos no filtrar, un límite que no limita, un texto falso | Al registro |
| **B** · baja | Lo demás | Al registro |

La letra de cada fila es la gravedad **si la fila falla**. En las filas de mejora (bloque 11) es la importancia.

### 1.6 El repositorio es público

- Un fallo **C** o **A** sin arreglar no aparece en ningún fichero del repositorio, ni en un commit, ni en el nombre de una rama, ni en un PR. En el tablero se marca `en-curso --privado "<detalle>"`: el detalle va a `.auditoria-privada/`, que git no ve.
- Cuéntaselo al operador en el chat **en el momento**. Si la máquina se borra, ese mensaje es lo único que queda.
- El PR que lo arregla describe el cambio sin explicar el ataque. El test se llama por lo que garantiza.
- Lo que ya está en privado en los cuadernos sigue en privado: C2-011, C2-014, C2-020 a C2-035 y C3-040, entre otros. No intentes deducirlos en público. Pídele al operador el detalle una vez, al empezar.

---

## 2. Cómo se trabaja durante diez horas

### 2.1 El tablero decide, tú no

`scripts/audit/tablero.mjs` (Anexo A) lee las tablas de este documento, crea una fila por cada una, lleva el reloj y dice si se puede cerrar.

```bash
P=docs/plan/PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md
mkdir -p scripts/audit
[ -f scripts/audit/tablero.mjs ] || sed -n '/^```js tablero$/,/^```$/p' $P | sed '1d;$d' > scripts/audit/tablero.mjs
node scripts/audit/tablero.mjs iniciar total $P
node scripts/audit/tablero.mjs ver total
```

- **`latido`** al menos cada 20 minutos, también con una prueba larga en marcha. Un silencio de más de 45 minutos cuenta como pausa y no suma.
- **`marca`** en cuanto termines una fila. Ejemplo:

```bash
node scripts/audit/tablero.mjs marca total PG-07 probado \
  --prueba "npx vitest run test/unit/aztec/cut-after-sending.test.ts" \
  --salida docs/audit/TABLERO_TOTAL/salidas/PG-07.txt \
  --control "sin guardar el hash antes de esperar, el pago sale como fallido y el test cae"
```

- Las filas de gravedad C exigen además `--segunda`: quién la releyó y qué intentó.
- `bloqueado` y `no-aplica` exigen un motivo que otra persona entienda. «No da tiempo» no lo es: esa fila se queda en `pendiente`.
- Cada salida va a `docs/audit/TABLERO_TOTAL/salidas/<ID>.txt`, con la orden y el commit en la primera línea. **Antes de guardar, quita** direcciones, tokens, cookies y todo lo que sea de una persona.

### 2.2 El reparto del tiempo, en minutos

| Bloque | Minutos |
|---|---:|
| 0 · Arranque y dependencias | 30 |
| 1 · Identidad, sesiones y permisos | 55 |
| 2 · Mensajes, adjuntos y dispositivos | 65 |
| 3 · Llamadas: seguridad | 55 |
| 4 · Llamadas: que funcionen | 35 |
| 5 · Private wallet | 60 |
| 6 · Pagos y transacciones | 75 |
| 7 · Comunidades, historias, regalos, agente, soporte | 40 |
| 8 · Navegador, apps y suministro | 40 |
| 9 · Servidor, escala e incidentes | 45 |
| 10 · Contratos y circuitos | 15 |
| 11 · Mejorar y optimizar | 45 |
| 12 · Ataques encadenados y segunda lectura | 25 |
| Informe y resumen | 15 |
| **Total** | **600** |

Son límites, no metas. **Dinero, claves y llamadas van antes que todo lo demás** si hay que elegir. Un bloque que da fallos graves se queda con más tiempo, y lo cede el de menos riesgo.

### 2.3 El ciclo de cada fila

1. **Predice** en una frase qué va a pasar.
2. **Ataca**: escribe la prueba que lo haría fallar. La más barata primero.
3. **Ejecuta** y guarda la salida.
4. **Compara** con lo que predijiste. Si no coincide, párate y entiéndelo, aunque haya pasado.
5. **Control negativo.**
6. **Marca.** Si es un fallo, sigue 2.4.

Lee por trozos, como pide `CLAUDE.md` §2: localiza con `git grep -n`, 150 líneas por lectura como mucho, y la salida de las pruebas filtrada.

### 2.4 Cuando encuentras un fallo

1. Redúcelo al caso más pequeño que falla.
2. Busca la causa, no el síntoma: fichero y línea.
3. **Busca a sus hermanos**: la misma causa en otros sitios. En este repositorio funciona muy bien. De tres sitios pedidos en C3-027 salieron quince.
4. C o A: al operador, en el chat.
5. Un PR con el test en rojo y el arreglo, de menos de 600 líneas. Cada PR se puede fusionar solo.
6. Lo relee un agente que no conozca tu razonamiento, con este encargo: «demuestra que este arreglo no arregla, o que rompe otra cosa». Aquí ya encontró fallos bloqueantes en C1-005 y en las llamadas selladas.
7. Vuelve a pasar el bloque entero.

### 2.5 Agentes y otras sesiones

- Como mucho tres a la vez, cada uno en su copia de trabajo si escribe.
- Mira los PR abiertos antes de editar. Si uno toca tus ficheros, no los toques: deja el test en rojo en un PR aparte y avisa en `docs/audit/PRODUCCION/CUENTA_<n>.md`.
- Lo que un agente afirma sin salida guardada es **[sin verificar]**.

### 2.6 Si la sesión se corta

- Cada hora: commit de `docs/audit/TABLERO_TOTAL/` en `claude/total-registro`, y push.
- Al volver: lee `docs/audit/TABLERO_TOTAL/CUADERNO.md`, ejecuta `ver total` y sigue por la primera fila pendiente más grave.
- El cuaderno tiene tres apartados y nunca pasa de 150 líneas: *dónde estoy*, *qué he aprendido que no está en ninguna fila* y *qué hipótesis sigo*.

### 2.7 El laboratorio

Todo se prueba en local. Unas 4 CPU, 16 GB y 30 GB de disco en la nube de Claude Code; una orden en primer plano dura 10 minutos como mucho **[fuente]**. Lo largo, en segundo plano y con latidos.

- App, PostgreSQL y Redis de verdad. Si el motor de Prisma no se descarga, `docs/audit/PRODUCCION/CUENTA_2.md` explica cómo generar el cliente sin él.
- Dos y tres navegadores con Playwright; en Chromium, llaves de acceso virtuales.
- El relé de llamadas de `relay/`, y `scripts/ui/slow-link.mjs` para estropear la red.
- Aztec: la red simulada de las pruebas y, si Docker puede, la red local 6.0.0. **Alpha, nunca.**
- Las órdenes que ya existen están en el Anexo B. Úsalas antes de escribir otras.

---

## 3. Las fechas que mandan

| Fecha | Qué pasa | Qué exige de ti |
|---|---|---|
| **31-dic, 18:00 UTC** | Desde ahí no se fusiona nada (`docs/runbooks/acceso-1-enero-2027.md`) | Los PR importantes, abiertos y en verde **antes** del 30 |
| **31-dic, 23:59:59 UTC** | Termina la entrada temporal con wallet de Ethereum | A-15 y W-20, entre los primeros |
| **1-feb-2027** | Cierra la red de XMTP que lleva hoy todos los mensajes | No inviertas en piezas que mueren ese día. Lo que arregles en el chat, por encima de `lib/xmtp/contract.ts` |
| **23-feb-2027, 23:59:59 UTC** | Termina la beta de cUSDC | PG-33 |

**Regla de oro para lo que muere el 1 de febrero:** un fallo C o A en `lib/xmtp` se arregla igual. Uno M o B se apunta para el motor nuevo.

---

## 4. De dónde se parte: lo cerrado, lo abierto y las pistas nuevas

### 4.1 Lee esto antes de tocar nada

`docs/audit/START_HERE.md` · `docs/audit/PRODUCCION/PUERTAS.md` y los tres cuadernos · `docs/audit/AUDITORIA_TOTAL/REGISTRO.md` y `REGISTRO_A.md` · `docs/audit/WALLET_2026-12-22.md` · `docs/plan/LLAMADAS/REGISTRO.md` y `DECISIONES.md` · `docs/security/BN254_POR_FLUJO.md`.

No vuelvas a descubrir lo que ya está ahí. **Sí** comprueba que sigue cerrado: cada fallo «fusionado» tiene un test, y ese test tiene que caer si se deshace el arreglo.

### 4.2 Abierto y conocido

| Qué | Dónde está | Quién lo cierra |
|---|---|---|
| Una firma de Ethereum es la llave completa y permanente de la wallet (S-02) | `WALLET_2026-12-22.md` | El operador; hay diseño en `docs/ADR/009-claves-de-la-cuenta-sin-curva.md` |
| El historial de pagos queda sin cifrar y sobrevive al cierre de sesión (S-04) | Ídem | Decisión, y después código |
| La política de seguridad deja conectar con cualquier `https:` y `wss:` (S-05) | Ídem | Este encargo: B-01 |
| Ocho decisiones de llamadas (D-01 a D-08) | `docs/plan/LLAMADAS/DECISIONES.md` | El operador |
| Un pago que ya salió no se recuerda si se cierra la hoja de Ethereum (segunda parte de C3-047) | `CUENTA_3.md` | Este encargo: PG-09 |
| Los administradores pueden subir a `main` sin revisión, y se publica solo (AT-013, C2-013) | `REGISTRO.md`, `CUENTA_2.md` | El operador; propuesta en B-24 |
| Nunca se ha restaurado una copia de la base de datos (P7) | `PUERTAS.md` | Este encargo, en local: E-21 |
| Nadie ha probado dos teléfonos reales, ni en mensajes ni en llamadas ni en pagos | Todos | El operador, con el Anexo C |

### 4.3 Pistas nuevas, encontradas el 27 de diciembre al preparar este documento

Son lecturas, no fallos demostrados. Cada una lleva a una fila.

| Pista | Fila |
|---|---|
| `docs/security/THREAT_MODEL.md` dice que las credenciales del relé de llamadas duran una hora. El código las da por seis, y las de Cloudflare son **las mismas para todas las personas** hasta la mitad de su vida (`app/api/calls/ice/route.ts`) **[código]** | LL-11 |
| `lib/privacy/server-sees.ts` dice que un mensaje puede ir por nuestro servidor sin cifrar si XMTP no va. Esa entrada se cerró el 29 de octubre (`app/api/chat/queue/route.ts`). Pero queda otra que escribe en la misma tabla: `lib/chat/onionQueue.ts`, desde `app/api/chat/onion` **[código]** | T-31 |
| `middleware.ts` acepta cuatro nombres de cookie de sesión y además `human.access-token`. `CLAUDE.md` §3 dice que hay una sola **[código]** | A-02 |
| `app/api/aztec/node/route.ts` prueba el siguiente nodo si el primero falla, también con el envío de una transacción. **No es un cobro doble:** las dos copias gastan las mismas notas, y `lib/aztec/wallet/after-sending.ts` ya cuenta con ella y espera al recibo. No lo cierres sin más: la cartera se rinde tras tres respuestas de error y el nodo de reserva entra tras tres fallos, así que no llegaría nunca **[código]** | PG-10 |
| La red usa Aztec 6.0.0 y en npm ya está `@aztec-labs/aztec.js` 6.2.0; `@zkpassport/sdk` va por la 0.24.0 y aquí está la 0.22.0, que trae dentro **dos** versiones de Barretenberg, 5.0.0 y 6.0.0 **[medido, npm]** | U-05, U-06 |
| `@simplewebauthn/browser` y `/server` están instalados y ningún fichero de `app`, `lib` ni `components` los nombra. `perf/deps-candidates.json` tiene 72 paquetes así **[código]** | J-10 |
| `next.config.js` permite imágenes de cualquier servidor, también por `http`. No hace daño mientras `unoptimized` siga en `true`; lo haría el día que alguien lo cambie **[código]** | B-06 |
| `app/api/ledger-stream` es de un producto anterior: nadie publica en ella, y la única pantalla que la abriría espera una marca que nada pone. Sigue contestando, con `Access-Control-Allow-Origin: *` **[código]** | E-08 |
| Quedan 147 `(prisma as any)`, 2 `@ts-nocheck` y un componente de 13.764 líneas que lleva dentro el chat, las llamadas y los pagos (`components/terminal/LedgerChatV2.tsx`) **[medido]** | J-11, J-12 |

---

## 5. Enemigos, activos y verdades que tienen que cumplirse

### 5.1 Quién ataca

| # | Quién | Qué puede hacer |
|---|---|---|
| Q1 | Cualquiera en Internet | Lee este repositorio entero y tiene IA y tiempo |
| Q2 | Una persona con cuenta, o mil cuentas suyas | Todo lo permitido, en bucle y a la vez |
| Q3 | Un contacto malicioso, con su propio programa | Te escribe, te llama, te pide dinero y te manda ficheros |
| Q4 | Un miembro o admin malicioso de una comunidad | Lo mismo, a muchas personas a la vez |
| Q5 | Un ordenador vinculado con engaño, o un dispositivo revocado | Ve lo que ve la cuenta |
| Q6 | Nuestro servidor, tomado u obligado | Miente, calla, guarda y sirve otra página |
| Q7 | Un tercero del camino: nodo de Aztec, relé, señalización, ZKPassport, Cloudflare, Google | Ve metadatos, contesta mal o deja de contestar |
| Q8 | Otra web que pide una firma | La misma firma que abre la private wallet |
| Q9 | Quien tiene el móvil desbloqueado, o un ladrón | Lo que haya abierto |
| Q10 | Una dependencia, una Action o una extensión del navegador | Código dentro de la página |
| Q11 | Quien graba hoy para abrir mañana | El tráfico entero |

### 5.2 Las veinte verdades

Son la vara de medir. Si encuentras cómo hacer falsa una, tienes un fallo grave, esté o no en las tablas.

**Mensajes**
1. Nadie que no sea miembro lee un mensaje.
2. Lo que se ve de Ana lo escribió Ana.
3. «Enviado» significa que salió. Lo que no salió se ve y se puede repetir.
4. Un mensaje no ejecuta nada, no firma nada y no imita a la app.

**Llamadas**
5. Nadie oye ni ve antes de que la otra persona conteste.
6. Al colgar, el micrófono y la cámara se sueltan.
7. Quien está al otro lado es quien dice la pantalla, o la pantalla lo avisa.
8. Nadie averigua tu dirección de red llamándote.

**Dinero**
9. Nada sale de la wallet sin que la persona vea a quién, cuánto y qué moneda, y lo confirme.
10. El destinatario de un pago del chat es la dirección comprobada de ese contacto, o no se paga.
11. Un pago no se manda dos veces por un fallo nuestro.
12. Un pago que salió nunca se enseña como fallido, y uno que falló nunca como hecho.
13. «Pagado» y «recibido» solo se dicen cuando la red lo dice.
14. Siempre se puede sacar el dinero, también en modo de solo salidas.
15. Las llaves del dinero no salen del dispositivo ni tocan nuestro servidor en claro.

**Cuenta y servicio**
16. Una persona solo ve y cambia lo suyo.
17. Revocar un dispositivo lo deja fuera, de verdad y pronto.
18. Ante la duda se cierra: si una comprobación falla o no contesta, la respuesta es no.
19. Lo que decimos que no guardamos, no lo guardamos.
20. Si algo cae, alguien se entera en diez minutos y sabe volver atrás.

---

## 6. Bloque 0 · Arranque, dependencias y línea base

**Para qué:** que lo ya sabido no te robe horas, y que ningún fallo publicado en otra parte siga abierto aquí.
**Primero de todo:** U-03. Un aviso de seguridad con arreglo publicado vale más que cualquier hallazgo tuyo, porque el resto del mundo ya lo conoce.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| U-01 | Línea base: qué falla hoy sin tocar nada | `npx tsc --noEmit`, `npm run lint`, `npm run test:run`, `npm run build`, con la lista de fallos por nombre | M |
| U-02 | El laboratorio arranca con una orden, con PostgreSQL y Redis reales | La orden, dos veces | M |
| U-03 | Ninguna dependencia directa tiene un aviso de seguridad con arreglo publicado | `npm audit --omit=dev`, y además las páginas de avisos de Next.js, React, viem, wagmi, jose, ws, axios, `pdfjs-dist`, Prisma y PeerJS desde el 1 de diciembre. `npm audit` tarda en enterarse. La subida va en un PR propio, el primero de todos | A |
| U-04 | Los avisos que no se pueden arreglar subiendo tienen su freno | Por cada uno: si el código afectado se ejecuta aquí, quién llega a él y qué lo para | A |
| U-05 | La versión de Aztec instalada es la que le toca a la red | Notas de la 6.1 y la 6.2, estado oficial de la red y `scripts/aztec/check-sdk-single-version.mjs`. **No subas a ciegas**: la versión de rollup fijada es 2070860440 | A |
| U-06 | Qué versión de Barretenberg comprueba las pruebas de ZKPassport en el servidor, y si le toca algún aviso publicado | Seguir `lib/personhood` hasta el paquete que verifica. Preguntar a ZKPassport si sus notas no lo dicen. Preparar la pregunta para el operador | C |
| U-07 | Los fallos «fusionados» de diciembre siguen cerrados | De cada cuaderno, los C y A: deshacer el arreglo en una copia y ver caer su test. Los que no caigan son hallazgos | A |
| U-08 | Lo que hay publicado es lo que hay en `main` | `/.well-known/ledgerchat-release.json` contra el commit, con `scripts/repro/check-site.mjs`. Solo lectura | M |
| U-09 | Las herramientas ven | Un control negativo en cada una: semgrep con `scripts/audit/semgrep/ledgerchat.yml`, gitleaks, la matriz de autorización y Playwright | A |

---

## 7. Bloque 1 · Identidad, sesiones y permisos

**Para qué:** verdades 16, 17 y 18.
**Lee:** `lib/session.ts`, `lib/security/{requireWallet,verifiedCaller,resolveCaller,sessionClaims,sessionRevocation,sessionCookies,rateLimiter,clientAddress}.ts`, `lib/auth/{linkedSession,linkedDevices}.ts` y `middleware.ts`.
**Ya cerrado, no lo repitas:** AT-002 a AT-005, C2-001 a C2-010, C2-018.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| A-01 | Las tres formas de saber quién llama deciden igual | La misma batería de sesiones (buena, caducada, revocada, de ordenador vinculado, de otro tipo de token, dos cookies a la vez) contra `requireWallet`, `getVerifiedCaller` y `callerSession`. Cada diferencia, explicada o corregida | C |
| A-02 | Las cookies de sesión antiguas no abren una puerta que la nueva cierra | Los cinco nombres, uno a uno y mezclados: revocada en una y viva en otra, de dos cuentas distintas, puestas desde un subdominio | A |
| A-03 | Cerrar sesión, revocar un dispositivo o borrar la cuenta corta **todo** en segundos | Con peticiones, con la conexión de avisos abierta, con las llamadas y con el token de mensajes de diez minutos en la mano | A |
| A-04 | Una página protegida en `middleware.ts` también se protege en su ruta | Quitar el middleware en local y repetir la matriz. Lo que se abra depende de una sola comprobación | A |
| A-05 | Toda ruta con un identificador ajeno contesta igual que si no existiera | `scripts/audit/matriz-autorizacion.mjs` ampliada con lo que falta según `REGISTRO_A.md`: regalo, agente, invitación, pago, ordenador vinculado, moderador y operador | C |
| A-06 | Un ordenador vinculado no hace lo que no debe | La tabla de C2-022 y AT-014, fila a fila, con la propuesta de qué se le quita: borrar la cuenta, vincular otro, exportar, cambiar nombre y crear llaves | A |
| A-07 | Las rutas públicas de `middleware.ts` son públicas a propósito | Leer `PUBLIC_PATHS` y `PUBLIC_PREFIXES` entera. Por cada una, qué contesta sin sesión y quién la usa. Las que nadie usa, fuera | A |
| A-08 | Los retos de entrada son de un solo uso, caducan y son de este sitio | SIWE, llave de acceso, prueba humana, QR y dispositivo. Repetir, cruzar y adelantar el reloj | C |
| A-09 | Una firma pedida por otra web no sirve aquí, ni una de aquí en otra parte | Dominio, red, propósito y caducidad de cada texto que se firma. Tabla completa, con `docs/security/DOMAINS.md` | C |
| A-10 | Dos peticiones a la vez no saltan un límite ni crean dos cuentas | Alta, nombre de usuario, vínculo, código de beta y borrado: 50 a la vez, con PostgreSQL real | A |
| A-11 | La respuesta y su tiempo no dicen si una cuenta, un nombre o un documento existe | Medir 1.000 veces cada caso y comparar. Donde el producto quiere decirlo (buscar un @nombre), que haya límite | M |
| A-12 | Un nombre no puede imitar a otro ni a la app | Letras de otros alfabetos, caracteres invisibles, texto al revés, nombres reservados y emojis de tick. En la lista, el chat, la llamada, el aviso y el pago | A |
| A-13 | El sello de persona verificada solo sale de un sitio y no se puede fingir | Seguir `GoldTickFor`. Un contacto con el tick en el nombre o en la foto | A |
| A-14 | Una persona con un documento no abre dos cuentas verificadas, ni con dos a la vez | Con la verificación simulada en el servidor, en carrera | A |
| A-15 | El 1 de enero nadie se queda fuera y nadie entra donde no debe | `scripts/ui/ethereum-access.mjs` con el reloj a los dos lados del segundo exacto, con pestañas abiertas desde el día anterior | A |
| A-16 | Las rutas de operador, administración, internas y tareas programadas están cerradas por dentro | Sin sesión, con sesión normal, con secreto vacío, con secreto mal escrito y **con la variable sin poner** | C |
| A-17 | Recuperar la cuenta no es más fácil que entrar en ella | PIN, correo, segunda llave y dominio de respaldo. Qué puede hacer quien tiene solo una de las piezas | C |
| A-18 | Borrar la cuenta borra lo que se promete | `lib/account/deletion.ts` contra **todas** las tablas del esquema: las que no nombra, una por una | A |

---

## 8. Bloque 2 · Mensajes, adjuntos y varios dispositivos

**Para qué:** verdades 1 a 4 y 17.
**Alcance:** el chat como funciona hoy, con el SDK 5.2, y todo lo que está por encima de `lib/xmtp/contract.ts`, que sobrevive al cambio de motor.
**Ya cerrado:** C1-001 a C1-021 y AT-011. La matriz A de `CUENTA_1.md` está vacía casi entera: T-01 la rellena.

### 8.1 Que lleguen

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| T-01 | Cada tipo de mensaje, en cada situación de la matriz A | 21 tipos por 16 situaciones. Empieza por texto, foto, nota de voz y tarjeta de pago; en modo automático, con dos navegadores reales | A |
| T-02 | 1.000 mensajes con cortes: ninguno perdido, ninguno repetido, mismo orden | `node scripts/xmtp/every-message.mjs 1000 <semilla>`, con tres semillas nuevas, y `250 <semilla> group` | A |
| T-03 | Lo que se ve como enviado salió, en todos los caminos | Texto, adjunto, reenvío, programado, desde otro dispositivo, desde el menú de compartir y desde el agente | A |
| T-04 | Los mensajes programados salen una vez, a su hora, con la app cerrada, con dos pestañas y con el reloj cambiado | Los cinco casos | M |
| T-05 | Añadir un dispositivo funciona con chats de hace meses y no pierde nada | `scripts/xmtp/new-device.mjs` y `scripts/ui/device-keys.mjs` | A |
| T-06 | Cambiar de cuenta deprisa, en la misma ventana, no mezcla chats, borradores ni avisos | 200 cambios al azar | C |

### 8.2 Que no engañen

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| T-07 | Un mensaje de control inventado no hace nada | Generar los de `lib/xmtp/message-kind.ts` y mandarlos a mano desde un contacto: pagos, regalos, llamadas, dirección de Aztec, sincronización, historial, cambios de dispositivo | C |
| T-08 | Nadie edita, borra, fija ni reacciona en nombre de otro | `lib/chat/message-authority.ts`, con cada acción y cada papel, en privado, grupo y comunidad | A |
| T-09 | Texto hostil: ni ejecuta, ni bloquea, ni se sale | 4.000 mensajes generados contra **la burbuja real** en un navegador, no solo contra los lectores. Es lo que faltó en la campaña C2 de la auditoría anterior | A |
| T-10 | Un enlace enseña a dónde va | Texto distinto del destino, dominios con letras parecidas, `javascript:`, `data:`, `intent:` y direcciones con usuario | A |
| T-11 | El HTML que se pinta no lo escribió una persona | Los ocho `dangerouslySetInnerHTML`. El de `components/chat/article/ArticleView.tsx` recibe contenido de un contacto: seguirlo hasta el final | C |
| T-12 | Un artículo, una encuesta, un contacto, una ubicación o una reunión preparados no engañan ni avisan a un servidor ajeno | Cada tipo con campos falsos. Capturar la red al abrirlo | A |
| T-13 | La vista previa de un enlace no sirve para llegar a nuestra red interna ni para saber quién lee | `lib/security/publicFetch.ts` y `ssrfGuard.ts`: redirecciones, cambio de DNS, IPv6, direcciones raras. Y la foto que hoy se carga desde la página ajena (petición de la cuenta 1 a la 2) | A |

### 8.3 Adjuntos

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| T-14 | El servidor nunca tiene un adjunto en claro ni su clave | Capturar la subida y la bajada, y buscar una marca en el almacén, los registros y los avisos | C |
| T-15 | Un fichero cambiado, cortado, repetido o de otro no se da por bueno | `test/unit/chat/attachment-attacks.test.ts`, y además con la red cortando a mitad de 2 GB | A |
| T-16 | Un fichero no se abre dentro de nuestra página con nuestros permisos | HTML, SVG, PDF y XML con guiones. Con qué origen y qué cabeceras se sirven | C |
| T-17 | Las fotos salen sin ubicación ni datos de la cámara | JPEG, HEIC, PNG y vídeo, desde la cámara, la galería y el menú de compartir | M |
| T-18 | Un visor no se bloquea con un fichero hecho a propósito | PDF de 14 MB con 100.000 objetos, GIF de un millón de fotogramas, vídeo con duración falsa | M |
| T-19 | Quien no es miembro no baja un fichero aunque adivine la dirección, y quien fue expulsado tampoco | Direcciones firmadas, caducidad y qué se puede adivinar | A |

### 8.4 Dispositivos, historial y copias

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| T-20 | Vincular un ordenador exige que la persona vea qué autoriza | El QR reenviado, caducado, usado dos veces y presentado por otra página. `lib/link/known-asks.ts` acepta solo sus textos | C |
| T-21 | El historial solo pasa a un dispositivo tuyo y con tu permiso | `lib/sync/history-relay.ts`: petición falsa, respuesta falsa, aprobación disparada por un guion y mensajes que nunca existieron | C |
| T-22 | Un dispositivo revocado no sigue escribiendo en la sincronización | Ajustes, bloqueos y leídos mandados después de la baja | A |
| T-23 | «Misma persona» no confirma a quien no debe | Los cuatro caminos de `docs/design/SAME_PERSON.md`, con dos contactos que mienten y con un documento ajeno | A |
| T-24 | La copia exportada solo la abre quien tiene la frase, y no la abre otra cuenta | `lib/backup/encrypted-archive.ts`: frase corta, fichero cambiado, parámetros de coste enormes y versión vieja | A |
| T-25 | Lo que decimos sobre la copia local es cierto en las cinco lenguas | No va cifrada. Buscar cualquier frase que diga lo contrario en la app, la ayuda y las tiendas | M |

### 8.5 Privacidad y limpieza

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| T-26 | Abrir un chat no habla con nadie que no hayamos dicho | Capturar toda la red al abrir, leer, buscar un GIF, ver un mapa y reproducir un vídeo. Comparar con `docs/play/SEGURIDAD_DE_LOS_DATOS.md` | A |
| T-27 | El aviso del móvil enseña solo lo que la persona eligió | Los tres ajustes, cada tipo de mensaje, con la pantalla bloqueada. `lib/push/previewText.ts` | M |
| T-28 | «Escribiendo», «en línea» y «leído» respetan el ajuste, también en grupos y con quien bloqueaste | Mirar lo que sale por la red, no la pantalla | M |
| T-29 | Bloquear bloquea en todas partes | Mensaje, llamada, regalo, solicitud de pago, historia, invitación, mención y grupo nuevo | A |
| T-30 | Lo borrado y lo que desaparece no vuelve | Al sincronizar, importar, buscar, exportar y abrir otro dispositivo | A |
| T-31 | No queda ningún camino por el que un mensaje pase por nuestro servidor sin decirlo | `git grep -n "pendingChatMessage"`. Propón retirar `lib/onion`, `app/api/chat/onion` y `lib/chat/onionQueue.ts` (petición K7), y arreglar el texto de `server-sees.ts` | A |
| T-32 | La capa poscuántica apagada no se enciende sola ni deja nada a medias | `NEXT_PUBLIC_*`, claves guardadas y `docs/ADR/011-una-sesion-un-aparato.md` | M |

---

## 9. Bloque 3 · Llamadas y videollamadas: seguridad

**Para qué:** verdades 5 a 8. Una llamada lleva la voz, la cara y la casa de alguien.
**Lee:** `docs/CALLS.md` entero, `lib/calls/seal/*.ts`, `lib/calls/{signals,call-ids,repath,sdp,ice,ice-credentials,ring-guard}.ts`, `app/api/calls/{ice,preflight}/route.ts` y `relay/src/{signalling,turn}.mjs`.
**Cómo funciona hoy, en tres líneas:** el timbre va por el chat, cifrado y firmado. La conexión se negocia por un servidor de señalización que no se considera de fiar. Desde el 26 de diciembre, entre dos apps nuevas, los dos lados comprueban quién está al otro lado y cifran cada trozo de voz e imagen una segunda vez (SFrame, claves P-256 y X-Wing).
**Sabido y declarado, no lo cuentes como hallazgo:** una app antigua no puede probar quién es; en Safari y Firefox el segundo cifrado está apagado; quien conteste por otra persona fingiendo ser una app antigua oye a quien llama unos 4 segundos. **Sí** es tuyo reducirlo (LL-04).

### 9.1 Quién oye y desde cuándo

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| LL-01 | Ni un paquete de voz o imagen sale antes de que la persona conteste | Contar paquetes en el relé, en los dos sentidos, mientras suena, se rechaza, se cancela, y con la app en otra pestaña | C |
| LL-02 | Nadie puede hacer que un teléfono conteste solo | Una oferta detrás de otra, una «vuelta» (`metadata.kind = 'resume'`) sin llamada en marcha, una subida a vídeo no pedida, y mensajes de la llamada anterior | C |
| LL-03 | La cámara no se enciende sin un gesto | Contacto que pide vídeo, que sube de voz a vídeo y que comparte pantalla. La persona decide cada vez | C |
| LL-04 | Cuánto oye un impostor, medido, y si puede ser cero | Rehacer el ataque del informe de llamadas selladas, en el laboratorio. Propuesta: con un contacto que ya se sabe que tiene la app nueva, no mandar voz hasta la prueba | A |
| LL-05 | Al colgar, todo se suelta en los dos lados | Colgar en cada estado de `lib/calls/machine.ts`, cerrar la pestaña, quedarse sin red y perder el Worker. Pistas paradas y luz de la cámara apagada | A |
| LL-06 | La pantalla compartida deja de verse en el instante en que se para | Desde el botón, desde el navegador y cerrando la ventana compartida | A |

### 9.2 Quién está al otro lado

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| LL-07 | Un servidor de señalización malicioso no se mete en medio sin que se corte | Certificado cambiado en la oferta, en la respuesta, en la vuelta tras un corte y en el cambio de camino (`repath`) | C |
| LL-08 | Nadie degrada una llamada a «sin sello» sin que los dos lo sepan | Quitar el campo del sello en la oferta, fingir «mi navegador no puede» (`goBack`), tirar los mensajes del acuerdo y retrasarlos más de `HOLD_MS` (1,5 s). Qué dice la pantalla en cada caso | C |
| LL-09 | La pantalla solo dice «confirmado» por la conexión que está sonando | Dos conexiones a la vez, durante una vuelta y al contestar en dos dispositivos | C |
| LL-10 | El criptograma aguanta | Vectores de RFC 9605; ningún contador repetido con la misma clave, tampoco tras 12 cambios de red; trozos repetidos, cambiados de pista y cambiados de sentido; mensajes del acuerdo de una llamada anterior | C |
| LL-11 | Las credenciales del relé no sirven para otra cosa ni para siempre | Usar las de una cuenta como pasarela hacia Internet y hacia direcciones internas. Seis horas y compartidas entre todos: qué cuesta un abuso y quién lo ve. Corregir el documento o el código, el que esté mal | A |
| LL-12 | «Ocultar mi dirección» la oculta de verdad | Capturar todo lo que recibe la otra persona: candidatos, estadísticas, nombres `.local`, IPv6, señalización y la vuelta tras un corte. Con una app antigua al otro lado, también | A |
| LL-13 | Quien toma antes el identificador de otra persona no recibe su timbre | `docs/CALLS.md` lo declara como límite. Medir hasta dónde llega con el sello, y proponer que el servidor pida una prueba de la cuenta | A |
| LL-14 | Un bloqueado, un expulsado y un desconocido no hacen sonar tu teléfono | Los tres, por los dos caminos: el mensaje del chat y la llamada directa. `lib/chat/blockFirewall.ts` | A |

### 9.3 Señales y servidores hostiles

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| LL-15 | Una señal rota no rompe nada | Generar 100.000 variantes para `parseCallSignal`, el SDP, los candidatos, los mensajes del canal de control y los del sello. Ninguna excepción sin atrapar, ningún bloqueo | A |
| LL-16 | Una descripción de sesión preparada no cambia el audio, el códec ni el destino | `lib/calls/sdp.ts` y `repath.ts`: solo se creen el nombre, la contraseña y los candidatos. Meter líneas de más | A |
| LL-17 | 500 llamadas por minuto a una persona no la dejan sin móvil | Timbres, avisos y batería. Qué límite hay por contacto y cuál por persona | A |
| LL-18 | El relé propio aguanta | `relay/test/cases.mjs`, más conexiones mudas, mensajes de 64 KB sin parar, 50.000 identificadores inventados y colas llenas | A |
| LL-19 | El relé y la señalización no guardan quién llama a quién | Marcas conocidas, y buscarlas en registros, métricas y volcados | M |
| LL-20 | `/api/calls/preflight` no dice si alguien existe, está conectado o te ha bloqueado | Tres preguntas, la misma respuesta y el mismo tiempo | M |
| LL-21 | Producción usa el servidor de señalización que creemos | Preparar la comprobación para el operador (C3-007). En el repositorio, si `NEXT_PUBLIC_PEERJS_HOST` está vacía se usa la nube pública: que eso avise en la compilación | A |
| LL-22 | Nada de la llamada queda después | Memoria, `sessionStorage`, registro de llamadas, avisos y miniaturas. Con otra cuenta en el mismo navegador | M |

---

## 10. Bloque 4 · Llamadas y videollamadas: que funcionen siempre

**Para qué:** una llamada que se corta no se perdona. Aquí se arregla y se mejora a la vez.
**Punto de partida:** `docs/plan/PROMPT_LLAMADAS_V2_2026-12-26.md` (F6 a F9 siguen abiertas) y los números de `docs/audit/VERIFICATION_2026-12-26_LLAMADAS_VOZ_Y_RED.md`.
**Regla:** cada fila se mide en voz y en vídeo, y en las redes P0 a P6 de `scripts/ui/slow-link.mjs`. Ningún cambio entra si empeora alguna.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| R-01 | Las dos pantallas cuentan siempre la misma llamada | `STORM=2000` con tres semillas en `scripts/ui/calls-two-person.mjs`. Cada fallo, reducido y convertido en prueba | A |
| R-02 | Un cambio de red no corta la llamada | 20 cambios seguidos, en los dos lados y a la vez. Segundos sin voz, al 50 y al 95 % | A |
| R-03 | El servidor de señalización se cae en cada momento posible | Antes de llamar, sonando, al contestar, en marcha y durante una vuelta | A |
| R-04 | Sin relé, con UDP bloqueado o solo con IPv6 | Conecta por TLS en el 443, o dice por qué no antes de 15 segundos | A |
| R-05 | Una llamada de más de seis horas aguanta un cambio de red | Con el reloj adelantado: las credenciales caducan. Es fácil de olvidar | A |
| R-06 | 200 llamadas seguidas: la última, igual que la primera | Tiempo de conexión, memoria y conexiones abiertas | A |
| R-07 | Todo dispositivo que falla se dice con palabras | Micrófono ocupado, negado, desconectado a mitad; cámara tapada por otra app; auriculares apagados; altavoz que no cambia | M |
| R-08 | Dos pestañas, dos dispositivos y dos llamadas entrantes | Suena donde debe, se contesta una vez y las demás callan | A |
| R-09 | El reloj de la llamada, la duración y el registro dicen lo que pasó | También al colgar los dos a la vez y al perder la red al final | B |
| R-10 | De contestar a oír: menos de 2 segundos en wifi y de 3 por relé | Medir 50 veces por red. Si no se cumple, dónde se va el tiempo | A |
| R-11 | La voz en red débil es la mejor que el navegador permite | Voz inventada, retraso y huecos en P4, P5 y P6, antes y después | A |
| R-12 | Las llamadas de comunidad se han mirado al menos una vez | Existen aparte y ningún informe de diciembre las cubre. Inventario, quién puede entrar, por dónde va el sonido y si va cifrado de extremo a extremo | A |

---

## 11. Bloque 5 · La private wallet: claves, almacén y nodo

**Para qué:** verdades 14 y 15.
**Lee:** `lib/aztec/wallet/{keys,passkey,passkey-store,store,client,root-signer,integrity-guards,node-fetch,node-choice,tab-handoff,wipe}.ts`. **`keys.ts` y `passkey.ts` se leen, no se cambian.** Si encuentras un fallo ahí, es para el operador, con una propuesta de migración que no deje a nadie sin su dinero.
**Ya cerrado:** S-01, S-03, S-06, S-07 y S-08.

### 11.1 Las llaves

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| W-01 | La misma persona recupera siempre la misma cuenta | Vectores fijos de `keys.ts` en cada navegador. `test/unit/security/frozen-derivations.test.ts` tiene que caer si cambia un solo byte | C |
| W-02 | Una cartera que firma distinto no abre una wallet vacía sin explicarlo | El riesgo abierto de `PROTOCOLO_MAESTRO` §11.1: `v` en 0 y 1, `s` alta, carteras de contrato y firmas que cambian cada vez. Tabla de qué ve la persona en cada caso | C |
| W-03 | Otra web no puede conseguir esa firma sin que la persona vea de qué es | S-02. Qué enseñan MetaMask, Rabby y WalletConnect hoy, en capturas. Terminar la propuesta del ADR 009 con su plan de paso, para que el operador decida | C |
| W-04 | La raíz nunca toca disco, registro, error, analítica ni red en claro | Poner una raíz conocida y buscarla en IndexedDB, OPFS, `localStorage`, consola, errores, Service Worker y tráfico, durante un recorrido entero | C |
| W-05 | Los secretos se borran de memoria al cerrar, bloquear, hibernar y cambiar de cuenta | Volcado del montón antes y después. Decir lo que un navegador no permite garantizar | A |
| W-06 | El registro de la llave que guarda el servidor no sirve sin la llave | Con la base de datos en la mano. Cambiarlo, vaciarlo y dar el de otra persona: se detecta y no se abre nada ajeno | C |
| W-07 | Varias llaves abren la misma wallet, y quitar una no rompe las demás | Añadir, quitar la última, quitar la del dispositivo en uso, y dos a la vez | A |
| W-08 | Ningún texto dice que perder las llaves tiene arreglo si no lo tiene | Pantallas, ayuda y tienda, en cinco idiomas | A |

### 11.2 El almacén y las pestañas

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| W-09 | Los almacenes de la wallet están cifrados, y un byte cambiado se nota | `scripts/aztec/inspect-store-encryption.mjs`, y además buscar una marca y cambiar bytes en cabecera, página y diario | A |
| W-10 | Lo que queda fuera del cifrado está a la vista y decidido | El historial de `history.ts` (S-04), los límites, los avisos y los remitentes. Propuesta: cifrarlo con la clave del almacén y preguntar al cerrar sesión | A |
| W-11 | Cerrar la app en mitad de cualquier escritura no pierde notas ni pagos pendientes | Matar en cada paso de un envío y de una sincronización | C |
| W-12 | Dos pestañas no abren dos wallets ni mandan dos pagos | `tab-handoff.ts` con pestañas congeladas, muertas y lentas | C |
| W-13 | Nada borra la wallet con una transacción en curso, ni sin preguntar | `wipe.ts`, cerrar sesión, borrar datos, cambiar de cuenta, cerrar sesión desde otra pestaña y quedarse sin espacio | C |
| W-14 | Safari borra el almacén y la persona recupera saldo e historial, o sabe qué falta | Borrar OPFS e IndexedDB y volver a entrar | A |

### 11.3 El nodo y la prueba

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| W-15 | Un nodo que miente no cambia a quién se paga, cuánto ni qué se cree | Saldos falsos, recibos falsos, contrato cambiado, otra red, bloque viejo, comisión enorme y respuestas de 32 MB | C |
| W-16 | La red se vuelve a comprobar antes de cada transacción | `integrity-guards.ts`: cambiar de red entre la confirmación y la prueba | C |
| W-17 | El código del contrato y de la cuenta es el esperado | Un byte cambiado en un artefacto, en la clase del token y en la de la cuenta. Todo se niega | C |
| W-18 | Qué aprende el nodo, y qué aprende nuestro relé, de cada persona | Capturar una sesión entera. Comparar con `lib/privacy/disclosure.ts` y corregir lo que no diga | M |
| W-19 | Probar en un móvil de 3 o 4 GB no pierde nada | Procesador y memoria limitados: si no llega, se dice **antes** de empezar y el pago queda sin salir | A |
| W-20 | Quien entró con wallet de Ethereum sigue pudiendo sacar su dinero después del 31 de diciembre | Con el reloj al 2 de enero: abrir, ver el saldo, pasar a público y retirar | C |
| W-21 | El modo de solo salidas para lo nuevo y deja salir, también con el servidor caído y con una pestaña vieja | `value-mode.ts` y `AZTEC_MIN_CLIENT_BUILD`: valor raro, sin respuesta, respuesta lenta y caché | C |
| W-22 | Una extensión o wallet externa que se ofrece no recibe nada que no deba | `external-sdk.ts`: una falsa que contesta la primera | A |

---

## 12. Bloque 6 · Pagos y transacciones

**Para qué:** verdades 9 a 13. **Es el bloque con más tiempo.**
**Dónde se prueba:** el banco de `components/chat/e2e/PaymentsHarness.tsx` con `scripts/ui/payments-e2e.mjs`, la red simulada de `test/unit/aztec` y, si Docker puede, la red local 6.0.0 con `npm run test:aztec:e2e`. **En Alpha, ninguna transacción.** Lo que solo se pueda comprobar allí se deja escrito en una hoja para el operador, con cantidad y destino en blanco.
**Lee:** `lib/aztec/wallet/client.ts` (`send`, `unshield`, `shield`, `run`, `sendAndWait`, `reconcilePending`), `lib/aztec/peer-binding.ts`, `docs/aztec/G7_BINDING_SPEC.md` y `lib/payments/{direct-private,payment-message,paid-requests,incoming,ethereum-end,payment-cap,personal-limits}.ts`.

### 12.1 A quién, cuánto y qué

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| PG-01 | El destinatario de un pago del chat es siempre la dirección comprobada de ese contacto | Mandar por el chat otra dirección, una prueba de otra persona, una hecha para un tercero, una de la red de pruebas y una cambiada mientras se confirma | C |
| PG-02 | Lo que la persona confirma es lo que se firma | Cambiar destinatario, cantidad y moneda entre la pantalla y la firma: con otro mensaje que llega, con otra pestaña y con doble toque | C |
| PG-03 | Los importes se leen bien o no se leen | «1.000», «1,000», «1,5», «.5», «1e3», espacios, cifras árabes, más decimales de los del token, 0, negativos y 2^128, en los cinco idiomas y en **todos** los formularios | C |
| PG-04 | Ningún número pierde un céntimo por el camino | Buscar `Number(`, `parseFloat` y `toFixed` en cualquier fichero que toque importes. De ida y vuelta, 100.000 valores al azar por token | C |
| PG-05 | Una moneda no puede pasar por otra | Token con el mismo nombre y símbolo, con otros decimales, y una solicitud que nombra uno y lleva la dirección de otro | C |
| PG-06 | Una solicitud, un enlace o un QR preparados no cambian nada sin que se vea | `decodePaymentRequest`, la orden `/pay` del chat, `?payer=`, `aztec:` y `ethereum:`: otra red, destinatario oculto, importe enorme, campos repetidos y texto invisible | C |

### 12.2 Una vez, y solo una

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| PG-07 | Un pago que salió no se da por fallido, corte lo que se corte | Cortar la red, matar la pestaña, caer el nodo y pasar de los 10 minutos, en cada paso de `sendAndWait`. `test/unit/aztec/cut-after-sending.test.ts`, ampliado con cortes al azar | C |
| PG-08 | Tocar dos veces, volver atrás, recargar o abrir otra pestaña no paga dos veces | 1.000 secuencias al azar sobre el formulario real | C |
| PG-09 | La hoja de Ethereum recuerda lo que ya salió | Segunda parte de C3-047: cerrar la hoja mientras espera, volver a abrir la factura, acelerar la transacción en la cartera, cancelarla y sustituirla | C |
| PG-10 | Un envío no se manda a dos nodos | `app/api/aztec/node/route.ts`: con dos nodos, el primero guarda y no contesta. Demuestra con dos nodos falsos que el pago acaba «confirmado» o «sin confirmar todavía», nunca «fallido», y qué hace la red con el mismo envío dos veces | A |
| PG-11 | Una transacción caducada, descartada o revertida se dice, y devuelve lo que estaba apartado | Cada final, con el saldo antes y después | A |
| PG-12 | Dos pagos seguidos no gastan la misma nota ni se bloquean para siempre | Con una sola nota grande y con cien pequeñas | A |
| PG-13 | Un pago con muchas notas pequeñas funciona o se explica antes | Buscar el máximo por transacción y probar uno más | A |

### 12.3 Lo que dice la pantalla

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| PG-14 | Un contacto no puede fingir que te ha pagado | Tarjeta de pago inventada, con hash inventado, con el hash de otro pago verdadero, con el de un pago a otra persona y con uno de otra red. En la lista, el chat, el aviso y el panel | C |
| PG-15 | Una solicitud solo sale como pagada cuando el dinero ha llegado | `paid-requests.ts`: dos solicitudes iguales, un pago para las dos, un pago menor y otro desde otra cuenta | C |
| PG-16 | El aviso de dinero recibido sale una vez, y sin importe en la pantalla bloqueada | Reabrir, dos pestañas, dos dispositivos y sincronización a medias | M |
| PG-17 | El historial no inventa, no repite y no olvida | Recibir con la app cerrada, gastar desde otro dispositivo, y pasar a privado mientras llega un pago. El suelo de 30 minutos de F1, a prueba | A |
| PG-18 | El CSV se puede abrir sin peligro y cuadra | Fórmulas en nombres y notas; la suma del fichero contra el saldo | M |
| PG-19 | Los límites de la persona se cumplen en todos los caminos | «Solo recibir» y tope por pago, en enviar, pasar a público a otra persona, acuerdos, propinas, regalos, solicitudes y piloto de Oxide | A |
| PG-20 | El tope por pago y los 100 cUSDC se cumplen, y la persona sabe qué protegen | S-01 se arregló en dos sitios: buscar un tercero. Decir en la pantalla que quien cambie su propia app puede saltárselo con su propio dinero | A |

### 12.4 Comisiones y permiso para pagar

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| PG-21 | Si no llega para la comisión, se dice antes de probar nada | Justo por debajo, justo igual y con el precio subiendo entre medias | A |
| PG-22 | La persona da permiso cada vez que su cuenta queda a la vista como pagadora | A-9 en cada camino, también al reintentar | A |
| PG-23 | Un depósito de comisión no se pierde ni bloquea la wallet | Ya reclamado, a medias, desde otro dispositivo, dos a la vez, y con la red de Ethereum reorganizada | C |
| PG-24 | La puerta de la beta se comprueba en el servidor en cada pago, y falla cerrada | Miembro quitado a mitad, servidor caído, respuesta cambiada y fecha pasada | A |
| PG-25 | Un código de invitación no se adivina ni se usa dos veces | Espacio de códigos, límite de intentos y 100 canjes a la vez | A |

### 12.5 Oxide, acuerdos y Ethereum

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| PG-26 | El piloto de Oxide solo existe para las cuentas del piloto | Interruptor, lista en el servidor y registro de despliegues, cada uno mal puesto | A |
| PG-27 | El certificado del enclave se comprueba entero | `lib/aztec/oxide/{nitro,x509,cbor,enclave,pins}.ts`: caducado, de otra raíz, con otra medida, con campos repetidos, con CBOR retorcido y de hace un día. Es código propio que lee bytes ajenos: fuzzing | C |
| PG-28 | Un depósito o una retirada de Oxide a medias se retoma desde cualquier dispositivo | Matar en cada paso de `pipeline.ts` y `withdraw.ts` | C |
| PG-29 | El texto que se acepta en Oxide cuenta lo que ve el enclave | Contra `docs/aztec/OXIDE_INTEGRATION.md` §2: quién envía, a quién y cuánto | M |
| PG-30 | Acuerdos y pagos por tiempo siguen cerrados en la red real | Intentarlo por la pantalla, por el código y por un mensaje de un contacto | C |
| PG-31 | Lo que se firma en Ethereum es lo que se lee | Propinas, facturas y depósitos: función, destinatario, permiso de gasto exacto y nunca ilimitado, y red | C |
| PG-32 | Una dirección de Ethereum parecida, una de contrato y una de otra red se tratan aparte | Aviso antes de firmar | A |
| PG-33 | El 23 de febrero la beta se cierra sola y nadie se queda con dinero atrapado | Reloj a los dos lados del segundo. Quien tenga saldo puede salir | C |
| PG-34 | El día malo de BN254 está ensayado | Poner `exits-only` en local, con diez personas usando la app: cuánto tarda en notarse y qué pueden hacer. Es la propuesta 3 de `BN254_POR_FLUJO.md` | A |
| PG-35 | El banco de pruebas de pagos no existe en el paquete publicado | Compilar sin `NEXT_PUBLIC_E2E_HARNESS` y buscarlo. Probar `/chat?e2e=payments`. Que la compilación de producción falle si está puesta | C |
| PG-36 | Hay una hoja lista para el nivel 2: dos personas independientes que se pagan | `PROTOCOLO_MAESTRO` §12, paso a paso, para que el operador la ejecute sin preguntar nada | M |

---

## 13. Bloque 7 · Comunidades, historias, regalos, agente y soporte

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| O-01 | Cada papel puede lo suyo y nada más | Tabla de dueño, admin, miembro, expulsado, invitado y extraño, contra cada acción de `app/api/chat/communities` y del grupo cifrado. Generar las pruebas desde la tabla | C |
| O-02 | Un expulsado deja de leer en segundos, por todos los caminos | Grupo, servidor, avisos, caché, ficheros y llamada en marcha | A |
| O-03 | Una comunidad abierta no se confunde con una cifrada | Crear, entrar, compartir y buscar. El texto y el color, en todas las pantallas | A |
| O-04 | El último dueño, el traspaso y dos admins a la vez no dejan la comunidad rota ni robada | Las tres carreras | A |
| O-05 | Lo que un admin ve de los miembros es lo que decimos | `components/chat/CommunityAnalytics.tsx` y `lib/communities/analytics.ts` | M |
| O-06 | Una invitación no se adivina, se puede anular y no cuenta quién está dentro | Enlace anulado, caducado y reenviado | A |
| O-07 | Una historia la ve quien debe, caduca de verdad y borra su fichero | A las 24 horas y un minuto: base de datos, almacén y dirección directa. **Es ruta pública en `middleware.ts`**: comprobar qué contesta sin sesión | A |
| O-08 | Los regalos no se duplican ni saltan los topes | 100 a la vez cerca de cada tope, pasar el mismo dos veces y regalar a quien te bloqueó | M |
| O-09 | El relé de gas de regalos no se vacía | Con la versión de Base apagada: comprobar que está apagada por los dos lados | A |
| O-10 | Un agente no puede más de lo que su dueño aprobó | `packages/ledgerchat-agent`: pedir una cosa y hacer otra, repetir un permiso, usarlo caducado, y que un mensaje de un contacto le dé órdenes | C |
| O-11 | El instalador del agente instala lo que publicamos | Huella dentro del instalador, bajada por otra red y versión vieja. `app/agent` y `packages/ledgerchat-agent/installer` | A |
| O-12 | Un ticket de soporte preparado no ataca a quien lo lee | Texto hostil contra `components/operator/OperatorPanel.tsx`. Y qué datos técnicos viajan en él | C |
| O-13 | Denunciar no sirve para callar a alguien, y una denuncia no llega al denunciado | Cien denuncias de cien cuentas nuevas | M |
| O-14 | Nadie puede hacerse pasar por soporte | Nombre, foto, tick, comunidad y mensaje fijado | A |
| O-15 | Una cuenta nueva no puede molestar a mucha gente en poco tiempo | S8 de la cuenta 2: solicitudes, menciones, regalos, historias, llamadas y grupos en la primera hora | A |

---

## 14. Bloque 8 · Navegador, apps y cadena de suministro

**Para qué:** si alguien mete código en la página, todo lo demás da igual.

### 14.1 La página

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| B-01 | Un guion colado no puede llevarse nada fuera | Hoy `connect-src` permite cualquier `https:` y `wss:` (S-05). Medir una semana de destinos en el laboratorio, escribir la lista corta, y dejar elegir nodo propio sin abrir todo: por nuestro relé, o con un permiso por sesión. PR en modo informe primero | A |
| B-02 | `script-src` no nombra a nadie que no se use | `js.stripe.com` sobra, según el cuaderno de la cuenta 3. Quitarlo, y probar que `/chat`, `/wallet` y `/connect` abren en los tres navegadores | M |
| B-03 | Se puede encender Trusted Types, al menos en modo informe | Lista de los sitios que lo impiden | M |
| B-04 | Nadie mete la app en un marco ni le tapa un botón | Página ajena con la app dentro: conectar, pagar, aprobar un dispositivo | A |
| B-05 | Los mensajes entre ventanas y los eventos de la página no deciden nada de seguridad | Inventario de `postMessage`, `BroadcastChannel`, `CustomEvent` y `storage`. Disparar cada uno desde la consola: aprobar historial, confirmar un pago, cambiar límites, enchufar otra wallet | C |
| B-06 | La configuración no tiene trampas dormidas | `images.remotePatterns` con cualquier servidor, orígenes abiertos con `*` y rutas de prueba. Cerrar lo que no se use | M |
| B-07 | El Service Worker no sirve una versión con un fallo ya arreglado, ni datos de otra cuenta | Publicar, arreglar y volver a abrir sin red. Cambiar de cuenta | A |
| B-08 | Cerrar sesión limpia lo que se dice | `scripts/ui/after-sign-out.mjs`, con la red de mensajes delante, que es lo que faltó | A |
| B-09 | Un enlace a la app no hace nada sin preguntar | `/join`, `/scan`, `/share-target`, `/connect?...`, `/wallet?payer=` y `/open-elsewhere`, con parámetros hostiles y redirecciones | A |

### 14.2 Las apps

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| B-10 | La app de Android solo abre nuestra página, y se nota si no es la nuestra | `android/`: asociación del dominio, enlaces, permisos y copia de seguridad del sistema | A |
| B-11 | La edición de tienda no lleva dinero, ni en una esquina | Recorrido por todas las pantallas, avisos y vistas previas, en cinco idiomas | A |
| B-12 | Los formularios de Google dicen lo mismo que el código | Las cinco filas rojas de P10, con el texto exacto que hay que poner | A |
| B-13 | Lo que hay de iOS está claro | `docs/audit/IOS/ESTADO.md` frente al código: qué existe, qué falta y qué bloquea | M |

### 14.3 Lo que instalamos y cómo se publica

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| B-20 | Un paquete cambiado no llega a la gente | Lockfile con huellas, instalación sin guiones, y qué paquetes nuevos entraron en diciembre: quién los mantiene | A |
| B-21 | Los paquetes que están en la página de pagos son los justos | Lista de lo que se carga en `/wallet` y `/chat`. Cada uno, con su razón | A |
| B-22 | Ningún secreto en el repositorio, en su historia ni en el paquete publicado | gitleaks sobre toda la historia, y buscar claves en `.next/static` | C |
| B-23 | La compilación se repite igual | `scripts/repro/rebuild.mjs`. Si no, qué fichero cambia y por qué | M |
| B-24 | Nadie publica solo | Reglas de `main`, quién se las salta, despliegue sin esperar a las comprobaciones y Fly. Propuesta exacta para el operador, con los botones que tiene que pulsar | A |
| B-25 | Un PR de un desconocido no llega a un secreto | Los 37 flujos: disparadores, permisos, caché, artefactos y textos del PR metidos en una orden | C |
| B-26 | Los `npx` sin versión exacta desaparecen de los flujos | `release.yml`, `perf-baseline.yml` y `portal-testnet.yml`, apuntados por la cuenta 2 | M |

---

## 15. Bloque 9 · Servidor, base de datos, escala e incidentes

**Para qué:** verdades 18 a 20, y las puertas P4 a P8, P14 y P15 de `PUERTAS.md`.

### 15.1 Aguantar

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| E-01 | Cada ruta tiene quién puede, cuánto y qué acepta | `scripts/audit/surface.mjs` sobre las 190 rutas. Toda celda vacía es una tarea. `docs/audit/AUDITORIA_TOTAL/SUPERFICIE.md` al día | A |
| E-02 | Un cuerpo enorme, hondo, roto o de otro tipo no hace daño en ninguna | Las 190, con cinco cuerpos hostiles cada una. Ni un 500, ni un rastro interno | A |
| E-03 | Lo caro tiene su propio límite | Las rutas que solo tienen el general, según la cuenta 2. Medir cuánto cuesta cada una, y proponer el número | A |
| E-04 | Una petición no puede provocar cien | Vista previa, GIF, relé de Aztec, relé onion, avisos y correo | A |
| E-05 | Un servicio ajeno lento o hostil no nos para | Cada `fetch` del servidor: tiempo máximo, tamaño máximo y qué pasa si falla. Con un servidor que gotea un byte por segundo | A |
| E-06 | Redis lleno, lento, caído o vaciado no abre ninguna puerta | Los cuatro, con la matriz de permisos y la de límites. C2-007 a C2-009, otra vez | C |
| E-07 | PostgreSQL lento, sin conexiones o de solo lectura: se dice que no | Con PgBouncer en medio, como en producción | A |
| E-08 | Las conexiones que se quedan abiertas no se comen el servidor | `app/api/chat/events` y `app/api/ledger-stream`: tope por persona y en total, y qué pasa al cortar mal. `ledger-stream` se puede retirar: ya no la usa nadie | A |
| E-09 | Un despliegue en plena carga no pierde peticiones ni mensajes | Dos instancias, carga y cambio de versión. Es P6 | A |
| E-10 | El techo está medido, no supuesto | `scripts/load-tests/chat-tabs-40k.js` y `sse-fanout.js`: cuánta gente a la vez, qué se rompe primero y qué costaría subirlo | A |

### 15.2 Los datos

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| E-11 | Cada tabla y cada clave de Redis tiene dueño, motivo y fecha de borrado | Esquema entero contra `lib/ops/retention.ts`, `lib/account/deletion.ts` y `docs/privacy/DATA_INVENTORY.md` | A |
| E-12 | Los registros no llevan direcciones, tokens ni texto | Batería completa con marcas conocidas; buscarlas en la salida, en los errores y en `lib/ops/scrub.ts` | A |
| E-13 | Las consultas de uso diario usan un índice y no crecen con la base | Las veinte más frecuentes, con un millón de filas | M |
| E-14 | Ninguna escritura depende de «leer y luego escribir» sin protección | Buscar el patrón en `app/api` y `lib`. Cada uno, con 50 a la vez | A |
| E-15 | Las migraciones pendientes no bloquean la app | Sobre una base de tamaño real, con carga | A |

### 15.3 Cuando algo va mal

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| E-20 | Un fallo llega al operador en diez minutos | Provocar los de `lib/ops/watch.ts` en local. En producción, P14 está en rojo: dejar escrito el paso exacto que falta | A |
| E-21 | Una copia se restaura de verdad | `scripts/ops/restore-drill.sh`, cronometrado, con datos del tamaño real. Después, la hoja para que el operador lo haga una vez con la de producción | A |
| E-22 | Se puede volver a la versión anterior | Con una migración por medio. `docs/runbooks/rollback.md`, seguido al pie de la letra por un agente que no lo escribió | A |
| E-23 | Hay un interruptor para cada cosa peligrosa, y funciona | Pagos, sello de llamadas, regalos, relé, altas, avisos. Pulsar cada uno en local y medir cuánto tarda en notarse | A |
| E-24 | Rotar cada secreto es posible sin echar a la gente | Uno por uno, en local. Los que no se pueden rotar, dicho y explicado | A |
| E-25 | Los runbooks dicen la verdad | Cada orden de `docs/runbooks/`, ejecutada en local | M |

---

## 16. Bloque 10 · Contratos y circuitos

**Regla:** solo lectura y pruebas. Ningún despliegue y ninguna transacción. Casi nada de esto está en uso: el tiempo es corto a propósito.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| CT-01 | Todas las baterías pasan hoy, y con cuántos casos | `npm run test:contracts`, Foundry, Halmos con z3 y las de Aztec si su herramienta se puede instalar | A |
| CT-02 | Las pruebas ven | Mutantes sobre `contracts/aztec/escrow` y `streams`, que son los que la cuenta 3 dejó pendientes | A |
| CT-03 | Lo compilado sale de este código | `node scripts/aztec/pin-artifacts.mjs --check` y `check-artifact-sources.mjs` | C |
| CT-04 | Lo que no está desplegado no se puede usar | Buscar direcciones en el código, contra `deployments/aztec-mainnet.json`. El portal, los acuerdos y G8, cada uno con su puerta cerrada | C |
| CT-05 | El circuito de admisión no acepta lo que no debe | `scripts/security/noir-negative-tests.mjs`. Los tres límites de `lib/g8/hash.ts` que apuntó la cuenta 3 dan un error, no un resultado | A |
| CT-06 | Cada número que separa usos es único | `test/unit/security/domain-separation.test.ts` | A |

---

## 17. Bloque 11 · Mejorar y optimizar

**Para qué:** que la gente lo note. Aquí no vale «más limpio»: vale un número que mejora.
**Regla de entrada:** primero se cierran los C y A que hayas encontrado. Después, esto.
**Regla de salida:** cada mejora es un PR pequeño, con la medida de antes, la de después, la orden para repetirla y una captura si cambia algo que se ve. Si no mejora el número, se descarta y se apunta: también es un resultado.
**Marca:** colores, tipos y logos, solo como dice `docs/design/BRAND.md`. Textos nuevos, en los cinco idiomas.

### 17.1 Que abra antes y pese menos

| ID | Qué se mejora | Cómo se mide | G |
|---|---|---|---|
| J-01 | Entrar por primera vez: del toque al chat dibujado | `scripts/ui/opening.mjs`, en sus tres condiciones. Punto de partida: 48 s con 300 kbps **[fuente, `CUENTA_3.md`]**. Meta: 30 | A |
| J-02 | Volver a abrir: del icono a poder leer y escribir | El mismo guion, con la sesión hecha. Hoy sale primero la lista en gris; medir cuándo se puede usar de verdad | A |
| J-03 | Lo que se baja al abrir `/chat`, `/connect` y `/wallet` | `node scripts/perf/bundle-budget.mjs --check`. Bajar cada una un 15 % y **bajar también su tope** en `perf/budgets.json` | A |
| J-04 | `/scan` pesa cinco veces más que las demás: 653.671 bytes | Cargar el lector solo al pulsar, y usar el del navegador donde exista | M |
| J-05 | Un chat de 10.000 mensajes y una lista de 500 chats van fluidos | Fotogramas perdidos al desplazar, memoria y tiempo de escritura con el procesador seis veces más lento | A |
| J-06 | Escribir una letra no vuelve a pintar el chat | `lib/perf/render-count.ts`. Contar qué se pinta por tecla, por mensaje recibido y por segundo de llamada | M |
| J-07 | Una hora abierta no gasta batería | Temporizadores, peticiones y conexiones por minuto, delante y detrás | M |

### 17.2 Que cueste menos mantenerlo

| ID | Qué se mejora | Cómo se mide | G |
|---|---|---|---|
| J-10 | Paquetes que nadie usa: fuera | Los 72 de `perf/deps-candidates.json`, por tandas de diez, con la compilación y las pruebas en verde en cada una. Menos código ajeno es menos riesgo | A |
| J-11 | `LedgerChatV2.tsx`: 13.764 líneas | Sacar **una** zona entera, sin cambiar lo que hace: las llamadas, que son las que más se tocan. Antes y después: líneas, repintados y las pruebas de llamadas | M |
| J-12 | Los 147 `(prisma as any)` y los 2 `@ts-nocheck` | Empezar por los que escriben. Cada uno quitado puede destapar un fallo: apúntalo | M |
| J-13 | Las pruebas que fallan a veces | Repetir la batería diez veces y listar las que cambian. Arreglar la causa. La cuenta 1 ya señaló una | A |
| J-14 | Los 37 flujos de GitHub tardan menos | Minutos por PR, qué se repite y qué puede correr solo cuando cambia su carpeta | M |
| J-15 | Documentos que se contradicen | Dos modelos de amenazas (`docs/security/THREAT_MODEL.md` y `threat-model.md`), y todo lo de `START_HERE.md` §7 que aún salga en búsquedas. Uno por tema; lo demás, a `docs/archive` | B |

### 17.3 Que se entienda y dé confianza

| ID | Qué se mejora | Cómo se mide | G |
|---|---|---|---|
| J-20 | Pagar por primera vez | Contar toques, palabras y esperas del banco de pagos. Quitar un tercio sin quitar ninguna comprobación. A quién, cuánto, qué se verá y qué no, en una sola pantalla | A |
| J-21 | Esperar mientras se prueba y se confirma un pago | Que cada segundo tenga una frase cierta, y que se pueda cerrar la hoja y seguir | A |
| J-22 | Cada error dice qué ha pasado, si se ha perdido algo y qué hacer | Los 30 más probables, en los cinco idiomas. Los de dinero, primero: «no se ha enviado nada» o «se ha enviado, no lo repitas» | A |
| J-23 | Llamar y contestar | Toques, tiempo hasta oír, y qué se ve cuando la red falla. Botones de 44 puntos o más | M |
| J-24 | La primera vez en la app, sin cuenta y sin saber qué es | Los catorce casos de A2 en `CUENTA_3.md` que siguen sin verificar | A |
| J-25 | Se puede usar solo con el teclado y con lector de pantalla | Entrar, escribir, llamar y pagar, con las dos cosas. axe no lo ve | A |
| J-26 | Letra grande, móvil girado, 320 puntos de ancho y modo oscuro | `scripts/ui/large-text.mjs` y `text-fits.mjs` en las pantallas de dinero y de llamadas | M |
| J-27 | Un sitio donde la persona ve su seguridad de un vistazo | Dispositivos, llaves, qué va cifrado y qué no, y qué hacer si pierde el móvil. Con lo que ya existe en `components/zk/wallet/SecurityCenter.tsx` y Ajustes: unir, no añadir | M |

### 17.4 Propuestas para que decida el operador

No se programan sin su sí. Una página cada una: problema, opciones, coste, riesgo y qué recomiendas.

| ID | Propuesta | Qué tiene que llevar | G |
|---|---|---|---|
| J-30 | Las ocho decisiones de llamadas (D-01 a D-08), listas para contestar con «sí» o «no» | Lo que has medido hoy en cada una | A |
| J-31 | Que el teléfono suene con la app cerrada | Qué sabría el servidor, y cómo hacerlo sin nombres en el aviso | A |
| J-32 | Llaves de la wallet que no dependan de una firma de Ethereum | El ADR 009 con el paso de los saldos actuales, y qué pasa si se corta a mitad | A |
| J-33 | Qué hacer con la beta de cUSDC antes del 23 de febrero | Con lo que dice `BN254_POR_FLUJO.md`: cerrar, alargar o pasar a Oxide | A |
| J-34 | Una revisión externa pequeña y bien apuntada | Qué 3.000 líneas darías a leer con dinero limitado, y por qué esas | M |

---

## 18. Bloque 12 · Ataques encadenados y segunda lectura

**Para qué:** un atacante de verdad no usa un fallo: une tres pequeños. Por cada campaña: guion, ejecución eslabón a eslabón en el laboratorio, y **qué control la detuvo**. Si solo la detuvo uno, es un hallazgo medio.

| ID | Campaña | Hasta dónde llega si nadie la para | G |
|---|---|---|---|
| X-01 | Contacto malicioso → solicitud de pago con nombre imitado → dirección cambiada justo al confirmar | Dinero a otra persona | C |
| X-02 | Web falsa → la firma que abre la private wallet → abrirla en otro dispositivo → vaciarla | Perderlo todo, sin aviso | C |
| X-03 | QR reenviado → ordenador vinculado → historial → pedir dinero a los contactos en tu nombre | Suplantación completa | C |
| X-04 | Servidor de señalización tomado → fingir una app antigua → oír a quien llama → hacerlo mil veces | Escuchas cortas y repetidas | C |
| X-05 | Nodo de Aztec que calla → «no confirmado» → la persona repite → los dos pagos entran | Pagar dos veces | C |
| X-06 | Mensaje preparado → artículo o vista previa → guion en la página → `connect-src` abierto → salen las llaves | Todo | C |
| X-07 | Redis caído a propósito → límites que no cuentan → códigos de beta por fuerza bruta → topes saltados | Entrar en la beta sin invitación | A |
| X-08 | Ticket de soporte → panel del operador → sesión del operador | Administrar el servicio | C |
| X-09 | PR con un paquete nuevo → flujo con permisos → publicación automática | Código en todos los móviles | C |
| X-10 | Móvil robado y desbloqueado → qué se puede hacer en un minuto: leer, exportar, vincular, pagar, cambiar llaves | Medirlo, y proponer qué debe pedir la huella otra vez | A |
| X-11 | Mensaje de un contacto → el agente lo toma como orden → pide un permiso con palabras engañosas → el dueño acepta | Actuar en su nombre | C |
| X-12 | 1 de enero, 00:00 UTC: miles entran a la vez, unos con sesión vieja y otros sin verificar | Caída, o gente fuera | A |

**La segunda lectura, a ciegas.** Un agente que no ha visto tus resultados busca fallos en los bloques 3, 5 y 6. Sea *a* lo que encontraste tú, *b* lo suyo y *c* lo que está en las dos listas. Total estimado: `(a+1)·(b+1)/(c+1) − 1`. Con *c* igual a 0, el número no vale. Y siempre quedan **más** de los que dice, porque los difíciles no los ve ninguno de los dos.

| ID | Qué se comprueba | Cómo se demuestra | G |
|---|---|---|---|
| X-20 | La segunda lectura se hizo sin contaminar | El encargo tal como se le dio, y su informe entero | A |
| X-21 | La estimación está calculada, con sus tres números y su advertencia | En el informe | M |
| X-22 | Las veinte verdades de 5.2 tienen cada una su respuesta | Una tabla: verdad, prueba que más cerca estuvo de romperla y resultado | A |

---

## 19. Cuando sobra tiempo: vueltas 2, 3 y 4

Si la tabla está completa y el tablero sigue diciendo «SEGUIR», no repases lo verde por encima. Haz esto, en orden:

**Vuelta 2 · Mutación.** Stryker o un guion propio sobre `lib/aztec/peer-binding.ts`, `lib/aztec/wallet/amounts.ts`, `lib/payments/`, `lib/calls/seal/` y `lib/security/`. Cada mutante que sobrevive es una regla que nadie vigila: escribe la prueba.

**Vuelta 3 · Muestreo.** Elige al azar, con una semilla que escribas, 25 filas en verde. Que otro agente las repita desde cero, solo con la orden guardada. Si más de dos no se repiten, su bloque vuelve a `pendiente` entero.

**Vuelta 4 · Lo que no está en ninguna tabla.** Sigue a una persona inventada durante un día entero: se levanta con el móvil sin red, vincula el ordenador del trabajo, le llaman mientras paga, cambia de idioma, se queda sin espacio y presta el teléfono. Apunta cada frase falsa, cada espera sin explicación y cada momento de duda.

Lo que encuentres fuera de las tablas entra como fila nueva, `Y-01`, `Y-02`…, en una tabla con el mismo formato en este documento. Vuelve a ejecutar `iniciar`: no borra lo que ya hay.

---

## 20. Cómo se elige qué mejorar

Hay cien mejoras posibles y tiempo para diez. Puntúa cada una:

| | 1 | 2 | 3 |
|---|---|---|---|
| **Cuánta gente lo nota** | Poca, a veces | Mucha, a veces | Casi toda, cada día |
| **Cuánto lo nota** | Un detalle | Ahorra tiempo o dudas | Evita perder algo, o irse |
| **Lo segura que es la medida** | Una impresión | Un número en el laboratorio | Un número en condiciones de calle |
| **Lo que cuesta** (se resta) | Una hora | Media jornada | Más |

Suma las tres primeras y resta la última. Haz las de 6 o más, de mayor a menor. Deja la lista entera en el informe: la siguiente sesión empieza por ahí.

Tres tipos de mejora **no** entran aunque puntúen alto: las que quitan un control de seguridad, las que tocan `keys.ts`, `passkey.ts` o la derivación de cuentas, y las que invierten en `lib/xmtp`, que se retira en febrero.

---

## 21. Informe final

En `docs/audit/VERIFICATION_<fecha>_AUDITORIA_TOTAL_2.md`. Cinco páginas como mucho; el detalle está en el tablero. En este orden:

1. **En tres líneas:** lo más grave, si está cerrado, y lo que más ha mejorado.
2. **Las veinte verdades**, una por fila: *no he conseguido romperla*, *la rompí y está arreglada*, *sigue rota* (solo el número) o *sin comprobar*.
3. **La tabla del tablero**, tal cual.
4. **Lo encontrado y arreglado**, con PR y prueba.
5. **Lo mejorado**: antes, después y orden para repetirlo.
6. **Las puertas** de `PUERTAS.md` que cambian de color, con su prueba.
7. **Cuántos fallos quedan**, según la Parte 18, con su advertencia.
8. **Lo que no se ha comprobado**, y qué hace falta para hacerlo.
9. **Lo que haría la próxima sesión**, por orden.

Después: `docs/audit/AUDITORIA_TOTAL/REGISTRO.md` al día, una entrada en `EXECUTION_LEDGER.md`, los PR abiertos y sin fusionar, y su estado releído en GitHub.

---

## 22. Resumen para el operador

En el chat, en español llano y doce líneas como mucho:

```text
Lo más grave que he encontrado, y si está arreglado:
Lo que te conté en privado y sigue abierto (cuántos):
Mensajes:
Llamadas y videollamadas:
Private wallet y pagos:
Lo que ahora va mejor, con su número:
Lo que NO está comprobado:
Cuántos fallos calculo que quedan, y por qué puede ser más:
PR abiertos, por orden de fusión (y cuáles antes del 31 a las 18:00 UTC):
Decisiones que necesito de ti, con «sí» o «no»:
Diez minutos con dos teléfonos: Anexo C
Horas de trabajo y filas cerradas (de cuántas):
```

---

## 23. Lo que no se hace

- Fusionar, desplegar, cambiar variables o secretos, contratar servicios, mover dominios o cambiar reglas de GitHub.
- Lanzar carga, fuerza bruta o ataques contra `ledgerchat.org`, Railway, Fly, Cloudflare, los nodos de Aztec, ZKPassport o cualquier servicio de otros.
- Usar cuentas, mensajes, documentos o direcciones de personas reales.
- Hacer transacciones. En Aztec Alpha y en Ethereum hay valor real. Ni una de prueba, ni pequeña.
- Cambiar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta o los textos legales (OD-8).
- Leer, imprimir o guardar firmas, raíces, claves, códigos de invitación o ficheros `.env`.
- Debilitar un control para que algo pase o para que algo sea más cómodo.
- Saltar, borrar o suavizar una prueba. Una prueba que falla a veces es un fallo.
- Escribir el nombre del operador en documentos, código o commits.
- Subir el tablero a verde sin haber ejecutado la orden. `pendiente` es una respuesta correcta.

---

## Anexo A · El tablero

Guárdalo en `scripts/audit/tablero.mjs` con la orden de 2.1. Probado con Node 22. Es el mismo de la auditoría del motor: si ya está, no lo cambies.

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

## Anexo B · Órdenes que ya existen

Úsalas antes de escribir otras. Mira la cabecera de cada una: dice qué necesita.

| Para | Orden |
|---|---|
| Superficie de la API | `node scripts/audit/surface.mjs` |
| Permisos entre personas | `node scripts/audit/matriz-autorizacion.mjs` |
| Reglas propias de seguridad | `semgrep --config scripts/audit/semgrep/ledgerchat.yml` |
| Mensajes con cortes, tres dispositivos | `node scripts/xmtp/every-message.mjs 1000 11` |
| Dispositivo nuevo · dos ventanas · cortes al guardar | `scripts/xmtp/new-device.mjs` · `two-windows.mjs` · `cut-writes.mjs` |
| Una cuenta en varios dispositivos | `node scripts/ui/device-keys.mjs` |
| Dos personas se llaman | `node scripts/ui/calls-two-person.mjs`, con `MEASURE`, `WHAT` y `STORM` |
| Llamadas selladas en cada motor | `node scripts/calls/seal-engines.mjs` |
| Red estropeada a medida | `scripts/ui/slow-link.mjs` |
| Pagos entre dos sesiones | `node scripts/ui/payments-e2e.mjs <url> <carpeta>`, con `NEXT_PUBLIC_E2E_HARNESS=1` |
| Entrada con wallet y la fecha del 31 | `node scripts/ui/ethereum-access.mjs` |
| Lo que queda al cerrar sesión | `node scripts/ui/after-sign-out.mjs` |
| Tiempos al abrir | `node scripts/ui/opening.mjs` |
| Letra grande · textos que no caben · accesibilidad | `scripts/ui/large-text.mjs` · `text-fits.mjs` · `landmarks.mjs` |
| Peso de cada página | `node scripts/perf/bundle-budget.mjs --check` |
| Carga | `scripts/load-tests/` y `scripts/load/signalling.mjs` |
| Restaurar una copia | `bash scripts/ops/restore-drill.sh` |
| Lo publicado contra el repositorio | `node scripts/repro/check-site.mjs https://ledgerchat.org` (solo lectura) |
| Antes de cada PR | `PROTOCOLO_MAESTRO.md` §8.1 |

---

## Anexo C · Hoja para dos teléfonos

La hace el operador con otra persona. Quince minutos: un iPhone, un Android, uno con wifi y otro con datos. Nadie más puede cerrar esto.

```text
MENSAJES
[ ] A escribe a B con la app de B cerrada del todo. Suena. Segundos: __
[ ] A en modo avión escribe tres mensajes y lo quita. Llegan una vez y en orden.
[ ] Foto, nota de voz y fichero de 100 MB. Se abren los tres.

LLAMADAS
[ ] Voz, A con datos y B con wifi. De contestar a oírse, segundos: __
[ ] En la llamada, A apaga el wifi. ¿Se corta? Segundos sin voz: __
[ ] Pasar a vídeo desde la llamada. Se ven los dos.
[ ] Llega una llamada normal al móvil en mitad. ¿Vuelve el micrófono?
[ ] Colgar. La luz de la cámara y el punto del micrófono se apagan en los dos.
[ ] Tres llamadas seguidas. La tercera, igual que la primera.
[ ] «Ocultar mi dirección» encendido: la llamada conecta.
[ ] Detalles de la llamada: ¿pone que el dispositivo está confirmado? En cada móvil: __

CUENTA
[ ] Vincular un ordenador desde el teléfono. ¿Se entiende qué se autoriza?
[ ] Revocarlo desde el teléfono. Segundos hasta que el ordenador queda fuera: __

WALLET (sin mandar dinero)
[ ] Abrir la private wallet en cada móvil. Segundos: __
[ ] Cerrar la app a mitad y volver. El saldo y el historial están.

Modelos, versiones y capturas: __
```

---

## Anexo D · Plantillas y fuentes

**Hallazgo** (en el PR si está arreglado; en el chat del operador si es C o A y sigue abierto)

```text
ID de la fila · gravedad · fecha · commit
Qué puede pasar, en una frase que entienda cualquiera:
Quién puede hacerlo (Q1 a Q11) y qué necesita antes:
Cómo se repite:
Causa (fichero:línea):
Hermanos buscados, y dónde:
Arreglo, prueba en rojo y prueba en verde:
Quién lo releyó y qué intentó:
Qué queda sin cubrir:
```

**Mejora**

```text
ID · qué nota la persona, en una frase
Antes: <número>   Después: <número>   Orden para repetirlo:
Al quitar el cambio, vuelve a: <número>
Qué ha empeorado, si algo:
Capturas a 390 y 1440:
```

**Decisión para el operador**

```text
Pregunta que se contesta con «sí» o «no»:
Si dices que sí:            Si dices que no:
Lo que he medido hoy:
Lo que recomiendo, y por qué:
Hasta cuándo se puede esperar:
```

**Fuentes**, consultadas el 27 de diciembre de 2026. Vuelve a mirarlas antes de decidir.

- [Estado de la red de Aztec](https://aztec.network/network/status) · [avisos de Next.js](https://github.com/vercel/next.js/security/advisories)
- [RFC 9605, SFrame](https://www.rfc-editor.org/rfc/rfc9605.html) · [RFC 8827, seguridad de WebRTC](https://www.rfc-editor.org/rfc/rfc8827.html) · [RFC 8828, direcciones de red en WebRTC](https://www.rfc-editor.org/rfc/rfc8828.html)
- [Aviso de la Ethereum Foundation sobre BN254](https://blog.ethereum.org/2026/12/06/bn254-security-warning) · [cierre de la red de XMTP](https://blog.xmtp.org/self-hosted-xmtp/)
- [`/goal` en Claude Code](https://code.claude.com/docs/en/goal) · [límites de la nube](https://code.claude.com/docs/en/cloud-environments)
- En el repositorio: lo que lista 4.1.
