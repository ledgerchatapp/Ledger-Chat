# PROMPT 1 · Mensajes soberanos: el motor propio, sin XMTP y resistente a ordenadores cuánticos

> Cuenta 1. Versión 2 · 31-dic-2026 · escrito sobre `main` en `0f62099`.
> Pareja: `PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`, que lleva la Cuenta 2. La Parte 1 es igual en los dos.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> No sustituye a `PROMPT_MOTOR_PROPIO_2026-12-27.md`: termina lo que ese dejó abierto y añade lo que faltaba.

**Para arrancar, adjunta este archivo y pega esto:**

```text
Eres la Cuenta 1 de Ledger Chat: llevas los mensajes. Lee entero PROMPT_1_MENSAJES_SOBERANOS.md y ejecútalo en orden, del Bloque 0 al 8, sin esperarme entre tareas.
Permisos: crear ramas, subirlas y abrir PR. Puedes usar subagentes. No fusiones, no despliegues, no toques secretos ni variables de producción, no gastes dinero y no hagas transacciones.
No se negocia: primero la prueba que falla; nada cuenta sin una orden ejecutada y su salida guardada; un fallo crítico o alto sin arreglar me lo cuentas en este chat y no lo escribes en el repositorio, que es público.
Como mucho dos PR abiertos a la vez. Lo que solo puedo hacer yo, me lo pides una vez, junto y con los pasos exactos.
Al cerrar cada sesión, en diez líneas: qué filas han pasado a verde, con qué orden se repite, qué no está comprobado y qué necesitas de mí.
```

---

## 0. La misión, y qué significa «terminado»

El **1 de febrero de 2027** XMTP Labs apaga la red que hoy lleva todos los mensajes directos. El motor propio está escrito, desplegado y apagado. Esta cuenta termina cuando se cumplen las cinco a la vez:

1. Dos personas se escriben, con historial, grupos, comunidades, archivos, llamadas y varios dispositivos, sin un solo byte hacia XMTP.
2. Nadie ha perdido un mensaje en el cambio, o la app le ha dicho exactamente cuál y por qué.
3. Los 22 ataques de `docs/wire/ATAQUES.md` y los 12 nuevos de la Parte 5 se han ejecutado, y ninguno crítico o alto queda abierto.
4. Lo que se grabe hoy de un chat seguirá cerrado aunque mañana exista un ordenador cuántico, y se puede cambiar de cifrado sin romper los grupos.
5. `npm run check:no-xmtp`, que hoy está pedido y no existe, es obligatorio en la CI y está en verde.

**Orden de valor.** Un mensaje perdido pesa más que una función. Una fecha que no se mueve pesa más que una idea buena. Si dos filas compiten, va primero la que evita que alguien se quede sin chat el 1 de febrero.

---

## 1. Acuerdo entre las dos cuentas (igual en los dos prompts)

### 1.1 Quién es dueño de cada carpeta

| Cuenta 1 · Mensajes | Cuenta 2 · Todo lo demás |
|---|---|
| `engine/`, `infra/wire/`, `scripts/wire/`, `test/wire/`, `docs/wire/` | `relay/`, `selfhost/`, `scripts/selfhost/`, `infra/xmtp-backend/` |
| `lib/wire/`, `app/api/wire/`, `lib/transparency/` | `lib/calls/`, `app/api/calls/`, `lib/push/`, `app/api/push/`, `public/wake-sw.js` |
| `lib/xmtp/` menos `lib/xmtp/v8/` | `lib/xmtp/v8/`, `lib/storage/`, `app/api/chat/attachments/`, `app/api/gifs/` |
| `lib/crypto/pq-envelope/`, `lib/g8/signInKey.ts` | `lib/blockchain/`, `lib/rpc-router.ts`, `lib/chains.ts`, `lib/privacy/`, `lib/security/` |
| `packages/ledgerchat-agent/src/wire/`, `prisma/` | `middleware.ts`, `next.config.js`, `Dockerfile`, `package.json`, `package-lock.json` |
| `docs/protocol/WIRE_SPEC.md`, `.github/workflows/wire*.yml` | El resto de `docs/protocol/` y de `.github/workflows/`, `components/landing/` |

