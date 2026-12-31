# PROMPT 2 · Infraestructura soberana: que Ledger Chat siga en pie aunque desaparezca cualquier empresa

> **Sustituido el 31 de diciembre de 2026 por `PROMPT_2_UNIFICADO.md`,** que tiene todas estas filas con el mismo número y 39 más. Este se queda porque otros documentos lo citan.

> Cuenta 2. Versión 2 · 31-dic-2026 · escrito sobre `main` en `0f62099`.
> Pareja: `PROMPT_1_MENSAJES_SOBERANOS.md`, que lleva la Cuenta 1. La Parte 1 es igual en los dos.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> Continúa `selfhost/` y las fases P1 y P4 de `PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md`. No las repite.

**Para arrancar, adjunta este archivo y pega esto:**

```text
Eres la Cuenta 2 de Ledger Chat: llevas todo lo que no es el motor de mensajes. Lee entero PROMPT_2_INFRAESTRUCTURA_SOBERANA.md y ejecútalo en orden, del Bloque 0 al 10, sin esperarme entre tareas.
El repositorio es github.com/ledgerchatapp/Ledger-Chat. Otra cuenta de Claude trabaja a la vez en los mensajes: respeta el reparto de carpetas de la Parte 1 y lee su cuaderno al empezar y al cerrar.
Permisos: crear ramas, subirlas y abrir PR. Puedes usar subagentes. No fusiones, no despliegues, no toques secretos ni variables de producción, no gastes dinero y no hagas transacciones.
No se negocia: primero la prueba que falla; nada cuenta sin una orden ejecutada y su salida guardada; un fallo crítico o alto sin arreglar me lo cuentas en este chat y no lo escribes en el repositorio, que es público.
Como mucho dos PR abiertos a la vez. Lo que solo puedo hacer yo, me lo pides una vez, junto y con los pasos exactos.
Al cerrar cada sesión, en diez líneas: qué dependencias han bajado de nivel, con qué orden se repite, qué no está comprobado y qué necesitas de mí.
```

---

## 0. La misión, y qué significa «terminado»

«No depender de nadie» no se puede afirmar: un móvil tiene fabricante y una web tiene navegador. Lo que sí se puede es **probar que cada empresa sobra**. Esta cuenta termina cuando se cumplen las cinco a la vez:

1. **El día sin nadie.** En una red cerrada, sin salida a internet, el Ledger Chat entero funciona: dos personas crean cuenta, se escriben, se mandan un archivo, se llaman, y cuatro hacen una llamada de grupo. Peticiones hacia fuera: **cero**.
2. **La mudanza.** Desde una copia cifrada, todo vuelve en una máquina vacía de otra empresa en menos de una hora, con el reloj en marcha y sin improvisar.
3. **La puerta cerrada.** El navegador solo puede hablar con una lista corta de direcciones, y la lista está en un archivo que vigila una prueba.
4. Llamadas, archivos y copias llevan protección híbrida frente a quien grabe hoy para abrirlo mañana, también en Safari y Firefox.
5. Cada dependencia que quede tiene su nivel, su sustituto y la fecha en que se ensayó.

