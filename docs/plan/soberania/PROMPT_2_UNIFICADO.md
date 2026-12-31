# PROMPT 2 · Unificado: ZKPassport en pie, cada pantalla perfecta, tan rápido como los mejores, y sin depender de nadie

> Cuenta 2. Versión 3 · 31-dic-2026, 22:00 UTC · escrito sobre `main` en `ca0467c`. La versión 2 era de las 15:50 UTC; lo que cambia está en 1.6.
> Sustituye entero a `PROMPT_2_INFRAESTRUCTURA_SOBERANA.md`: todas sus filas están aquí, con el mismo número.
> Pareja: `PROMPT_1_MENSAJES_SOBERANOS.md`, que lleva la Cuenta 1. Las partes 1.1 a 1.5 son iguales en los dos.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> Continúa `selfhost/`, las fases P1 y P4 de `PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md` y `PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md`. No las repite.

**Para arrancar, adjunta este archivo y pega esto:**

```text
Eres la Cuenta 2 de Ledger Chat: llevas todo lo que no es el motor de mensajes, y también cómo se ve y cómo de rápido va en PC, iPhone y Android.
Lee entero docs/plan/soberania/PROMPT_2_UNIFICADO.md. El Bloque ZK está hecho menos ZK-03 y un aviso de prueba, que son míos, y ZK-06. Mira en el tablero y en el cuaderno por dónde va lo demás, y sigue con los dos carriles de la Parte 0 a la vez, sin pararte entre tareas.
El repositorio es github.com/ledgerchatapp/Ledger-Chat. Otra cuenta trabaja a la vez en los mensajes: respeta el reparto de la Parte 1 y lee su cuaderno al empezar y al cerrar.
Permisos: crear ramas, subirlas y abrir PR. Puedes usar subagentes, cada uno en su git worktree. No fusiones, no despliegues, no toques secretos ni variables de producción, no gastes dinero y no hagas transacciones.
No se negocia: primero la prueba que falla; nada cuenta sin una orden ejecutada y su salida guardada; una pantalla no está bien hasta que has abierto su captura y la has mirado. Un fallo de seguridad crítico o alto sin arreglar me lo cuentas en este chat y no lo escribes en el repositorio, que es público.
Un PR abierto por carril como mucho; el de ZKPassport no cuenta. Lo que solo puedo hacer yo, me lo pides una vez, junto y con los pasos exactos.
Al cerrar cada sesión, en doce líneas: qué se ve o va mejor, con el número de antes y el de ahora; qué dependencias han bajado de nivel; con qué orden se repite; qué no está comprobado, y qué necesitas de mí.
```

**Para seguir en una sesión nueva:**

```text
Sigue PROMPT_2_UNIFICADO.md donde se quedó. Antes de nada: git fetch, los dos cuadernos, `TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver soberania-2` y los PR abiertos. Dime en tres líneas por dónde vas y continúa, con las mismas reglas.
```

---

## 0. La misión, y qué significa «terminado»

Hay tres promesas. Ninguna se puede afirmar a secas, y las tres se pueden **medir**:

- **Se ve bien.** Nadie puede prometer cero fallos. Sí que cada clase de fallo tenga una medida que la encuentre sola, que esa medida pase por todas las pantallas, y que lo no comprobado esté escrito.
- **Va rápido.** «Como Telegram» no es un número. Los números están en 6.6.
- **No depende de nadie.** Un móvil tiene fabricante y una web tiene navegador. Lo que se prueba es que cada empresa **sobra**.

Esta cuenta termina cuando se cumplen las nueve a la vez:

1. **ZKPassport en pie,** y si se cae, el operador lo sabe en menos de diez minutos y el despliegue que lo rompe no llega a producción.
2. **Cada pantalla, medida.** El censo de UI-01 está entero, cada superficie tiene su escena y ninguna medida de 6.5 está en rojo en Chromium, WebKit y Firefox, ni en el simulador de iPhone ni en el emulador de Android.
3. **Rápido, con números.** Las metas de 6.6 se cumplen y un PR que las empeora sale en rojo.
4. **El día sin nadie.** En una red cerrada, sin salida a internet, el Ledger Chat entero funciona: dos personas crean cuenta, se escriben, se mandan un archivo, se llaman, y cuatro hacen una llamada de grupo. Peticiones hacia fuera: **cero**.
5. **La mudanza.** Desde una copia cifrada, todo vuelve en una máquina vacía de otra empresa en menos de una hora, con el reloj en marcha y sin improvisar.
6. **La puerta cerrada.** El navegador solo puede hablar con una lista corta de direcciones, y la lista está en un archivo que vigila una prueba.
7. Llamadas, archivos y copias llevan protección híbrida frente a quien grabe hoy para abrirlo mañana, también en Safari y Firefox.
8. Cada dependencia que quede tiene su nivel, su sustituto y la fecha en que se ensayó.
9. Lo que no se ha mirado en un teléfono de verdad está escrito como no mirado.

**El orden**

| Cuándo | Carril A · que no se pare | Carril B · que se vea y vuele |
|---|---|---|
| Hecho | **Bloque ZK**, menos ZK-03 y ZK-06 | La regla de pantallas (UI-01, UI-03) y la del chat (VEL-01) |
| Hasta el 15-ene | 0, B5-04, 1, 7 | 0, UI-01 a UI-08, VEL-01 a VEL-06 |
| Hasta el 1-feb | 2, 6 | 4, el resto de UI y VEL |
| Febrero | 3, 5, 8, 9 | 10 |

El carril B solo toca `components/`, `app/` menos `app/api/`, sus estilos, `scripts/ui/`, `scripts/perf/` y `perf/`. El A, lo demás. Si los dos necesitan el mismo archivo, manda el A y el B espera.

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
- **No se fusiona nada desde el 31-dic a las 18:00 UTC (20:00 en Bucarest) hasta comprobar la mañana del 1** (`docs/runbooks/acceso-1-enero-2027.md`). Trabaja en ramas mientras tanto y recuérdaselo al operador. Esa noche ha seguido fusionando, y es su decisión: por eso se sube solo lo que se podría fusionar.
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