**Nadie es dueño, y se toca con pinzas:** `components/terminal/LedgerChatV2.tsx`, `components/chat/MessageBubble.tsx`, `EXECUTION_LEDGER.md`, `docs/audit/MARCADOR.md`. Un PR que los toque hace solo eso, cambia las líneas justas y se pone al día con `main` justo antes de subirlo. Los textos de la app van en un fichero nuevo de `lib/i18n/messages/<idioma>.d/`, nunca en el grande.

Si necesitas algo de la otra cuenta, no lo cambies tú: pídelo en tu cuaderno.

### 1.2 Cómo os habláis

Cada cuenta escribe **solo su cuaderno**, en su propia rama, y lee el de la otra al empezar y al cerrar. Funciona aunque nadie fusione nada.

```bash
git fetch origin
git show origin/claude/s2-cuaderno:docs/plan/soberania/CUENTA_2.md 2>/dev/null | tail -60
```

La Cuenta 1 usa `claude/s1-cuaderno` y `docs/plan/soberania/CUENTA_1.md`. La Cuenta 2, `claude/s2-cuaderno` y `docs/plan/soberania/CUENTA_2.md`. Cada entrada: fecha y hora UTC, fila, rama o PR, orden y resultado, y «pido» o «aviso» si toca a la otra.

### 1.3 Git