**Orden de valor.** Hasta el 15 de enero, la red de seguridad del Bloque 1 va delante. Después, lo que puede dejar el chat parado. Lo último, los extras.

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
TABLERO_HORAS=1 node scripts/audit/tablero.mjs iniciar soberania-2 docs/plan/soberania/PROMPT_2_INFRAESTRUCTURA_SOBERANA.md
TABLERO_HORAS=1 node scripts/audit/tablero.mjs latido  soberania-2 "qué estoy haciendo"     # cada 20 minutos
TABLERO_HORAS=1 node scripts/audit/tablero.mjs marca   soberania-2 B1-01 probado --prueba "orden" --salida ruta --control "cómo la hice fallar" --segunda "quién la releyó"
TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver     soberania-2
```

La Cuenta 1 usa `soberania-1`. La última columna de cada tabla es la gravedad si la fila sale mal: **C** crítica, **A** alta, **M** media, **B** baja.

---

## 2. Lo que ya se sabe (31-dic-2026)

Leído en `main` en `0f62099`. Compruébalo antes de apoyarte en ello.

### 2.1 Las dependencias, una a una

| De quién | Para qué | Dónde se ve | Hoy | Meta |
|---|---|---|---|---|
| XMTP Labs | Red de los mensajes | `lib/xmtp/client.ts` | **N3, cierra el 1-feb** | N0 (Cuenta 1) |
| PeerJS, nube pública | Señal de llamadas, si falta `NEXT_PUBLIC_PEERJS_HOST` | `lib/calls/media.ts` | N2 | N0 |
| Google y Cloudflare | STUN cuando no hay TURN propio | `FALLBACK_ICE` en `lib/calls/media.ts` | N1 | N0 |
| Cloudflare | TURN | `app/api/calls/ice/route.ts` | N2 | N2, ensayado |
| Cloudflare | Llamadas de grupo (SFU) | `lib/calls/sfu/server.ts` | N1 | N0 |
| Cloudflare | Archivos (R2) | `lib/storage/r2.ts` | N2 sin ensayar | N2 en una hora |
| Cloudflare | Borde, DNS, TLS | | N3 sin medir | N2 |
| Railway | La app, Postgres, Redis | `railway.toml` | N3 sin medir | N2 en una hora |
| fly.io | Servidor del motor | `infra/wire/fly.toml` | N3 sin medir | N2 (con la Cuenta 1) |
| GitHub | Código, CI, imágenes | `.github/workflows/` | N3 sin medir | N2 |
| npm, crates.io, Docker Hub | Construir la app | `package-lock.json`, `engine/Cargo.lock` | N3 sin medir | N2 |
| Let's Encrypt | Certificados | `selfhost/door` | N2 | N2 |
| Resend | Correo y alarma del operador | `lib/email.ts`, `lib/ops/watch.ts` | N1 | N1 |
| GIPHY | GIF | `app/api/gifs/route.ts` | N1 | N1, apagado de serie |
| OpenStreetMap | Mapa dentro del mensaje | `components/chat/MessageBubble.tsx` | N1 | N0 dentro del chat |
| DuckDuckGo | Iconos de «How it works» | `components/landing/site/SiteLanding.tsx` | N1 | N0 |
| Reown / WalletConnect | Entrar con wallet | `lib/privacy/wallet-library.ts` | N1 | N1, y nunca al abrir el chat |
| Nodos públicos de Ethereum y otras cadenas | Consultas | `lib/blockchain/`, `lib/chains.ts`, `lib/rpc-router.ts` | N2 | N2, y fuera las que no se usan |
| Aztec, Ethereum y el emisor de cUSDC | Pagos privados | `lib/aztec/` | N3 | **N3, declarado.** El chat no lo nota |
| ZKPassport | Sello de persona verificada | `docs/PERSONHOOD.md` | N3 para el sello | N3 o ADR 008. El chat no lo nota |
| Anthropic | Ledger Chat Agent | `packages/ledgerchat-agent/` | N1 | N1 |
| Google, Apple, Mozilla | Despertar un móvil con la app cerrada | `docs/protocol/WAKE_SPEC.md` | N3 | Android: N1. **iPhone: N3, declarado** |
| Google Play y App Store | Repartir la app | `android/` | N1 | N1: la web instalable sirve igual |
| El dominio | Las llaves de acceso pertenecen a `ledgerchat.org` | `docs/security/DOMAINS.md` | N3 | **N3, protegido** |
| **El operador** | Es una sola persona | `docs/runbooks/continuidad.md` | N3 | N2 |

Las tres filas que más miedo dan no son de criptografía: el dominio, una sola persona con todas las llaves, y los secretos sin copia fuera de Railway (`docs/runbooks/backup.md`).

### 2.2 Lo que ya está hecho y se aprovecha

| Pieza | Estado |
|---|---|
| `selfhost/`: todo Ledger Chat en una máquina con una orden, en tres tipos de red. El modo `lan` no necesita internet | Hecho hoy, probado en GitHub en amd64 y arm64. Nunca en una máquina alquilada ni con un móvil |
| `sfuApp` ya acepta otra dirección (`base`), y `scripts/calls/sfu-lab.mjs` es un servidor que habla como el de Cloudflare | **Un SFU propio que hable esas cinco órdenes no obliga a cambiar el navegador** |
| Relay propio en `relay/`: señal, coturn, avisos | En marcha en `relay.ledgerchat.org` |
| Llamadas de dos con segunda capa: X25519, P-256 y ML-KEM-768 | Chrome, Edge y Android. **Safari y Firefox, no.** Las de grupo ya usan `RTCRtpScriptTransform`, que los tres motores tienen |
| Archivos cifrados en el navegador con AES-256 antes de subirlos | En producción |
| Inventario poscuántico, capa por capa | `lib/security/post-quantum.ts`, del 26-dic |
| La política del navegador permite hablar con cualquier dirección: `connect-src 'self' https: wss:` | `middleware.ts`. Es el agujero que tapa todos los demás |

---

## 3. Cómo se trabaja

**Tres voces por cada fila C o A.** No las hace la misma cabeza.
1. **Quien construye** escribe la prueba que falla, después el cambio.
2. **Quien ataca** es un subagente nuevo. Recibe el diseño y el diff, nunca tu razonamiento, y tiene que romperlo o explicar tres caminos que intentó.
3. **Quien juzga** quita la protección a mano (`scripts/audit/sabotajes.py` o un sabotaje escrito para eso) y comprueba que alguna prueba se pone en rojo. Si ninguna cae, la prueba no vale.

**Antes de medir, escribe tu predicción** con su seguridad (50, 70 o 90 %). Al final cuenta cuántas acertaste.

**Ante un resultado raro, tres explicaciones** y la prueba barata que las separa. No arregles la primera que encaje.

**Los ceros llevan margen.** Cero fallos en N intentos quiere decir, al 95 %, menos de 3/N.

**Un doble escrito por quien escribe el código está de acuerdo con el código.** Prueba contra el servidor real, PostgreSQL real y navegadores reales siempre que se pueda.

**En qué se gastan los tokens.** En leer el código exacto, en atacar y en cerrar. No en informes: un solo documento nuevo, el cuaderno. Lo que sea repetir millones de veces lo hace la CPU en Actions, no el modelo.

**Para y pregunta** si algo toca dinero, claves, la derivación de cuentas o un texto legal, o si una prueba solo pasa cuando la debilitas.

---

## 4. Los bloques

## Bloque 0 · Arranque e inventario

| # | Qué hay que saber o dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B0-01 | Qué hay en esta máquina: Node 22, Docker, PostgreSQL, un navegador, permiso para subir ramas y lanzar Actions. Lo que falte se hace en Actions y se dice el primer día | Una rama `wip/s2-prueba` creada y borrada, y la lista de lo que hay | A |
| B0-02 | Qué ha cambiado desde `0f62099` y qué filas de 2.1 ya no son verdad | `git log --oneline 0f62099..origin/main` | M |
| B0-03 | `scripts/soberania/dependencias.mjs`: saca la lista del código (dominios, paquetes, variables, servicios) y escribe `docs/plan/soberania/DEPENDENCIAS.md`. A mano solo se pone el nivel | Se añade un dominio inventado y la prueba se pone en rojo | A |
| B0-04 | **El día sin nadie, en rojo.** Un flujo que levanta `selfhost` en modo `lan`, en una red de Docker sin salida, y apunta cada intento de salir | La primera tabla de intentos, con quién, desde dónde y para qué. Este flujo es el marcador de toda la cuenta | C |
| B0-05 | Las decisiones de la Parte 7, preguntadas una vez y juntas | Un mensaje y su respuesta copiada en el cuaderno | A |

## Bloque 1 · La red de seguridad, hasta el 15 de enero

Si el motor propio no pasa su puerta, hace falta un puente para que nadie se quede sin chat el 1 de febrero: el servidor de XMTP que ya está en fly.io, con el SDK 8. **Solo se hace si el operador dice que sí** (D1). Es trabajo que puede tirarse, y es su precio justo. Lee antes `docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`: sus trampas T1 a T13 ya costaron caras.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B1-01 | Privados entre dos personas sobre nuestro servidor, detrás de `NEXT_PUBLIC_XMTP_SELF_HOSTED` | Dos navegadores, 1.000 mensajes, cortes de red, ninguno perdido. Con el interruptor apagado, la app compilada no lleva el SDK 8 | C |
| B1-02 | La identidad no cambia (T1, `nonce: 1n`) y las listas no se cortan en 100 (T3) | Una cuenta con 250 chats y 3.000 mensajes en uno | C |
| B1-03 | El historial entra y se puede volver atrás | Ida, vuelta e ida, mensaje a mensaje | C |
| B1-04 | Comunidades privadas: grupo nuevo en cada canal, con los dos identificadores a la vez | Tres personas en una comunidad creada en la red antigua | A |
| B1-05 | El juicio honrado del **10 de enero:** con B1-01 y B1-03 en verde se sigue; si no, se dice ese día que no hay plan B | Una línea al operador y otra en el cuaderno | C |

El 15 de enero, si el motor pasa su puerta, este bloque se cierra tal como esté.

## Bloque 2 · Llamadas propias

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B2-01 | La nube de PeerJS no existe para la app. Si no hay señal propia, la llamada lo dice y no sale por otro sitio | El dominio no está en el código compilado. Hoy sí: es el control | A |
| B2-02 | La identidad en la señal es al azar en cada sesión y viaja dentro del chat cifrado (P1.3) | Quien mira el relay no une dos llamadas de la misma persona. Compatible 30 días con la versión anterior | A |
| B2-03 | STUN y TURN propios. Fuera Google y Cloudflare de `FALLBACK_ICE` | Con los dos bloqueados, 60 llamadas de 60 entre redes distintas | A |
| B2-04 | **SFU propio** que habla las cinco órdenes que ya usa la app (abrir, traer, contestar, capa, cerrar). Diseño en 6.1 | Las pruebas de `scripts/calls/group-stories.mjs` pasan sin cambiar el navegador, contra el nuestro y contra el de Cloudflare | C |
| B2-05 | Cuánta gente aguanta: ocho con vídeo y cincuenta con voz en una máquina de 2 núcleos | CPU, memoria y red por persona, y el número en que se rompe | A |
| B2-06 | El SFU no puede abrir nada ni hacerse pasar por nadie | Un SFU malicioso cambia, repite y mezcla pistas: no se oye ni se ve nada, y la app lo dice | C |
| B2-07 | La segunda capa de las llamadas de dos, también en Safari y Firefox | WebKit y Firefox contra Chromium, en las seis combinaciones. Sin la clave, no se oye | A |
| B2-08 | Las llamadas de grupo entran en `selfhost/` | El día sin nadie, con cuatro personas en la misma llamada | A |

## Bloque 3 · Archivos y borde

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B3-01 | El almacén es «cualquiera que hable S3», no una cuenta de Cloudflare. Hoy `lib/storage/r2.ts` exige `R2_ACCOUNT_ID` | Las mismas pruebas contra R2 simulado, un S3 propio y el disco | A |
| B3-02 | Mudar los archivos de un almacén a otro sin parar el chat, comprobando la huella de cada uno | 10.000 objetos, con un corte a la mitad y uno estropeado a propósito | A |
| B3-03 | La app funciona sin el borde de Cloudflare: límites, IP real, tamaño de subida, WebSocket y certificado | La misma app detrás de Caddy, con la batería entera. Una IP inventada en una cabecera no cuela | A |
| B3-04 | El tramo del borde a nuestros servidores, con intercambio híbrido, o sin borde. Hoy cuenta como clásico | Lo negociado en cada tramo, con su salida | M |

## Bloque 4 · Los pequeños que escuchan

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B4-01 | Abrir el chat no habla con nadie más que con nosotros | `scripts/privacy/leaks.mjs`, que hay que escribir (P1.1): una hora de uso normal, petición a petición | A |
| B4-02 | Mapas: la ubicación se enseña sin pedir nada a OpenStreetMap. El mapa se abre fuera si la persona lo toca | Cero peticiones al recibir una ubicación | A |
| B4-03 | GIF: quien recibe uno no pide nada a GIPHY hasta que lo toca, y lee quién lo verá. **Corregido el 31-dic:** pasar las imágenes por nosotros no se puede, [GIPHY lo prohíbe](https://developers.giphy.com/docs/api/best-practices/). También pide que la búsqueda salga del navegador, y hoy sale de nuestro servidor (D7) | Cero peticiones a GIPHY al abrir un chat con GIF | M |
| B4-04 | Vista previa: la hace quien escribe, una vez, y viaja dentro del mensaje (P2.6) | Quien recibe no pide nada, y nuestro servidor no ve la dirección | M |
| B4-05 | Reown solo se carga al tocar «entrar con una wallet» | Entrar con llave de acceso y chatear una hora: cero peticiones suyas | A |
| B4-06 | Iconos de DuckDuckGo, nuestros o fuera | Cero peticiones en la portada | B |

## Bloque 5 · Avisos

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B5-01 | Android, opcional: conexión propia con el relay, sin Google, con su aviso fijo y su gasto de batería a la vista | Un emulador sin servicios de Google recibe un mensaje con la app cerrada. Batería: **solo un móvil real** | A |
| B5-02 | iPhone: decir la verdad. Con la app cerrada, solo Apple puede despertarlo. Lo que se manda no lleva nombre ni texto | Lo que Apple recibe, byte a byte, en la documentación | M |
| B5-03 | El texto del aviso no pasa por nuestro servidor (P2.8) | `/api/push/send` no existe, y un aviso con nombre sigue saliendo bien | A |
| B5-04 | **El operador se entera de una caída en menos de diez minutos,** por dos caminos de dueños distintos. El 25-dic, de 233 intentos no llegó ninguno | Se tira un servicio a propósito y el operador confirma la hora en su teléfono | C |

## Bloque 6 · Cerrar la puerta

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B6-01 | `connect-src`, `img-src` y `frame-src` pasan de «cualquiera» a una lista corta por ruta. El chat, la más corta; la wallet, la suya | Una semana en modo de solo avisar, y después de verdad. Un `fetch` a un dominio ajeno muere en el navegador | C |
| B6-02 | Lo mismo para las salidas del servidor: una sola función por la que pasan todas, con su lista | Una ruta que intenta salir por su cuenta pone la CI en rojo. Una vista previa hacia una red interna, también | A |
| B6-03 | La lista vive en un archivo y no crece sin permiso | El test de B0-03 compara la lista con lo que de verdad se pidió en B0-04 | A |

## Bloque 7 · La mudanza

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B7-01 | De la copia a una máquina vacía, con una orden y un cronómetro | En Actions, desde cero: cuentas, comunidades, archivos y motor. Menos de una hora | C |
| B7-02 | Cuánto se pierde: el último dato que vuelve, medido | Se escribe hasta el segundo del corte. Meta: menos de 15 minutos en la base, y cero mensajes | C |
| B7-03 | **La carpeta de emergencia:** la lista exacta de secretos que no se pueden rehacer, y una orden que los cierra en un archivo para dos personas. Nunca se ven en pantalla | Un ensayo con secretos inventados: sin una de las dos partes no se abre | C |
| B7-04 | Una copia **real** de producción, restaurada y comparada. La hace el operador con la hoja delante | Su fila en `docs/ops/restore-log.md`. Hoy hay cero | C |
| B7-05 | El dominio: bloqueo de registro, correo de otra empresa, renovación larga, segundo proveedor de DNS listo | Una hoja de diez casillas para el operador, y `expiries.yml` en verde | C |
| B7-06 | La hoja de quien ayude si el operador no está, probada por alguien que no la escribió | Un subagente sin contexto devuelve la app a la vida en la copia de prueba, solo con esa hoja | A |

## Bloque 8 · Construir sin permiso de nadie

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B8-01 | La app y el motor se construyen sin red, con una caché propia de paquetes e imágenes comprobada por huella | La construcción entera en un contenedor sin salida. Los bytes salen iguales que con red | A |
| B8-02 | Las cuatro comprobaciones obligatorias, en cualquier máquina con una orden | Mismo resultado que en GitHub, también cuando algo está mal | A |
| B8-03 | Un espejo del código fuera de GitHub, que se actualiza solo y se compara cada día | Una rama cambiada a mano en el espejo se detecta | M |
| B8-04 | **Que se pueda comprobar qué web recibe la gente.** La huella de cada versión y del motor, publicada en dos sitios que no controlamos, y un programa que la compara desde fuera | Una app con un byte cambiado se detecta (con la Cuenta 1, W32) | A |
| B8-05 | Nadie se salta las comprobaciones obligatorias. El 29-dic, 15 de los últimos 30 PR se habían fusionado con una obligatoria sin acabar, y el 31 por la mañana `main` dejó de compilar | Los pasos exactos para el operador en GitHub, y `scripts/audit/fusiones.mjs` a cero durante una semana | A |

## Bloque 9 · La cadena, sin mezclarla con el chat

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B9-01 | Con Aztec, Ethereum, cUSDC y ZKPassport caídos a la vez, el chat no lo nota | Todo bloqueado: escribir, llamar y crear cuenta siguen igual. La wallet dice qué pasa | C |
| B9-02 | Fuera los nodos y el código de cadenas que Ledger Chat ya no usa, tras comprobar quién los llama | Menos dominios en B0-03 y la batería en verde | M |
| B9-03 | Cómo tener nodo propio de Aztec y de Ethereum: máquina, disco, coste al mes y qué se gana. Solo el estudio | Cifras con su fuente y su fecha | M |

En este bloque no se toca nada que mueva dinero, ni `CUSDC_GATES`, ni los topes. BN254 sigue debilitada (`docs/security/BN254_POR_FLUJO.md`): abrir los pagos a todos es una decisión del operador que este prompt **no** prepara.

## Bloque 10 · Que quien llegue se quede

La independencia no sirve de nada sin gente. Es lo último en el orden y lo primero que se nota.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B10-01 | Del enlace al primer mensaje, persona nueva, menos de 60 s con mala red. Hoy, solo un tramo: 48 s | Cronometrado tramo a tramo en Actions con 300 kbps, antes y después. El dato que vale es el del móvil del operador | A |
| B10-02 | Contar cuánta gente vuelve al día 1, 7 y 30 sin saber quién es | Un contador que no guarda a nadie. Si choca con la Política, propuesta para el abogado (OD-8) | M |
| B10-03 | El inventario poscuántico y la página pública dicen lo de ahora: llamadas, tramos, archivos y copias | `test/unit/security/post-quantum-claims.test.ts` | M |

---

## 5. Los doce ataques

Una fila por ataque en `docs/plan/soberania/ATAQUES_2.md`, con su prueba y con el caso en que el ataque **tiene** que ganar.

| # | Ataque | Qué tiene que pasar |
|---|---|---|
| Y1 | El SFU repite un trozo viejo de voz, o lo pone en boca de otra persona | No suena |
| Y2 | Un billete de llamada de una cuenta, usado por otra | Rechazado |
| Y3 | El relay graba un mes de señales para saber quién llama a quién | No puede unir dos llamadas |
| Y4 | El almacén cambia un archivo por otro, lo corta o devuelve uno viejo | No se abre, y se dice |
| Y5 | Una vista previa apunta a la red interna, con redirecciones, IPv6 y nombres que cambian de dirección | Bloqueada |
| Y6 | Una página metida en el chat intenta mandar datos a un dominio permitido que no es nuestro | No hay ninguno así en la lista del chat |
| Y7 | Una copia de seguridad cambiada, cortada o de otra persona | No se restaura, y no deja nada a medias |
| Y8 | Restaurar con secretos viejos o con uno de menos | Se niega antes de abrir la puerta |
| Y9 | Un paquete de npm o de Rust cambiado en la caché propia | La huella no coincide, y no se construye |
| Y10 | El proveedor de DNS cae o miente | Hay segundo proveedor, y la hoja dice cuánto se tarda |
| Y11 | Alguien quiere que la alarma no suene, o que suene todo el día | El silencio de la alarma también avisa, y las repeticiones se juntan |
| Y12 | Inundar el relay y el SFU desde muchas direcciones | Se corta a quien inunda, y las llamadas en curso siguen |

---

## 6. Decisiones de diseño

### 6.1 El SFU propio
- **Habla el mismo idioma que hoy.** Las cinco órdenes de `lib/calls/sfu/server.ts` y las respuestas que ya imita `scripts/calls/sfu-lab.mjs`. Así el navegador no cambia, y volver a Cloudflare es una variable.
- **No se escribe WebRTC.** Compara al menos dos bases abiertas: una biblioteca en Rust y un servidor ya hecho. Decide por este orden: que se pueda usar con nuestra licencia, que siga con mantenimiento este trimestre, que pase las pruebas en Safari, y la memoria por persona. Escribe por qué, en diez líneas.
- **No sabe nada.** Recibe trozos ya cerrados por la app. No tiene claves, no guarda nada y en sus registros no hay ni una cuenta ni una dirección.
- Un puerto UDP y uno TCP para quien tenga la red cerrada. Va en su propio contenedor: si se cae, las llamadas de dos no lo notan.

### 6.2 La puerta del navegador
- Primero se mide con `Content-Security-Policy-Report-Only`, y los avisos llegan a una ruta nuestra que no guarda quién.
- La wallet necesita más direcciones que el chat: cada ruta lleva la suya. Así un fallo en el chat no puede sacar nada por un nodo de Ethereum.
- Lee antes el comentario de `middleware.ts` sobre `data:` y la biblioteca de Aztec. Quitarlo rompe la wallet.

### 6.3 La mudanza
- La copia de `selfhost/vault.mjs` es la base: cerrada, troceada y con solo lo que cambia. Producción debe poder usar la misma, no otra parecida.
- El orden importa: secretos, base, motor, archivos, app, puerta. Cada paso se niega a seguir si el anterior no está comprobado.
- El dominio no se cambia **nunca**: las llaves de acceso de la gente le pertenecen. Mudarse es cambiar a dónde apunta.

### 6.4 Lo cuántico, fuera de los mensajes
- El peligro de hoy es quien graba ahora para abrir después: llamadas, tramos de red y copias. Las firmas esperan.
- Todo acuerdo de clave nuevo es híbrido: ML-KEM-768 junto al clásico, nunca solo. Para guardar, AES de 256 bits.
- La ML-KEM que corre es la nuestra, y dos ajenas la vigilan (ADR 010). No metas otra.

---

## 7. Lo que solo decide el operador

| | Pregunta | Recomendación |
|---|---|---|
| D1 | ¿Se construye el plan B del Bloque 1 hasta el 15 de enero? | **Sí.** Si el motor se retrasa y no hay puente, el 1 de febrero nadie puede escribir |
| D2 | ¿Quitar en GitHub la excepción que deja fusionar sin esperar a las pruebas? | Sí, hoy. Settings › Rules › «Require status checks to pass» |
| D3 | ¿Guardar los secretos fuera de Railway esta semana? | Sí. Es lo que más puede doler y son 30 minutos, con la hoja de B7-03 |
| D4 | ¿Una máquina alquilada en otra empresa, para ensayar la mudanza? | Sí, un mes. Pide el precio antes de crear nada |
| D5 | ¿Quién es la segunda persona? | Alguien de confianza con la hoja de `continuidad.md` y sin claves de dinero |
| D7 | GIPHY no permite buscar ni pasar sus imágenes por un servidor propio, y `/api/gifs` busca así | Quitar los GIF, o cumplir: la búsqueda sale del navegador y GIPHY ve la IP de quien busca, avisándolo antes |
| D6 | ¿Cambiar el SFU de Cloudflare por el propio en producción? | Cuando B2-04 a B2-06 estén en verde y una llamada de cuatro móviles reales haya ido bien |

---

## 8. Calendario

| Fecha | Puerta | Si no se cumple |
|---|---|---|
| 1-ene, mañana | Comprobada la entrada. Se vuelve a fusionar | |
| 3-ene | B0-04 corre y da su primera tabla. Hoja de secretos entregada | |
| **10-ene** | Juicio del plan B (B1-05) | Se dice ese día que no lo hay |
| 15-ene | B5-04 y B7-01 en verde. El motor pasa su puerta, o entra el plan B | El paso se retrasa: sin alarma ni mudanza no se cambia de red |
| 19 a 26-ene | El paso. Esta cuenta vigila y no fusiona nada propio en esas horas | |
| 1-feb | Bloques 2, 4 y 6 en verde | Se recorta lo que no sea crítico |
| Febrero | Bloques 3, 8, 9 y 10 | |
| 1-mar | **El día sin nadie, en verde y obligatorio en la CI** | |

---

## 9. Lo que no se hace, y lo que no se escribe

**No se hace:** fusionar, desplegar, tocar secretos, crear servicios de pago ni mover el dominio. Tampoco tocar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas, `CUSDC_GATES` ni los topes. No se cambia un servicio por otro sin poder volver con una variable, no se cambian textos legales (OD-8) y no se salta ni se debilita una prueba. **No hay funciones nuevas hasta el 1 de febrero.**

**No se escribe,** ni en la app, ni en GitHub, ni en X: «no depende de nadie», «auditado», «imposible de hackear», «descentralizado» o «cuántico» a secas. Lo que sí se podrá decir, y solo con B0-04 en verde: «El chat, los archivos y las llamadas de Ledger Chat funcionan sin ningún servicio ajeno, en una red sin internet. Aquí está la prueba.»

---

## 10. La entrega

Cuando no queden filas C ni A pendientes:

1. `TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver soberania-2`, con su salida a la vista.
2. La tabla de 2.1, otra vez: nivel del 31 de diciembre, nivel de hoy y la orden que lo demuestra.
3. Un subagente sin contexto intenta tumbar tus tres afirmaciones más importantes. Su respuesta va entera.
4. Lo que **no** está comprobado, primero lo que más daño haría.
5. Cuántas de tus predicciones acertaste, por grupo.