Este archivo vive en `docs/plan/soberania/`.

```bash
TABLERO_HORAS=1 node scripts/audit/tablero.mjs iniciar soberania-2 docs/plan/soberania/PROMPT_2_UNIFICADO.md
TABLERO_HORAS=1 node scripts/audit/tablero.mjs latido  soberania-2 "qué estoy haciendo"     # cada 20 minutos
TABLERO_HORAS=1 node scripts/audit/tablero.mjs marca   soberania-2 B1-01 probado --prueba "orden" --salida ruta --control "cómo la hice fallar" --segunda "quién la releyó"
TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver     soberania-2
```

La Cuenta 1 usa `soberania-1`. La última columna de cada tabla es la gravedad si la fila sale mal: **C** crítica, **A** alta, **M** media, **B** baja.

### 1.6 Lo que cambia con esta versión

- **La interfaz entera es de la Cuenta 2:** `components/`, las páginas de `app/`, `scripts/ui/`, `scripts/perf/`, `perf/`, `lib/status/`, `lib/ops/` y `lib/personhood/`. `LedgerChatV2.tsx` y `MessageBubble.tsx` siguen sin dueño y se tocan con pinzas. Escríbelo como «aviso» en tu cuaderno: la Cuenta 1 tiene la versión anterior del reparto.
- **Dos sesiones de la Cuenta 2 pueden ir a la vez si cada una lleva un carril.** Se dice en el cuaderno al empezar. El 31 funcionó así, y aun así las dos adelgazaron `/scan` el mismo rato: mira las ramas del otro carril antes de elegir fila.
- **«No escribas el fallo en el repositorio» vale para los de seguridad.** Un botón tapado o una página lenta se apuntan con normalidad. El tablero no admite «fallo» en una fila C o A: déjala «en-curso» hasta arreglarla.

**Lo que ya está en `main`, y no se repite.** Todo es del 31 de diciembre:

| PR | Qué trae | Filas |
|---|---|---|
| #1063 | Escribir redibuja solo el campo; borrar y editar bien; el temporizador es del chat; los ficheros de la versión anterior se sirven tres días más | VEL-04 y parte de UI-15 |
| #1064 | Archivos en cualquier almacén que hable S3, y mudanza | B3-01, B3-02 a medias |
| #1065 y #1071 | Fuera PeerJS, el STUN de Google, OpenStreetMap, DuckDuckGo, Binance y el nodo público de Aztec; la lista de dominios; el día sin nadie, sin ningún intento de salir | B0-03, B0-04, B2-01, B4-02, B4-06, y parte de B2-03, B4-04 y B6-01 |
| #1067 | La carpeta de emergencia | B7-03, a falta del operador |
| #1069 | **ZKPassport vuelve a cargar** | ZK-01, ZK-02 |
| #1070 | La CI arranca lo que construye, la alarma mira ZKPassport y quien lo sufre lee la verdad | ZK-04, ZK-05, ZK-07 |
| #1076 | El reloj del chat de verdad, en la CI | VEL-01 a medias |
| #1078 | `/scan` baja de 234 a 130 KB | Parte de VEL-08 |
| #1082 | Leer un canal con el teclado abierto, nada salta, el dedo acierta, el censo y el medidor de pantallas | UI-01, UI-03, UI-05, UI-06, UI-07 |
| #1089 | Llamadas de grupo por un servidor propio | Parte de B2-04 a B2-08: lo dice el cuaderno |
| #1095 | 124 KB menos que bajar antes de ver el chat | Parte de VEL-08 |
| #1096 y #1098 | Toda ledgerchat.org en una máquina nuestra, desde la carpeta de emergencia. Escrito y ensayado; hace falta la máquina | Parte del Bloque 7: lo dice su informe |

**Abierto:** #1097, la lista de chats no espera a los mensajes (VEL-02, a medias).

Relee cada una con las tres voces de la Parte 3 antes de marcarla en el tablero: la prueba de otro no es la tuya.

**Lo que la versión 2 decía mal,** por si ya te apoyaste en ello:

- «`/scan` pide 654 KB»: ese era el límite escrito en `perf/budgets.json`, no lo que pesaba. Pesaba 234 KB.
- «Reown oye que se abre el chat»: lo hacía el arnés, que no tiene cuenta. Con una llave de acceso ya no lo oía. Sí lo oían quienes visitaban `/beta`, `/scan` y otras páginas sin haber entrado.
- **Un límite no es una medida.** Antes de escribir un número, mídelo.

---

## 2. Lo que ya se sabe (31-dic-2026)

Leído en `main` en `0f62099`, y puesto al día donde lo dice. Compruébalo antes de apoyarte en ello.

### 2.0 ZKPassport: estuvo caído el 31, y por qué

**Arreglado.** A las 17:16 UTC, con `97285426c` en marcha, `/status` decía «Verifier ready». Falta una verificación con un documento de verdad (ZK-03). Esto se queda escrito porque el fallo puede volver con otra librería.

Visto en `/status` a las 14:57 UTC, con `0f62099` en marcha: «Verifier could not be loaded». El día 30, 645 comprobaciones bien y 0 mal. El 31, 35 bien y 237 mal. **Desplegar otra vez no lo arregla.**

**La causa, reproducida con el mismo texto de error que producción:**

1. `serverExternalPackages` (`next.config.js`) deja `@zkpassport/sdk` fuera del paquete, y en el servidor `import('@zkpassport/sdk')` se compila como un `import()` nativo de Node.
2. Ese `import()` coge la versión ESM del SDK, que Node no puede cargar: pide la carpeta `buffer/` (`ERR_UNSUPPORTED_DIR_IMPORT`). Ya se sabía desde el 29-nov, y por eso `lib/personhood/verify.ts` carga la CommonJS con `require()`.
3. El #1049 (`5345f5cae`, 02:52 UTC) hizo que `lib/sync/runtime.ts` importara `lib/same-person/service.ts`. Desde entonces hay un camino `app/nearby/page.tsx` → … → `lib/same-person/passport.ts` → `import('@zkpassport/sdk')`, y ese módulo acaba dentro de `.next/server/app/nearby/page.js`.
4. Al arrancar, Next.js ejecuta **todos** los módulos de cada página (`preloadEntriesOnStart`) y se calla lo que falla (`.catch(()=>{})` en `next-server.js`).
5. Un `import()` que falla a medias deja `@noble/curves/nist.js` sin terminar de cargar **para todo el proceso**. Desde ahí, cada `require()` del SDK da «Unexpected module status 0 … not yet fully loaded», hasta reiniciar. Y al reiniciar vuelve a pasar.