- Trabajo a medias: rama `wip/s1-*` o `wip/s2-*`. Terminado: `claude/s1-*` o `claude/s2-*`. GitHub ofrece un PR en cuanto ve una rama, y ya se han fusionado dos sin acabar (#1029 y #1034).
- Un PR hace una cosa, se puede fusionar solo y con su interruptor apagado no cambia nada. Si pasa de unas 600 líneas de código, divídelo.
- Espera a las comprobaciones obligatorias antes de decir que está listo. Tardan unos 7 minutos.
- **No se fusiona nada desde el 31-dic a las 18:00 UTC (20:00 en Bucarest) hasta comprobar la mañana del 1** (`docs/runbooks/acceso-1-enero-2027.md`). Trabaja en ramas mientras tanto y recuérdaselo al operador.
- **Hay más sesiones trabajando a la vez.** Antes de tocar un fichero que no es solo tuyo, mira qué PR hay abiertos y qué tocan. Dos sesiones que arreglan lo mismo por caminos distintos ya pasó el 28 de diciembre (#991).
- Si `main` no compila, arreglarlo va delante de todo. La cuenta que lo vea primero lo dice en su cuaderno antes de tocar.

### 1.4 Los cuatro niveles de dependencia

| Nivel | Si esa empresa desaparece esta noche |
|---|---|
| **N0** | No pasa nada. Ya no se usa |
| **N1** | El chat sigue entero. Se pierde un extra, y la app lo dice |
| **N2** | Se sustituye en menos de una hora, con un ensayo ya hecho y su registro |
| **N3** | No hay sustituto. Se declara en público, con lo que se rompe |

La meta de las dos cuentas: **para escribir, llamar y mandar archivos, ningún N3 salvo el dispositivo, su sistema, su navegador y la conexión a internet.**

### 1.5 El tablero

Guarda antes este archivo en `docs/plan/soberania/`, en la rama de tu cuaderno.

```bash
TABLERO_HORAS=1 node scripts/audit/tablero.mjs iniciar soberania-1 docs/plan/soberania/PROMPT_1_MENSAJES_SOBERANOS.md
TABLERO_HORAS=1 node scripts/audit/tablero.mjs latido  soberania-1 "qué estoy haciendo"     # cada 20 minutos
TABLERO_HORAS=1 node scripts/audit/tablero.mjs marca   soberania-1 A1-01 probado --prueba "orden" --salida ruta --control "cómo la hice fallar" --segunda "quién la releyó"
TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver     soberania-1
```

La Cuenta 2 usa `soberania-2`. La última columna de cada tabla es la gravedad si la fila sale mal: **C** crítica, **A** alta, **M** media, **B** baja.

---

## 2. Lo que ya se sabe (31-dic-2026)

Marcas: **[nube]** ejecutado hoy en una nube de Claude, que puede no ser igual a la tuya: compruébalo · **[repo]** leído en `main` · **[sin verificar]**.

| Dato | Marca |
|---|---|
| El motor compila con `RUSTUP_TOOLCHAIN=stable-x86_64-unknown-linux-gnu` (Rust 1.100.1) en 3 min 41 s, y pasan 49 pruebas de `wire-core`, `wire-policy`, `wire-types` y `wire-sim` | [nube] |
| Esa nube **no** llega a `static.rust-lang.org`: no hay Rust 1.97.1, que es el del repositorio, ni WebAssembly. Lo que se compile para el navegador va en GitHub Actions, o el operador permite ese dominio | [nube] |
| Hay PostgreSQL 16 en `/usr/lib/postgresql/16/bin`, Node 22 y 2 núcleos | [nube] |
| De los 22 ataques, 16 aguantan. A medias: W3, W7, W19. Sin probar con el motor: W16, W17, W22 | [repo] `docs/wire/ATAQUES.md` |
| El servidor está en `wss://ledgerchat-wire.fly.dev/` desde el 28-dic. El código ha cambiado después | [repo] `docs/audit/N1.md` |
| Todos los grupos del motor usan `MLS_128_MLKEM768X25519_AES256GCM_SHA384_Ed25519`. Las firmas **no** son poscuánticas | [repo] `docs/protocol/WIRE_SPEC.md` §1 |
| El cambio de cifrado (`ReInit`) está ensayado con la librería y **no** construido en el motor. La especificación exige probarlo antes de mover a nadie | [repo] `docs/protocol/WIRE_SPEC.md` §10 |
| «Escribiendo», presencia y señales de llamada no tienen aún su clave aparte. Con la clave de los mensajes, perder 1.001 seguidas deja mudo el chat | [repo] `docs/wire/STATUS.md` |
| Lo recibido en la red antigua sin abrir la app antes del paso no llega nunca | [repo] `docs/wire/DIA_DEL_PASO.md` paso 6 |
| Una cartera que es un contrato (ERC-1271) no puede entrar | [repo] `docs/protocol/WIRE_SPEC.md` §3 |
| Nadie de fuera ha leído el cifrado y ningún móvil real consta con el motor | [repo] |

Comprueba cada una antes de apoyarte en ella. `main` cambia varias veces al día: si un dato ya no es verdad, corrígelo aquí en tu primer PR y sigue.

---

## 3. Cómo se trabaja

**Tres voces por cada fila C o A.** No las hace la misma cabeza.
1. **Quien construye** escribe la prueba que falla, después el cambio.
2. **Quien ataca** es un subagente nuevo. Recibe la especificación y el diff, nunca tu razonamiento, y tiene que romperlo o explicar tres caminos que intentó.
3. **Quien juzga** quita la protección a mano (`engine/mutants.py` o un sabotaje escrito para eso) y comprueba que alguna prueba se pone en rojo. Si ninguna cae, la prueba no vale.

**Antes de medir, escribe tu predicción** con su seguridad (50, 70 o 90 %). Al final cuenta cuántas acertaste.

**Ante un resultado raro, tres explicaciones** y la prueba barata que las separa. No arregles la primera que encaje.

**Los ceros llevan margen.** Cero fallos en N intentos quiere decir, al 95 %, menos de 3/N.

**Un doble escrito por quien escribe el código está de acuerdo con el código.** Prueba contra el servidor real, PostgreSQL real y navegadores reales siempre que se pueda.

**En qué se gastan los tokens.** En leer el código exacto, en atacar y en cerrar. No en informes: un solo documento nuevo, el cuaderno. Lo que sea repetir millones de veces lo hace la CPU en Actions, no el modelo.

**Para y pregunta** si algo toca dinero, claves, la derivación de cuentas o un texto legal, o si una prueba solo pasa cuando la debilitas.

---

## 4. Los bloques

## Bloque 0 · Arranque

| # | Qué hay que saber o dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A0-01 | Qué ha cambiado desde `0f62099` y qué datos de la Parte 2 ya no valen | `git log --oneline 0f62099..origin/main` y una línea por dato corregido | M |
| A0-02 | Qué puede hacer esta sesión: subir una rama, abrir un PR, lanzar un flujo de Actions. Si `gh pr create` no va, `gh api repos/ledgerchatapp/Ledger-Chat/pulls`; si no puedes subir nada, entrega parches con `git format-patch` y dilo el primer día | Una rama `wip/s1-prueba` creada y borrada | A |
| A0-03 | El motor, en verde antes de tocar nada | Las 49 pruebas y 2.000 mundos del simulador con una semilla nueva | A |
| A0-04 | «Message engine» lleva tres verdes seguidos en `main`. Si no, eso es lo primero | Las tres últimas ejecuciones de `wire.yml` | C |
| A0-05 | Las decisiones de la Parte 7, preguntadas una sola vez y juntas. Mientras no haya respuesta, se trabaja con la recomendada | Un mensaje al operador y su respuesta copiada en el cuaderno | A |

## Bloque 1 · Que nadie pierda un mensaje el día del paso

Es el bloque que más importa. Diseño en 6.1.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A1-01 | **La última recogida.** Con el motor encendido, la app abre una vez el SDK antiguo, solo para recibir, trae lo que falte, lo importa y lo cierra | Una persona recibe 200 mensajes con la app cerrada, se hace el paso, abre y están los 200, una vez y en orden. Sin el cambio salen 0 | C |
| A1-02 | Quien siga con una pestaña antigua abierta escribe todavía en la red vieja. Esos mensajes también llegan, y a su autor se le pide recargar | Dos navegadores, uno sin actualizar durante el paso | C |
| A1-03 | Importar dos veces, con cortes en cualquier punto, no repite ni pierde | 50 cortes al azar sobre una base de 20.000 mensajes: mismo resultado, mensaje a mensaje | C |
| A1-04 | **Volver atrás no borra lo escrito en la red nueva.** Se queda guardado y a la vista, con una frase clara | Pasar, escribir, volver y pasar otra vez: todo está | C |
| A1-05 | Carteras que son un contrato: contarlas sin identificar a nadie y darles una puerta (cuenta con llave de acceso unida por `lib/same-person`) o un aviso antes del paso | Una cartera ERC-1271 de prueba no se queda en una pantalla muda | A |
| A1-06 | Aviso dentro de la app una semana antes: qué cambia, cuándo y qué hacer. En los cinco idiomas, sin tecnicismos | Capturas en móvil y ordenador, y una prueba de que sale solo a quien toca | A |
| A1-07 | **Todas las cosas que hace el chat, sobre el motor:** privados, grupos, comunidad privada, archivos, notas de voz, respuestas, reacciones, borrar, temporales, bloquear, varios dispositivos, llamadas, tarjeta de pago con G7, avisos y agente | Una tabla con una prueba por celda, en Chromium, Firefox y WebKit. Lo que falle se dice; no se quita de la tabla | C |
| A1-08 | El ensayo entero, sin manos: tres personas con historial, un chat y una comunidad pasan, escriben, vuelven atrás y pasan otra vez | Un flujo de Actions que se lanza con un botón y deja la cuenta de mensajes antes y después | C |

## Bloque 2 · Los seis ataques abiertos

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A2-01 | **W16.** Lista completa de mensajes de control (`__…__`, `hl.*`), sacada del código y no de memoria. Cada uno, enviado por quien no debe | Ninguno tiene efecto y nunca se ve JSON en pantalla. Un test falla si aparece un tipo nuevo sin su fila | C |
| A2-02 | **W17.** Una prueba G7 de otra persona, otra red, otro destinatario u otra época del grupo | Rechazada en los cuatro casos y sin enseñar una dirección de pago | C |
| A2-03 | **W3.** El registro público de cuentas (6.2) | Un servidor que calla una baja a una persona y a otra no, queda descubierto por los dos dispositivos. Con el registro apagado, el ataque gana | C |
| A2-04 | **W7.** Distinguir el silencio del servidor del silencio de la otra persona (6.3) | El servidor tira todo desde un punto: el dispositivo lo dice en menos de un minuto con la otra persona conectada | A |
| A2-05 | **W22.** Tirar la web entera con gente dentro | Horas que aguantan las sesiones, medidas. Nadie pierde un mensaje al volver | A |
| A2-06 | **W19.** Lo que se deduce de tiempos y tamaños, con un atacante escrito | Su porcentaje de acierto, con el caso en que tiene que ganar. No se dice que esté tapado | M |

## Bloque 3 · Señales que no gastan claves

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A3-01 | «Escribiendo» y las señales de llamada, cerradas con una clave que sale de la época (RFC 9420 §8.5), número al azar y firma del dispositivo. El servidor las pasa y no las guarda | Cien mil señales perdidas y el siguiente mensaje se abre | C |
| A3-02 | Una señal repetida, vieja, de alguien expulsado o de otra época no hace nada | Cinco pruebas, una por caso | A |
| A3-03 | Una llamada suena y se corta igual que hoy con el motor encendido | `scripts/ui/calls-two-person.mjs` sobre el motor, 60 llamadas | A |
| A3-04 | Alguien del grupo puede fingir que otro escribe, si solo se usa la clave del grupo. Con la firma del dispositivo, no | La suplantación falla. `WIRE_SPEC.md` lo dice | M |

## Bloque 4 · Resistencia cuántica

La amenaza de hoy es **grabar ahora y abrir después**. Las firmas falsas solo importan el día que exista la máquina. Ese orden manda. Diseño en 6.4.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A4-01 | Ningún grupo sin ML-KEM, y ninguna manera de bajarlo a uno clásico | Un grupo clásico, una invitación clásica y un servidor que «no entiende» el híbrido: rechazados los tres | C |
| A4-02 | El secreto aguanta si cae una de las dos mitades | Con X25519 o con ML-KEM en manos del atacante, el texto no se abre. Con las dos, sí: es el control | A |
| A4-03 | **Cambiar de cifrado sin romper nada (`ReInit`),** construido en el motor y dentro del simulador como ley 14 | 5.000 mundos con cambios de suite a mitad, muertes del programa y copias viejas del servidor: cero perdidos, y el grupo viejo se para | C |
| A4-04 | La conexión `wss` negocia `X25519MLKEM768`. Si el proxy del proveedor no lo hace, el servidor termina él mismo el TLS | `openssl s_client -groups X25519MLKEM768` y la salida guardada, contra el servidor real | A |
| A4-05 | Declaraciones de dispositivo versión 2, con doble firma: la de hoy y ML-DSA-65. Escrita, probada y **apagada** | Una sola firma válida no basta. Quien no tenga la clave nueva sigue como hoy | A |
| A4-06 | Las dos implementaciones de ML-KEM coinciden entre sí y con los vectores del NIST, en cada cambio | Un bit cambiado en una de ellas pone la CI en rojo | A |
| A4-07 | Elegir proveedor (`libcrux` o `rustcrypto`) **antes** de que alguien guarde datos: pasar de uno a otro con datos no está probado. Si se elige tarde, se prueba el cambio | La decisión del operador o la prueba del cambio | A |
| A4-08 | Un vigilante mensual del borrador `draft-ietf-mls-pq-ciphersuites`: avisa si cambia un número o si pasa a RFC | Un flujo programado que falla con un borrador inventado | B |

## Bloque 5 · Que lo rompa otro

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A5-01 | Los doce ataques nuevos de la Parte 5, ejecutados | Una fila por ataque en `ATAQUES.md`, con su prueba y su control | C |
| A5-02 | Cada protección quitada de una en una hace caer una prueba | `engine/mutants.py`, con las protecciones de estos bloques añadidas | A |
| A5-03 | Un millón de mensajes simulados y 50.000 mundos | En Actions, por la noche, con las semillas guardadas | A |
| A5-04 | Entradas al azar contra todos los lectores de bytes y contra la puerta del servidor | Una hora por lector sin caída, sin memoria que crezca y sin espera infinita | A |
| A5-05 | Modelo formal de la cadena de dispositivos y de la entrada con invitación, en Tamarin o ProVerif | Encuentra el ataque si se quita una comprobación, y no lo encuentra con ella | M |
| A5-06 | El paquete para quien lea el cifrado: qué leer, en qué orden, con qué huellas, las trece leyes, los límites y las cinco preguntas que más nos preocupan. Ocho páginas como mucho | Un subagente sin contexto compila, repite tres pruebas y explica el protocolo solo con ese paquete | A |

## Bloque 6 · El paso

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A6-01 | La tabla del 15 de enero de `DIA_DEL_PASO.md`, contestada con pruebas y no con frases | Cada «sí» con su orden y su salida. Con un «no» en una fila crítica, se recomienda no pasar | C |
| A6-02 | Una copia real de la base del motor, restaurada | `infra/wire/restore-drill.sh`, y los dispositivos se ponen al día solos | C |
| A6-03 | El guion del día, minuto a minuto, con las órdenes exactas, los números que obligan a volver atrás y quién los mira | Un ensayo en la copia de prueba siguiendo solo el guion | A |
| A6-04 | Alarmas propias: conectados, rechazados, ocupados, envíos que fallan, historial que no llega | Cada una se dispara a propósito y llega al teléfono del operador (con la Cuenta 2, B5-04) | A |

## Bloque 7 · Sin XMTP para siempre

Empieza 14 días después del paso y sin incidentes. Antes, no.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A7-01 | Fuera `lib/xmtp`, `scripts/xmtp`, los cuatro paquetes de XMTP, los interruptores, las rutas y sus flujos. La Cuenta 2 quita `infra/xmtp-backend` y los paquetes | `npm run check:no-xmtp` obligatorio. Un `import` puesto a propósito lo pone en rojo | C |
| A7-02 | El lector del historial antiguo vive en `lib/wire/import/` y no necesita ningún paquete de XMTP | Abre una base real del SDK 5.2 con esos paquetes desinstalados | A |
| A7-03 | Los 118 textos de la documentación que nombran a XMTP. Los legales, solo como propuesta (OD-8) | `npm run check:copy` | M |

## Bloque 8 · Que tampoco importe el proveedor

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| A8-01 | Dos servidores en dos empresas, uno activo y otro que sigue sus pasos, con un número de mandato para que nunca manden los dos (6.5) | Se mata el primero con 1.000 dispositivos hablando: vuelven en menos de un minuto y ningún mensaje se pierde | C |
| A8-02 | La app conoce al servidor por su clave y no por su dirección, y tiene una lista firmada de direcciones | Un servidor falso en la dirección buena no pasa de la puerta. Uno bueno en otra dirección, sí | A |
| A8-03 | Vectores de conformidad publicados: con ellos, otra persona puede escribir un cliente | Un subagente escribe un lector mínimo solo con la especificación y los vectores | M |
| A8-04 | Especificación de cómo hablarían dos servidores de dueños distintos. Solo el documento y el simulador | `docs/protocol/WIRE_FEDERATION.md`, atacado por quien no lo escribió | M |
| A8-05 | Wire 2: el servidor ordena y no sabe a quién. Solo especificación y simulador, según `PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md` 4.7 | Las mismas trece leyes en verde, y cuánto acierta el atacante de A2-06 antes y después | M |

---

## 5. Los doce ataques nuevos

| # | Ataque | Qué tiene que pasar |
|---|---|---|
| W23 | Bajar un grupo a un cifrado clásico, en la entrada, en la invitación o en el `ReInit` | Rechazado, y se dice |
| W24 | Durante la última recogida, alguien manda por la red vieja mensajes con fecha falsa, enormes, o que fingen ser historial del motor | Entran como lo que son, de quien los mandó, o no entran |
| W25 | El servidor enseña una cabeza del registro de cuentas a cada persona | Lo descubre el primer chat entre las dos |
| W26 | Inundar de señales efímeras | Se corta a quien inunda. Los mensajes no se enteran |
| W27 | Repetir un latido viejo para tapar mensajes callados | El latido lleva época y número: no cuela |
| W28 | **Dos servidores activos a la vez** tras un corte entre ellos | Gana el del mandato mayor. El otro deja de aceptar. Un grupo no se parte |
| W29 | Poner al mando un servidor que iba un minuto por detrás | Los dispositivos lo notan y vuelven a enviar, como con una copia vieja |
| W30 | Una app de hace un mes habla con un servidor de hoy, y al revés | Funciona o lo dice. Nunca calla |
| W31 | Una declaración versión 2 con una sola firma buena | Rechazada |
| W32 | La web sirve a una persona concreta un motor distinto | La huella publicada no coincide, y hay un modo de comprobarlo desde fuera de nuestra web |
| W33 | Un dispositivo robado, retirado y sin red durante un mes vuelve | Lee lo que ya tenía y nada más |
| W34 | Llenar el disco del móvil, o quitar la batería, en mitad de la importación y del cambio de cifrado | Sigue por donde iba |

---

## 6. Decisiones de diseño

### 6.1 La última recogida
- Va en un trozo de la app que solo se descarga si este navegador tiene una base antigua. Desde el **1 de febrero a las 00:00 UTC** no se intenta: la fecha está en el código, con su prueba.
- **Solo recibe.** No envía, no acepta grupos nuevos y **no registra un dispositivo nuevo**: si el navegador no tiene ya uno en XMTP, no hay nada que recoger. Comprueba en los tipos reales del SDK 5.2 cómo impedir el registro. Un error aquí gasta uno de los diez huecos de la persona.
- Orden: bloqueo de pestaña → abrir la base vieja → sincronizar con tope de tiempo → cerrar → importar. El importador ya es repetible: recoger otra vez no duplica.
- Se repite al abrir la app, como mucho cada seis horas, hasta el 1 de febrero. Así llegan los mensajes de quien siguió en la versión vieja (A1-02).
- Si falla, la app enseña una línea: «Puede faltar algo escrito antes del cambio», con un botón para reintentar. Se cuenta cuántas veces falla, sin decir de quién.

### 6.2 El registro de cuentas
- La misma idea que `docs/security/NAME_TRANSPARENCY.md`, y su mismo código si se puede: un registro que solo crece (RFC 9162) y un mapa de cuenta a la última declaración de su cadena.
- El dispositivo comprueba la prueba antes de fiarse de una lista de dispositivos. Dos personas que se hablan comparan cabezas dentro del chat, sin que se vea.
- Cada dispositivo mira una vez al día su propia cadena y avisa si hay algo que él no hizo.
- La cabeza se publica también fuera de nuestro control, en dos sitios de dueños distintos. Sin eso, dos personas que no se conocen no tienen con qué comparar.
- Una baja no depende del registro: quien retira un dispositivo se lo dice él mismo a sus grupos.

### 6.3 El latido
- Con la app abierta, cada dispositivo manda dentro del grupo, por la vía efímera, su último número y la última entrada del registro que ha visto, firmado.
- Quien lo recibe compara. Si la otra persona dice 57 y aquí hay 52, el servidor calla cinco: se piden, y si no llegan, se dice.
- Si el servidor calla también los latidos, la app no puede saber más, y no finge: «Sin noticias desde las 10:40».

### 6.4 Lo cuántico, sin inventar nada
- Ningún cifrado propio y ningún cambio a OpenMLS. Se combinan piezas publicadas, y nunca va sola la nueva: siempre junto a la clásica.
- Las claves ML-DSA salen del mismo secreto de la llave de acceso, con otra etiqueta, como dice el ADR 009. **No se toca ninguna derivación existente.**
- La firma de cada mensaje sigue siendo Ed25519 hasta que el borrador del IETF cierre su suite con ML-DSA. Entonces se cambia con el `ReInit` de A4-03. Decir otra cosa antes sería falso.
- Dilo así en público: «protegido frente a quien grabe hoy para abrirlo mañana». Nunca «a prueba de ordenadores cuánticos».

### 6.5 Dos servidores, un mandato
- El motor ya sabe volver de una copia vieja sin perder mensajes (ley 12). La conmutación es ese mismo caso, con segundos de retraso en vez de horas. Se construye sobre eso.
- Cada servidor saluda con su **mandato**, un número que solo sube y que va firmado. Un dispositivo que ha visto el 8 no vuelve a hablar con el 7.
- Quien pierde el mandato cierra la puerta por sí mismo si no lo renueva en 30 segundos. Mejor un minuto sin servicio que dos órdenes distintos en un grupo.
- Crear el segundo servidor cuesta dinero: lo aprueba el operador. Hasta entonces, se prueba en Actions con dos PostgreSQL.

---

## 7. Lo que solo decide el operador

| | Pregunta | Recomendación |
|---|---|---|
| D1 | La copia de prueba tiene que estar en marcha el **8 de enero**. ¿Quién la crea en Railway y qué día? | Tú, el 2 de enero, con `docs/wire/COPIA_DE_PRUEBA.md` delante. Son unos 20 minutos |
| D2 | ¿Hay plan B hasta el 15 de enero? | Sí, y lo lleva la Cuenta 2 (su Bloque 1) |
| D3 | ¿Quién lee el cifrado desde fuera, y cuándo? | Pedir precio y fecha esta semana con el paquete de A5-06. Si no llega antes del paso, la app lo dice |
| D4 | `libcrux` o `rustcrypto` | `libcrux`, comprobando antes que no tiene avisos abiertos |
| D5 | Si tu nube no llega a `static.rust-lang.org`, ¿se permite en la red de esta cuenta? | Sí: evita esperar a la CI para cada prueba en el navegador |
| D6 | ¿Un segundo servidor en otra empresa? | Sí, pero después del 1 de febrero |

---

## 8. Calendario

| Fecha | Puerta | Si no se cumple |
|---|---|---|
| 1-ene, mañana | Comprobada la entrada. Se vuelve a fusionar | |
| 5-ene | Bloque 1 escrito. A2-01 y A2-02 en verde | Se para el Bloque 4, menos A4-01 y A4-03 |
| **8-ene** | Copia de prueba en marcha y usándose cada día | No habrá una semana de prueba antes del 15. Se dice ese día |
| 12-ene | Aviso dentro de la app. Bloques 2 y 3 en verde | Se recorta lo que no sea crítico |
| **15-ene** | A6-01 contestada | Plan B, o se retrasa con tope el 26 |
| 19-ene | El paso | Último día posible: 26 |
| 1-feb | XMTP Labs cierra. No hay vuelta atrás | |
| 14 días después del paso | Bloque 7 | Con un incidente abierto, se espera |
| Febrero y marzo | Bloque 8 | |

---

## 9. Lo que no se hace, y lo que no se escribe

**No se hace:** fusionar, desplegar, tocar secretos o crear servicios de pago. Tampoco tocar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas ni `CUSDC_GATES`. No se enciende `NEXT_PUBLIC_WIRE` en producción, no se borra ni se reescribe la base antigua de nadie, y no se salta ni se debilita una prueba. **No hay funciones nuevas hasta el 1 de febrero.**

**No se escribe,** ni en la app, ni en GitHub, ni en X: «auditado», «imposible de hackear», «no depende de nadie», «descentralizado», «cuántico» a secas o «el más seguro del mundo».

---

## 10. La entrega

Cuando no queden filas C ni A pendientes:

1. `TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver soberania-1`, con su salida a la vista.
2. Un subagente sin contexto intenta tumbar tus tres afirmaciones más importantes. Su respuesta va entera.
3. Una tabla: qué era verdad el 31 de diciembre, qué es verdad ahora y con qué orden se repite.
4. Lo que **no** está comprobado, primero lo que más daño haría.
5. Cuántas de tus predicciones acertaste, por grupo.