No es la versión de Node: pasa igual en 22.19.0, 22.23.5 y 22.24.0.

**El arreglo, probado en una copia local:**

```diff
         if (isServer) {
-            config.externals = [...(config.externals || []),
+            // 31 Dec 2026: on the server, the CommonJS build. As a native import() of its ESM build it cannot load, Next runs it when
+            // it starts and says nothing, and it leaves @noble/curves half loaded for the whole process (lib/personhood/verify.ts).
+            config.externals = [{ '@zkpassport/sdk': 'commonjs @zkpassport/sdk' }, ...(config.externals || []),
```

| Comprobado | Resultado |
|---|---|
| App compilada con el arreglo, arrancada en limpio | «Verifier ready» en 4 de 4 |
| La misma, devolviendo a mano la línea compilada de antes | Vuelve a caer: es el control |
| Las otras 6 librerías que el servidor carga así | Cargan. Esta era la única rota |
| `test/unit/status`, `test/unit/personhood`, las que miran `next.config` y `check:patterns` | 318 de 318, y bien |
| **Una verificación con un documento real** | **Sin comprobar.** Solo con el móvil del operador |

**Por qué nadie se enteró:** la CI construía la app y no la arrancaba; `scripts/ops/smoke.mjs` no preguntaba por el verificador; `/api/health` contestaba `"ok":true,"degraded":[]`; y `lib/ops/watch.ts` solo miraba `database`, `cache`, `migrations` y `signin`. Desde #1070, los cuatro lo miran.

**Por qué corría prisa:** a las 23:59:59 UTC del 31 termina la entrada temporal con wallet de Ethereum. Desde entonces `/beta` pide ZKPassport, como ya hacía enviar cUSDC (`docs/runbooks/acceso-1-enero-2027.md`). El chat no se cierra a nadie.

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

### 2.3 Cómo se veía el 31 por la mañana, medido

La última columna dice cómo queda con `claude/s2-pantallas`. El detalle, en `docs/audit/VERIFICATION_2026-12-31_PANTALLAS.md`.

App compilada con el arnés, Chromium, 54 pantallas en 6 tamaños (320×568, 390×844, 844×390, 951×669, 1440×900 y 1920×1080): 324 medidas. Lo de producción, mirado en `ledgerchat.org` a 390×844.

| Qué | Dónde | Medida | Con #1082 |
|---|---|---|---|
| **En un canal de una comunidad no se ven las publicaciones con el teclado abierto** | `components/communities/CommunityReader.tsx`; escenas `communities&view=open` y `view=reader` | A 390×508 quedan **29 px de 508**. Sin teclado, a 320×568, 29 de 568; tumbado, 35 de 390, y el campo de escribir sale cortado. A 390×844 sin teclado, el 38 %. La cabecera, los canales, la publicación fijada y el aviso de «pública» no ceden sitio | 35 % del alto o más, en siete tamaños |
| **La página de estado da un salto** | `/status`, en producción | CLS **0,523** a los 2,7 s. Google llama bueno a 0,1 | 0 en el laboratorio. Falta mirarla en producción |
| Otros saltos, en laboratorio | `h-members` tumbado, `dashboard-example`, `h-reader` tumbado, `h-appeal` | 0,58 · 0,20 · 0,15 · 0,11 | 0 · 0,001 · 0 · el aviso de error, dejado |
| Mandos de menos de 44 px, la medida de `docs/design/NORMA.md` | 39 de 108 pantallas de móvil. Llamar, vídeo, más y volver, en la conversación: 35×35. Una reacción: 27×21 | Es el tamaño **pintado**. Antes de cambiar nada, comprueba el que responde al dedo | Los del chat y las cabeceras responden a 44. Quedan los de la cartera y los stickers |
| Reown oía a quien no había entrado | `/beta`, `/scan` y otras páginas, con `api.web3modal.org` | No era el chat: ver 1.6 | Solo si se usa una wallet |
| Mandos fuera de la pantalla, o página más ancha que ella | Ninguna | 0 de 324: esa parte ya está bien | Igual |

**Falsas alarmas, para no repetirlas:** «Saltar al contenido principal», que está oculto hasta el tabulador; lo que queda debajo de una hoja abierta; lo que pasa por debajo de una barra fija y se alcanza bajando. `/beta` da 0,6 de salto sin base de datos y 0 en producción.

**Lo que ninguna herramienta mira:**

- El teclado abierto, cuánto sitio queda para leer, los mandos tapados y los saltos dentro del chat.
- Cómo se ven las pantallas del chat en Safari y Firefox. Sus motores se pasan por el motor de mensajes y las llamadas (`wire-live.yml`, `call-seal.yml`), y WebKit además por la portada, Ajustes y los aparatos vinculados. `docs/COMPATIBILIDAD.md` aún dice «Nada» para Firefox: ponlo al día.
- Navegadores de ahora. Nueve sitios instalan Playwright 1.49.1, de diciembre de 2024; el último es 1.66.1.
- Un teléfono de verdad. La tabla de `docs/COMPATIBILIDAD.md` está vacía.
- **M-13 no se puede medir como está escrito:** `scripts/perf/baseline.mjs` cuenta los redibujados de `LedgerChatV2` en `/chat?e2e=payments`, y ese arnés no monta `LedgerChatV2`.

### 2.4 Cómo de rápido va hoy

| Qué | Hoy | De dónde sale |
|---|---|---|
| Portada, segunda visita, PC | Se ve en 0,37 s | Producción, una medida |
| JavaScript que pide `/chat` primero | 131 KB | `perf/budgets.json` |
| JavaScript que pide `/scan` primero | 130 KB desde #1078. Pesaba 234 | Medido |
| JavaScript que baja hasta ver el chat, sin nada guardado | 1.349 KB desde #1095. Eran 1.473 | Laboratorio, el chat entero |
| Redibujar el chat al escribir 20 letras | 23 veces; 1 con #1063 | El informe de #1063 |
| Por letra, en un móvil simulado | 56 ms; 24 con #1063 | Lo mismo |
| Redibujados en reposo, 20 s · al recibir · al enviar | 8 o 9 · 4 a 6 · 11 o 12 | Lo mismo |
| Mensajes montados a la vez | Los 60 últimos; al subir se suman de 40 en 40 y no se quitan | `VirtualizedMessageList.tsx` |
| Abrir la app | 971 a 1.048 ms en PC, **1.593 a 1.919 en móvil simulado** | Cuatro ejecuciones de `chat-speed.yml` |
| Abrir una conversación | 92 a 118 ms en PC, **384 a 475 en móvil simulado** | Lo mismo |
| Memoria tras una hora | **Sin medir** | |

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

**Una pantalla se mira.** Un programa señala; decidir es abrir la captura. «Pasa la prueba» no es «se ve bien», y una captura sin abrir no es evidencia.

**Se arregla la causa, no la pantalla.** Si diez pantallas fallan por la misma pieza, se cambia la pieza. Los colores y las medidas salen de `docs/design/BRAND.md` y `NORMA.md`; no se inventa ninguno. Un archivo de `test/unit/design/protected-surfaces.json` solo se toca si el operador lo pide.

**Un arnés copia los contenedores del chat de verdad.** El de Ajustes tenía los de noviembre y escondía un fallo que la gente veía. Si el arnés y la app no coinciden, manda la app.

**La velocidad se mide con `perf/README.md`:** primero el mismo código contra sí mismo para conocer el ruido; después, 15 medidas o más por lado, intercaladas, y solo cuenta si el intervalo entero pasa el umbral. Una mejora que no lo pasa se escribe y se deshace.

**No cruces todo con todo.** Pantallas, tamaños, idiomas, temas y navegadores dan millones. Haz que cada **pareja** de valores salga al menos una vez, como `scripts/enjambre/situaciones.mjs`.

---

## 4. Los bloques

## Bloque ZK · ZKPassport en pie

**Hecho: ZK-01, ZK-02, ZK-04 y ZK-07. ZK-05 está escrito y probado, a falta de que el operador confirme que el aviso le llega al teléfono. Quedan ZK-03, que es del operador, y ZK-06.** Las filas hechas se quedan escritas para que nadie las deshaga.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| ZK-01 | La caída, en rojo en tu máquina: construir, arrancar y preguntar a `/api/status/summary` dos veces con 30 s en medio (la primera dice «Loading») | «Verifier could not be loaded» sobre `0f62099`. Y `grep -rl 'import("@zkpassport/sdk")' .next/server` da `app/nearby/page.js` | C |
| ZK-02 | **El arreglo de 2.0, en un PR que hace solo eso,** con una prueba que lee la configuración. | Cinco arranques limpios con «Verifier ready». Sin la línea, cae | C |
| ZK-03 | Desplegado: `/status` en verde, y una verificación real. La hoja para el operador, en cuatro pasos: con otro navegador o una ventana privada, `/connect` › «Sign in with ZKPassport», leer el código con el móvil y ver que entra. **Sin cerrar sesión en el de siempre:** borra datos de ese dispositivo | Lo que ve el operador, apuntado con su hora. Que el verificador cargue no demuestra que verifique | C |
| ZK-04 | La CI arranca lo que construye. En «Next.js Production Build», tras construir: arrancar, esperar y exigir que el verificador cargue y que ningún módulo de `.next/server` haga un `import()` que Node no sabe cargar | Con el código de #1049 y sin el arreglo, el PR sale en rojo | C |
| ZK-05 | Se entera alguien. `zkpassport` entra en la lista de `lib/ops/watch.ts` con su frase, `scripts/ops/smoke.mjs` lo pregunta tras cada despliegue, y `/api/health` lo pone en `degraded` **sin dejar de contestar 200**: si no, Railway tiraría un servidor que funciona | Verificador roto a propósito: aviso en menos de diez minutos (B5-04). El chat sigue abierto | C |
| ZK-06 | Un fallo al cargar no dura para siempre. El verificador vive en un hilo aparte (`worker_threads`), que se tira y se crea de nuevo si no carga. Probado hoy: con el proceso principal ya envenenado, en un hilo carga en 0,3 s | Envenenar el proceso con el `import()` de 2.0 y verificar después. Además, cuánto se para el servidor durante una verificación: meta, nada por encima de 50 ms | A |
| ZK-07 | Quien lo sufre lee la verdad. Hoy, `SDK_MISSING` dice «Start again; if it happens again, send us the detail below», y repetir no servía de nada | Un texto que diga que es cosa nuestra, que el chat sigue abierto sin documento y que `/status` avisa cuando vuelva. En los cinco idiomas | M |

## Bloque 0 · Arranque e inventario

| # | Qué hay que saber o dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| B0-01 | Qué hay en esta máquina: Node 22, Docker, PostgreSQL, un navegador, permiso para subir ramas y lanzar Actions. Lo que falte se hace en Actions y se dice el primer día | Una rama `wip/s2-prueba` creada y borrada, y la lista de lo que hay | A |
| B0-02 | Qué ha cambiado desde `0f62099` y qué filas de 2.1 ya no son verdad | `git log --oneline 0f62099..origin/main` | M |
| B0-03 | `scripts/soberania/dependencias.mjs`: saca la lista del código (dominios, paquetes, variables, servicios) y escribe `docs/plan/soberania/DEPENDENCIAS.md`. A mano solo se pone el nivel | Se añade un dominio inventado y la prueba se pone en rojo | A |
| B0-04 | **El día sin nadie, en rojo.** Un flujo que levanta `selfhost` en modo `lan`, en una red de Docker sin salida, y apunta cada intento de salir | La primera tabla de intentos, con quién, desde dónde y para qué. Este flujo es el marcador de toda la cuenta | C |
| B0-05 | Las decisiones de la Parte 7, preguntadas una vez y juntas | Un mensaje y su respuesta copiada en el cuaderno | A |

## Bloque UI · Que se vea perfecto en cualquier pantalla

Las medidas y sus límites están en 6.5, y los aparatos en 6.5.1. Continúa `PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md`: sus herramientas (`visual-audit`, `text-fits`, `large-text`, `brand-audit`, `landmarks`) se quedan y se amplían. No escribas otras al lado.

**Hecho en Chromium: UI-01, UI-03, UI-05, UI-06 y UI-07. UI-04, a medias.** El censo cuenta 54 páginas y 76 hojas, menús y diálogos; 17 no los mira nadie (`scripts/ui/superficies.json`), y por ahí sigue UI-02. Lo primero que falta de lo que ya se ve: el selector de emojis salta 0,32 la primera vez que se abre.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| UI-01 | **El censo.** `scripts/ui/superficies.mjs` saca del código cada página, hoja, menú, diálogo, aviso, visor y panel, y lo compara con las escenas que se miran | Se añade una hoja sin escena y la CI sale en rojo. La lista dice cuántas hay y cuántas no se miran | A |
| UI-02 | Cada superficie del censo tiene su escena, con los contenedores del chat de verdad y los nueve estados de `NORMA.md` §5 (cargando, vacío, error, sin conexión, sin permiso, texto largo y en alemán, 200 %, oscuro) | El censo a cero. Tres escenas al azar comparadas con la app entera en el laboratorio, píxel a píxel | A |
| UI-03 | **La regla.** `scripts/ui/alcance.mjs` mide lo que nadie mide: mandos tapados, zona que responde al dedo, sitio útil, saltos, pantallas en blanco, esperas sin salida y lo que cae bajo la muesca o la barra del sistema | `--self`: un fallo sembrado de cada clase, y los ve todos. Las falsas alarmas de 2.3 no salen | A |
| UI-04 | **La pasada entera,** por parejas, en los tres motores. Cada aviso con su captura abierta y su decisión: fallo o falsa alarma, y por qué | Una tabla agrupada por causa, no por pantalla | A |
| UI-05 | **El canal de una comunidad deja leer.** Con el teclado abierto se pliegan el aviso, la fijada y los canales. «Pública y sin cifrado de extremo a extremo» **no desaparece**: se queda en una línea, porque es lo que protege a quien escribe | Sitio útil del 35 % y nunca menos de 120 px, con teclado, a 320×568, 375×667, 390×844 y tumbado | A |
| UI-06 | Nada salta. `/status` reserva el sitio de lo que va a llegar, y los otros cuatro de 2.3 también | Saltos de 0,02 o menos, el límite que ya usa `lighthouserc.mobile.json`. `/status` otra vez en producción, a 390 | A |
| UI-07 | Lo que se toca mide 44×44 para el dedo, aunque se pinte más pequeño, y dos mandos vecinos no se pisan | Un toque a 21 px del centro acierta en todos. Ninguna pantalla cambia de aspecto sin querer | M |
| UI-08 | **El teclado del iPhone.** Safari no tiene `interactive-widget`, y en iOS 26 la página puede quedarse desplazada al cerrarlo. `KeyboardViewport.tsx` ya hace el trabajo: demuéstralo | En el simulador, con el teclado de verdad: abrir, escribir tres líneas, cambiar a emojis, girar y cerrar, veinte veces. La cabecera vuelve a su sitio las veinte, y «Enviar» se ve siempre | C |
| UI-09 | iPhone, lo demás: instalada en la pantalla de inicio, muesca, barra de abajo, gesto de volver, girar, los cuatro anchos del iPhone Duo y el iPad con dos ventanas | Vídeo de cada recorrido en el simulador. Lo que el simulador no enseña, a la hoja de UI-17 | A |
| UI-10 | Android: el botón de volver cierra la hoja de arriba y no la app; teclado, letra al 130 y 200 %, plegable, barra de gestos, Samsung Internet y la app de Play | Emulador con Chrome de verdad. Una pila de tres hojas se cierra con tres «atrás» | A |
| UI-11 | PC: de 1024 a 2560 de ancho, zoom del 80 al 400 %, barras de desplazamiento de Windows, que ocupan 15 px o más, solo teclado, y dos ventanas a la vez | Todo se alcanza con el tabulador, el foco se ve siempre y nada depende de pasar el ratón | A |
| UI-12 | Firefox y Safari, el chat entero y no solo la portada. Playwright, al día en los nueve sitios | Las mismas escenas y el mismo recorrido de dos personas en los tres motores | A |
| UI-13 | Lo que escribe otra persona no rompe la pantalla: un nombre de 200 letras, una palabra de 5.000, árabe y hebreo, 50 emojis, marcas apiladas, una foto de 1×20.000 | Ninguna medida en rojo, y ningún nombre puede hacerse pasar por un aviso de la app | A |
| UI-14 | Quien no ve, no oye o no usa ratón: axe a cero, orden de lectura, avisos que se anuncian, contraste alto, menos movimiento y menos cristal | `landmarks.mjs` por **todas** las escenas, y un recorrido con VoiceOver en el simulador | A |
| UI-15 | Los momentos entre pantallas: volver tras una hora, quedarse sin red a mitad de un envío, una versión nueva con la app abierta, dos pestañas, disco lleno, permiso denegado | Cada uno provocado a propósito. Nunca una pantalla en blanco más de 100 ms ni una espera sin salida | A |
| UI-16 | **Que no vuelva.** Cada PR que toca la interfaz compara sus capturas con las de `main` y enseña solo lo que cambia, en los tres motores. Si cambia algo que el PR no dice, rojo | Un cambio de 2 px en una pieza común se ve en el PR. Y 20 PR sin cambios visuales no dan ni una falsa alarma | A |
| UI-17 | **La hoja de los teléfonos,** 20 minutos: un iPhone y un Android del operador, doce casillas, solo lo que ninguna máquina ve | Rellena, con modelo y versión, en `docs/COMPATIBILIDAD.md`. Cada fallo que salga gana su medida automática | C |

## Bloque VEL · Que vaya como las mejores

Las metas están en 6.6. Primero la regla, después el cambio.

**La regla ya mide (VEL-01, a medias):** `chat-speed.yml`, con dos personas en el chat entero. Falta la cuenta de 500 chats y 10.000 mensajes. **Escribir, enviar y recibir están en la meta. Abrir la app y abrir un chat, no.** Entre dos ejecuciones iguales hay hasta un 20 % de diferencia: compara siempre los dos cambios en la misma máquina, uno detrás de otro.

**Un laboratorio sin Docker,** para no esperar a GitHub en cada intento: PostgreSQL y Redis de la máquina, `wire-server` y `wire-app-host` con `cargo build`, un cliente de Prisma con `engineType = "client"` y `@prisma/adapter-pg`, y un proxy HTTPS de cien líneas que hace de puerta. De un cambio a su medida, tres minutos.

| # | Qué hay que dejar hecho | Cómo se demuestra | |
|---|---|---|---|
| VEL-01 | **La regla.** El chat de verdad (`LedgerChatV2`), en el laboratorio que ya usó #1063 (PostgreSQL, Redis, motor propio), con una cuenta de 500 chats y 10.000 mensajes en uno. `perf-baseline.yml` pasa a medir eso | La primera tabla de 6.6 con todos los huecos llenos, y el ruido medido con el mismo código contra sí mismo | C |
| VEL-02 | **Abrir la app pinta lo que ya se sabe.** Lista y último chat salen del disco, y la red llega después sin mover nada. Lo que está en el disco sigue cifrado y con su bloqueo | #1097 pinta la lista sin esperar al motor: de 7,1 a 1,2 s si el motor tarda seis. Se ve y todavía no responde: por qué, en `docs/audit/VERIFICATION_2026-12-31_LA_LISTA_ANTES.md`. Falta la meta de 6.6, y el modo avión. Con PIN puesto no se pinta nada antes de abrirlo | C |
| VEL-03 | Abrir una conversación y volver, sin espera ni parpadeo, en el mismo punto donde estabas | Cincuenta chats seguidos, el peor 5 % dentro de la meta | A |
| VEL-04 | Escribir no redibuja el chat. Está en #1063: que no vuelva | Una prueba que falla si 20 letras redibujan más de 3 veces | A |
| VEL-05 | Enviar se ve al momento, y el estado cambia sin mover la burbuja | De tocar «Enviar» a verla. Sin red, igual, con su reloj | A |
| VEL-06 | Recibir y estar quieto cuesta casi nada. Una fila cambia sola, sin redibujar las otras 499 | Redibujados en reposo, al recibir y al enviar. Hoy 8 o 9, 4 a 6, y 11 o 12 | A |
| VEL-07 | Bajar y subir sin tirones por 500 chats y 10.000 mensajes. Los mensajes que se alejan se desmontan: hoy solo se suman | Ningún fotograma de más de 50 ms y ningún hueco en blanco, con el dedo y con la rueda. Al subir, lo que se lee no se mueve | A |
| VEL-08 | Menos peso. `/scan` ya está en 130 KB. Lo que más pesa ahora es la librería que conecta wallets, 197 KB comprimidos, que baja todo el mundo: una cuenta con llave de acceso no la usa. Toca cómo se entra con una wallet: se prueba en dos teléfonos antes | `bundle-budget.mjs --check`, con el límite nuevo escrito | A |
| VEL-09 | El hilo de la pantalla queda libre: descifrar, buscar, comprimir fotos y las pruebas van en otro hilo | Ninguna tarea de más de 50 ms durante un uso normal de cinco minutos, con la CPU cuatro veces más lenta | A |
| VEL-10 | Las fotos y los vídeos tienen su sitio y su miniatura desde el primer momento | Un chat con 100 fotos y 300 kbps: cero saltos, y se lee mientras llegan | A |
| VEL-11 | Una hora abierta no pesa. Hay unos 90 `setInterval`: en segundo plano, cero trabajo, y al volver se pone al día en menos de 2 s | Memoria tras una hora y 50 chats: 20 % más como mucho. CPU en reposo por debajo del 1 % en PC | A |
| VEL-12 | El servidor no hace esperar | El peor 5 % de cada ruta que usa el chat, con 200 personas a la vez en el laboratorio: menos de 200 ms | A |
| VEL-13 | **Contra Telegram Web y WhatsApp Web,** el mismo día, en el mismo ordenador y el mismo móvil. Las páginas públicas las mide el programa; con sesión iniciada, el operador, con una hoja de diez minutos | Una tabla con las tres y su fecha. Donde perdemos se dice, y es la siguiente tarea. Sin tabla no se escribe «más rápido» en ningún sitio | A |
| VEL-14 | **Que no vuelva lento.** Cada meta de 6.6 es un límite en la CI | Un retraso de 30 ms por letra puesto a propósito sale en rojo. Diez PR sin cambios no dan ninguno | A |
| VEL-15 | Lo que nota la gente de verdad, sin saber quién es: tres cubos (bien, regular, mal) por medida y día, sin cuenta, sin dirección y sin página exacta. Safari da estas medidas desde la 26.2 | Si choca con la Política, propuesta para el abogado (OD-8) y no se enciende | M |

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
| B4-03 | GIF: apagados de serie. Quien los enciende lee quién lo verá, y las imágenes pasan por nosotros | Cero peticiones a GIPHY desde el navegador | M |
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

## 5. Los quince ataques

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
| Y13 | Un nombre o un mensaje hecho para romper la pantalla, tapar un botón o parecer un aviso de la app | Se ve entero y dentro de su sitio, y nunca se confunde con la app (UI-13) |
| Y14 | Una prueba de ZKPassport repetida, de otra cuenta, de un documento de mentira o de 200 MB | Rechazada, y el hilo del verificador sigue vivo para el siguiente |
| Y15 | Un PR inocente que hace que el servidor cargue al arrancar algo que Node no puede | La CI lo para antes de fusionar (ZK-04) |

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

### 6.5 Las medidas de la pantalla

| Clase | Cómo se mide | Falla si |
|---|---|---|
| Mando tapado | Se pregunta al navegador qué hay en el centro del mando y a 4 px de cada borde | Contesta otro elemento |
| Zona del dedo | Se prueba un punto a 21 px del centro en las cuatro direcciones, no el tamaño pintado | No acierta, o acierta en el vecino |
| **Sitio útil** | Cuántos píxeles de la columna central son de la lista o de los mensajes | Menos del 35 % del alto visible, o menos de 120 px, con el teclado abierto |
| Salto | `layout-shift` sin que nadie haya tocado, con el elemento que lo provoca | Más de 0,02 |
| Pantalla en blanco | Un fotograma cada 50 ms al cambiar de pantalla | Más de 100 ms sin contenido |
| Espera sin salida | Cada «cargando», con la red cortada | A los 10 s no dice qué pasa ni qué hacer |
| Bajo la muesca o la barra | Márgenes de seguridad simulados (`Emulation.setSafeAreaInsetsOverride` en Chromium, si está) y los del simulador de iPhone | Un mando o un texto cae dentro |
| Esquina, imagen rota, texto cortado o encima de otro, marca antigua | `visual-audit.mjs` | Como hoy |
| Texto fuera, letra grande, contraste y foco | `text-fits`, `large-text`, `brand-audit`, `landmarks` | Como hoy |

Los límites del 35 % y los 120 px los propone este prompt. Si uno estorba a un buen diseño, cámbialo aquí y di por qué; no lo saltes en una pantalla.

#### 6.5.1 Dónde se mira

| | Tamaños y modos | Con qué |
|---|---|---|
| **iPhone y iPad** | 320×568 como suelo, 375×667, 390 a 402, 430 a 440, tumbado; Duo 382, 669, 951 y 385; iPad 744 a 1024 y con dos ventanas. En Safari y en la pantalla de inicio | **Simulador de iOS en los ejecutores `macos` de GitHub,** que este repositorio ya usa: Safari de verdad con su teclado. WebKit de Playwright, para lo rápido |
| **Android** | 360×800, 412×915, plegable de 673, tableta de 800; letra al 100, 130 y 200 %. Chrome, Samsung Internet y la app de Play | Emulador en GitHub, que también sirve para B5-01 |
| **PC** | 1024×768, 1366×768, 1440×900, 1920×1080 y 2560×1440; zoom del 80 al 400 %. Chrome, Edge, Firefox y Safari | Playwright, y Windows en GitHub para sus barras y sus letras |
| **En todos** | Español, inglés, alemán, ruso y chino; claro y oscuro; menos movimiento, más contraste y menos cristal | Por parejas |

Un simulador no es un teléfono: no enseña el brillo, el calor, el pulgar ni una batería vieja. Por eso existe UI-17.

**Lo que se sabe de Safari, con su fuente.** Vuelve a mirarlo antes de apoyarte en ello:

- No admite `interactive-widget`: [WebKit 259770](https://bugs.webkit.org/show_bug.cgi?id=259770) y [Can I use](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget).
- En iOS 26, `visualViewport.offsetTop` puede no volver a cero al cerrar el teclado: [foro de Apple](https://developer.apple.com/forums/thread/800125).
- Instalada en la pantalla de inicio, el alto visible puede salir más corto que la pantalla: [WebKit 313800](https://bugs.webkit.org/show_bug.cgi?id=313800).
- Mide LCP e INP desde la 26.2: [web.dev](https://web.dev/blog/lcp-and-inp-are-now-baseline-newly-available).

### 6.6 Las metas de velocidad

Propuestas por este prompt, no medidas. «Móvil» es Chromium con la CPU cuatro veces más lenta. Salvo que diga otra cosa, manda el peor 5 %. La última columna es la mitad, en PC y en móvil.

| Qué nota la persona | PC | Móvil | Hoy |
|---|---:|---:|---|
| Abrir la app ya usada, hasta ver sus chats | 0,5 s | 1 s | **1,0 · 1,6 a 1,9 s** |
| Abrir una conversación ya vista | 100 ms | 200 ms | **92 a 118 · 384 a 475 ms** |
| De la tecla a la letra | 32 ms | 50 ms | Mediana 16 y 24, con #1063 |
| De «Enviar» a ver su burbuja | 50 ms | 100 ms | 21 a 39 · 55 a 82 ms |
| Cualquier toque hasta que algo cambia (INP) | 100 ms | 200 ms | Sin medir |
| De la tecla a la pantalla de la otra persona, 4G | 1 s | 1,5 s | Motor propio, en PC: menos de 0,9 s (M-07) |
| El fotograma más largo al desplazarse | 50 ms | 50 ms | 18 a 25 · 50 a 60 ms, con pocos mensajes |
| Redibujados: 20 s quieto · recibir · enviar | 0 · 2 · 3 | 0 · 2 · 3 | 8 o 9 · 4 a 6 · 11 o 12 |
| Saltos de la página | 0,02 | 0,02 | 0 en el chat y en `/status`, en laboratorio |
| Memoria tras una hora y 50 chats | +20 % | +20 % | Sin medir |
| JavaScript inicial de `/chat` · de `/scan` | 131 · 131 KB | 131 · 131 KB | 131 · 130 KB |
| Del enlace al primer mensaje, persona nueva, 300 kbps | | 60 s | Un tramo: 48 s (M-06) |

**De dónde sale la velocidad de las otras.** Pintan de su propio disco y piden después; montan solo lo que se ve; trabajan en otros hilos; y agrupan lo que leen y lo que escriben de la pantalla. El código de Telegram Web A es público ([telegram-tt](https://github.com/Ajaxy/telegram-tt)): **se leen sus ideas y no se copia ni una línea.** Es GPL-3, y `scripts/license-gate.mjs` no la deja entrar.

**Lo que no se cambia por ir más rápido:** el cifrado, el bloqueo con PIN o huella, borrar de verdad lo borrado, y no enseñar en la lista lo que ya desapareció (#1001 y #1063 lo arreglaron).

### 6.7 El verificador de ZKPassport

- El arreglo de una línea ya está. El hilo aparte (ZK-06) es otro PR, sin prisa.
- **No se resuelve mandando las pruebas al verificador de ZKPassport.** `verifierMode: 'api'` ya es el segundo camino si el nuestro falla al comprobar; hacerlo el primero cambiaría quién ve la prueba, y eso lo decide el operador.
- **No se resuelve con `PERSONHOOD_REQUIRED=off`:** quita también la comprobación de los pagos.

---

## 7. Lo que solo decide el operador

| | Pregunta | Recomendación |
|---|---|---|
| D1 | ¿Se construye el plan B del Bloque 1 hasta el 15 de enero? | **Sí.** Si el motor se retrasa y no hay puente, el 1 de febrero nadie puede escribir |
| D2 | ¿Quitar en GitHub la excepción que deja fusionar sin esperar a las pruebas? | Sí, hoy. Settings › Rules › «Require status checks to pass» |
| D3 | ¿Guardar los secretos fuera de Railway esta semana? | Sí. Es lo que más puede doler y son 30 minutos, con la hoja de B7-03 |
| D4 | ¿Una máquina alquilada en otra empresa, para ensayar la mudanza? | Sí, un mes. Pide el precio antes de crear nada |
| D5 | ¿Quién es la segunda persona? | Alguien de confianza con la hoja de `continuidad.md` y sin claves de dinero |
| D6 | ¿Cambiar el SFU de Cloudflare por el propio en producción? | Cuando B2-04 a B2-06 estén en verde y una llamada de cuatro móviles reales haya ido bien |
| D7 | Ya no hace falta: el arreglo entró a tiempo | |
| D8 | ¿Se espera a las comprobaciones antes de fusionar? El 31, `main` dejó de compilar dos veces por no hacerlo (#1073 y #1089). Producción no lo notó porque Railway no publica lo que no se construye | **Sí, siempre.** Es la misma D2. Y un choque no se resuelve en la web de GitHub: lo limpia la sesión que abrió el PR |
| D9 | ¿Con qué dos teléfonos se rellena UI-17? | Los tuyos. Si puedes, además un Android barato: es donde se nota lo lento |
| D10 | ¿Se cuenta cómo de rápido le va a la gente, sin saber quién es (VEL-15)? | Sí, si el abogado no ve problema |
| D11 | En un ordenador, `/connect` se pinta al 67 % a propósito, y su letra más pequeña queda en 7,7 px. ¿Se queda así? | Subirla al 80 %: se ve casi igual y se lee. Es tu diseño, y por eso no se ha tocado |

---

## 8. Calendario

| Fecha | Puerta | Si no se cumple |
|---|---|---|
| 1-ene, mañana | Comprobada la entrada y una verificación real (ZK-03). Se vuelve a fusionar | Sin ZK-03 en verde no se fusiona nada más |
| 3-ene | Hoja de secretos entregada. #1097 en `main` y medido | |
| 7-ene | La tabla de 6.6 sin huecos, con la cuenta de 500 chats. Hoja de teléfonos entregada | |
| **10-ene** | Juicio del plan B (B1-05) | Se dice ese día que no lo hay |
| 15-ene | B5-04 y B7-01 en verde. UI-08 y VEL-02 en verde. El motor pasa su puerta, o entra el plan B | El paso se retrasa: sin alarma ni mudanza no se cambia de red |
| 19 a 26-ene | El paso. Esta cuenta vigila y no fusiona nada propio en esas horas. **UI-04 y 6.6 se repiten con el motor nuevo** | |
| 1-feb | Bloques 2, 4, 6, UI y VEL en verde | Se recorta lo que no sea crítico |
| Febrero | Bloques 3, 5, 8, 9 y 10 | |
| 1-mar | **El día sin nadie, en verde y obligatorio en la CI** | |

---

## 9. Lo que no se hace, y lo que no se escribe

**No se hace:** fusionar, desplegar, tocar secretos, crear servicios de pago ni mover el dominio. Tampoco tocar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas, `CUSDC_GATES` ni los topes. No se cambia un servicio por otro sin poder volver con una variable, no se cambian textos legales (OD-8) y no se salta ni se debilita una prueba. **No hay funciones nuevas hasta el 1 de febrero.**

**No se escribe,** ni en la app, ni en GitHub, ni en X: «no depende de nadie», «auditado», «imposible de hackear», «descentralizado» o «cuántico» a secas. Lo que sí se podrá decir, y solo con B0-04 en verde: «El chat, los archivos y las llamadas de Ledger Chat funcionan sin ningún servicio ajeno, en una red sin internet. Aquí está la prueba.»

Tampoco se escribe «perfecto», «sin fallos», «el más rápido» ni «como Telegram». Se podrá decir, con VEL-13 hecho: «Abre en X segundos en este móvil. Así se mide.»

---

## 10. La entrega

Cuando no queden filas C ni A pendientes:

1. `TABLERO_HORAS=1 node scripts/audit/tablero.mjs ver soberania-2`, con su salida a la vista.
2. La tabla de 2.1, otra vez: nivel del 31 de diciembre, nivel de hoy y la orden que lo demuestra.
3. Las tablas de 2.3 y 6.6, otra vez: antes, ahora y la orden. En la de pantallas, cuántas superficies hay en el censo y cuántas se han mirado en cada motor.
4. Una hoja de contactos con las veinte pantallas más usadas en iPhone, Android y PC, para que el operador la mire de un vistazo.
5. Un subagente sin contexto intenta tumbar tus tres afirmaciones más importantes. Otro usa la app una hora como persona nueva y dice qué le ha parecido mal o lento. Sus respuestas van enteras.
6. Lo que **no** está comprobado, primero lo que más daño haría.
7. Cuántas de tus predicciones acertaste, por grupo.
