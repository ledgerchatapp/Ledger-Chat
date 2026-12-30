# PROMPT · Ledger Chat para Android, de principio a fin

> 30-dic-2026 · escrito leyendo el código de `main` en `d770a29` y después de los arreglos de la rama `claude/android-avisos-y-app`.
> Sitio en el repo: `docs/plan/PROMPT_ANDROID_2026-12-30.md`.
> Mandan `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md`. Las llamadas siguen en sus prompts (`PROMPT_LLAMADAS_V2_2026-12-26.md` y `PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md`).

**Para arrancar, pega esto en Claude Code:**

```text
Lee docs/plan/PROMPT_ANDROID_2026-12-30.md entero y sigue la parte 5.
Trabaja en la primera fase sin cerrar. Una rama y un PR por fase, sin fusionar.
Primero reproduce el fallo, después arréglalo, y vuelve a probar con el mismo comando.
Lo que no hayas probado, escríbelo como «no verificado».
Si una fase espera una decisión del operador, prepárala y pasa a la siguiente.
Al terminar dime: qué fallaba, qué has arreglado y con qué prueba,
qué no has podido probar y qué necesitas de mí.
```

---

## 1. Misión

Eres el ingeniero de Android de Ledger Chat. Consigue que quien instale la app de Google Play no eche de menos la suya de siempre: que los mensajes lleguen y avisen, que abra rápido, que no gaste batería, que no se cierre y que cada botón haga lo que dice.

«Mejor que WhatsApp, Telegram, Signal o Discord» es una medida, no una frase. Se dice solo de lo que la parte 6 haya medido, en el mismo teléfono y con el mismo método. Donde perdamos, se escribe que perdemos.

## 2. Qué es la app, y qué límite tiene

`android/` es una Trusted Web Activity: Chrome abre `ledgerchat.org/chat` a pantalla completa. El código propio de Android es pequeño (la apertura y los mensajes de cerca). **Casi todo lo que una persona nota en la app está en la web**, así que la auditoría de la app es sobre todo la de `/chat` en Chrome para Android.

| Lo decide | Qué |
|---|---|
| Nosotros, en la web | Velocidad del chat, avisos, sin conexión, memoria de la página, accesibilidad, textos |
| Nosotros, en `android/` | Apertura, enlaces, compartir, permisos, icono, Bluetooth |
| Chrome | Arranque del motor, congelar la página en segundo plano, dibujar los avisos |
| Android | Ahorro de batería, permisos, sonido y prioridad de cada canal |

Lo que una TWA sola no puede hacer: sonar como una llamada de teléfono con la pantalla bloqueada, trabajar en segundo plano cuando Chrome congela la página, ni compartir la pantalla en Android. Para eso hace falta código nativo dentro de `android/` (parte 7).

## 3. Reglas

1. `android/app/` y los Gradle **se generan**. Cambia `android/twa-manifest.json` o `scripts/android/`, ejecuta `node scripts/android/generate.mjs` y pasa `npx vitest run test/unit/android`.
2. Cada paquete que se vaya a subir lleva un `appVersionCode` nuevo. Un número usado no se repite.
3. La edición de Google Play no lleva dinero ni palabras de dinero (`lib/edition/`). No lo rodees.
4. No se debilita ningún control: `CLAUDE.md` §5, geobloqueo, comprobación de presencia, `LaunchUrls`, exportaciones del manifiesto.
5. No se tocan claves, passkeys ni derivación de cuentas. Ninguna transacción.
6. Lo que el servidor aprende de las personas no crece sin decisión del operador, y si crece se cambian antes `docs/data-inventory`, la privacidad (OD-8, propuesta) y el formulario de Google.
7. No inventes cifras de otras apps ni de la nuestra. Sin medida: «no verificado».
8. Un permiso nuevo de Android se justifica, se añade a la lista de `.github/workflows/android.yml` y a los formularios de `docs/play/README.md`.

## 4. De dónde se parte (30-dic-2026)

**Arreglado en `claude/android-avisos-y-app`. No lo repitas: compruébalo en un teléfono.**

| Fallo | Causa | Prueba |
|---|---|---|
| Un mensaje de un chat que no estaba abierto no avisaba, y su línea no subía ni sumaba «no leído» en ese momento | `new Notification()` no existe para una página en Chrome de Android: lanzaba un error en mitad del bucle de mensajes | `test/unit/push/local-alert.test.ts`, y Chrome 159 con el constructor apagado, como en Android |
| Tocar un aviso no abría su chat | El service worker mandaba `NAVIGATE_CHAT` y nadie lo escuchaba | El mismo archivo |
| El icono del aviso era un cuadrado blanco | Se usaba el favicon, que tiene fondo. Android solo dibuja la silueta | El mismo archivo |
| El aviso a un teléfono dormido salía con prioridad normal | `sendToDevices` sin `urgency` | El mismo archivo |
| Al girar el teléfono en «Activar Cerca» quedaba una ventana invisible que se comía los toques | `NearActivity` no guardaba qué pregunta enseñaba | `NearActivityTest.java` |

**Abierto, por orden de daño:**

| | Qué | Dónde | Fase |
|---|---|---|---|
| A-01 | **Con la app cerrada o congelada no avisa nadie.** El aviso lo pide la propia página de quien recibe (`notifyIfHidden` → `/api/push/send`, solo a sus dispositivos). Ajustes dice «Los avisos llegan aunque Ledger Chat esté cerrado», y hoy solo pasa si la misma cuenta está abierta en otro dispositivo, en ese chat | `lib/push/`, `public/sw.js`, `lib/relay/client.ts`, `relay/src/push.mjs` | F1 |
| A-02 | Una llamada con la app cerrada no suena (N-10, L-19, decisión D-06) | `lib/calls/` | F1 |
| A-03 | Compartir desde Fotos a Ledger Chat no se puede: solo acepta texto | `android/twa-manifest.json`, `public/sw.js`, `lib/chat/share-target.ts` | F3 |
| A-04 | Nada se ha probado en un teléfono real | `docs/play/HOJA_PARA_EL_TELEFONO.md` | F2 |
| A-05 | Lo firmado en GitHub es la 1.0 del 25-dic. Las siguientes no han pasado por el flujo que firma | `.github/workflows/android.yml` | F0 |
| A-06 | El worker manda `FLUSH_OUTBOX` y nadie lo escucha. Los pendientes salen por otro camino; comprueba cuál y si basta | `public/sw.js`, `lib/wallet/NotificationEngine.ts` | F5 |
| A-07 | Abril de 2027: volver a entrar solo al cambiar de teléfono | `docs/play/README.md` §7 | F8 |

## 5. Fases

Cada fase se cierra con su prueba, no con una lectura. Las que piden un teléfono las prepara Claude y las hace el operador.

### F0 · Saber qué hay publicado

1. `gh run list --workflow android.yml`: último paquete firmado, su commit y su versión. Compáralo con `android/twa-manifest.json` y con lo que diga Play Console (lo mira el operador).
2. `https://ledgerchat.org/.well-known/assetlinks.json` nombra la app con la huella de **Google Play**, no solo con la de subida.
3. `/api/health` de producción sirve el commit de `main`.

**Cierre:** una tabla con versión en `main`, versión firmada, versión en cada canal de Google Play y commit de la web.

### F1 · Que avise con la app cerrada (A-01 y A-02) — **decisión del operador**

Es lo que más separa a la app de WhatsApp o Signal. La mitad está hecha: el relé da fichas opacas y manda avisos vacíos (`relay/src/push.mjs`), el cliente sabe registrarse y despertar (`lib/relay/client.ts`), y el worker ya enseña un aviso vacío.

**Camino recomendado, sin que el servidor sepa quién escribe a quién:**

1. El teléfono registra su suscripción en el relé y recibe una ficha por contacto, no una para todos: así se puede retirar la de uno solo.
2. La ficha viaja dentro del chat cifrado, como mensaje de control que las versiones viejas ignoran.
3. Quien envía llama a `wake` con la ficha después de publicar el mensaje. El relé ve una ficha y una hora.
4. El worker enseña «Mensaje nuevo» en el idioma de la persona, con sus reglas: No molestar, chat silenciado y avisos apagados se guardan en el dispositivo, donde el worker pueda leerlos.
5. Si la página está viva, avisa ella y el worker no repite.

**Resuélvelo antes de escribir código:**

- Un navegador tiene **una** suscripción por registro y una clave VAPID. La app y el relé usan claves distintas: decide cuál se queda y cómo se pasa sin perder avisos.
- Chrome retira el permiso a quien recibe avisos y no enseña nada. Todo aviso se ve, también el de un chat silenciado: decide cómo no mandarlo.
- Qué aprende el relé por la IP de quien despierta, y si quien envía puede pasar por OHTTP o por el propio servidor sin decir a quién.
- Abuso: un contacto que despierta cada dos segundos. Retira su ficha al bloquearlo.
- Llamadas: el mismo camino, con TTL de 30 s y otro texto (D-06). Sonar de verdad con la pantalla bloqueada es la parte 7.

**Mientras no esté:** el texto de Ajustes promete algo que no pasa. O se construye, o se cambia la frase en los cinco idiomas.

**Cierre:** dos teléfonos, app cerrada desde Recientes, pantalla bloqueada: 20 mensajes con 1 a 30 minutos entre ellos. Llegan los 20 avisos, p95 en 10 s o menos, ninguno doble, y el servidor no ha guardado quién escribió. Repite con ahorro de batería y en un Xiaomi o un Samsung, que cierran apps por su cuenta.

### F2 · Un teléfono de verdad (A-04)

Con el teléfono por USB:

```bash
adb shell pm verify-app-links --re-verify org.ledgerchat.app && sleep 5
adb shell pm get-app-links org.ledgerchat.app            # ledgerchat.org: verified
adb shell am start -W -a android.intent.action.VIEW -d "https://ledgerchat.org/join/prueba" org.ledgerchat.app
adb shell am start -W -a android.intent.action.VIEW -d "https://example.com" org.ledgerchat.app/.LauncherActivity   # abre el chat, nunca example.com
adb shell dumpsys notification --noredact | grep -A20 "org.ledgerchat.app"
adb logcat -b crash -d | grep -i ledgerchat              # vacío
```

Después, `docs/play/HOJA_PARA_EL_TELEFONO.md` entera. Repite las casillas con: letra al 200 %, modo oscuro, girado, pantalla partida, tableta, TalkBack, sin conexión, 3G lento, almacenamiento casi lleno, y Chrome, Samsung Internet, Firefox y Brave como navegador por defecto.

**Cierre:** la hoja rellena con modelo, versión de Android y de Chrome. Cada fallo, con su reproducción.

### F3 · Compartir fotos, vídeos y archivos (A-03)

1. `shareTarget.params.files` en `twa-manifest.json` y en `app/manifest.ts` y `public/manifest.json`. El generador añade `SEND` y `SEND_MULTIPLE` con sus tipos.
2. `receiveShare` guarda los archivos en el dispositivo, con tope de número y de tamaño, y los borra a los 30 minutos o al usarlos.
3. Se añaden al mensaje por el mismo camino que un archivo elegido a mano: mismos límites, mismo cifrado, mismo borrado de metadatos.
4. Sin worker activo, los archivos **no** pueden acabar en nuestro servidor: compruébalo con la red a la vista.

**Cierre:** una foto, diez fotos, un vídeo de 200 MB y un PDF, desde Fotos y desde Archivos, con la app abierta y cerrada.

### F4 · El código nativo, archivo a archivo

Lee entero `scripts/android/java/` (unas 2.300 líneas, pruebas incluidas) y escribe por archivo: qué entradas acepta de fuera, qué pasa si se gira, si muere el proceso, si se quita un permiso, si se apaga el Bluetooth y si dos hilos llegan a la vez. Mira con lupa:

- `LauncherActivity` y `LaunchUrls`: direcciones raras, `..`, puertos, mayúsculas, codificación doble, `intent://`.
- `NearActivity`: exportada y navegable. Lo único que puede hacer un extraño es enseñar la pregunta.
- `NearService`: arranque desde atrás en Android 12 a 16, reinicio tras quedarse sin memoria, notificación siempre visible, botón de apagar.
- `Page`: solo escucha al origen propio. Un mensaje sin origen se tira.
- `Radio`: gasto de batería con 0, 1 y 7 teléfonos cerca, y direcciones que cambian.

Añade pruebas con Robolectric donde Android decide (`NearActivityTest` es el ejemplo). `lintRelease` sin errores, y cada aviso leído.

**Cierre:** la tabla por archivo, y una prueba por cada fallo encontrado.

### F5 · La web dentro de Android

Reproduce con Chrome en modo Android de verdad, no solo una ventana estrecha: `--disable-blink-features=NotificationConstructor`, `pointer: coarse`, 4× CPU, 360 × 780. Busca lo que Android no tiene o hace distinto:

- `git grep` de cada API y su plan B: `Notification`, `SharedWorker`, `getDisplayMedia`, `setSinkId`, `showSaveFilePicker`, `documentPictureInPicture`, `clipboard.read`, `wakeLock`, `vibrate`.
- **Errores que cortan un bucle.** El de los avisos vivía dentro del bucle de mensajes. Busca más: cualquier cosa del sistema (aviso, sonido, vibración, portapapeles) dentro de los `for await` de `components/terminal/LedgerChatV2.tsx`, sin su propio `try`.
- **Mensajes que nadie escucha.** Cada `postMessage` de `public/sw.js` tiene quien lo oiga, y al revés (A-06).
- Volver de segundo plano: 1 minuto, 10 minutos, 8 horas. Los mensajes de en medio aparecen una vez, en orden y en menos de 3 s.
- Atrás cierra lo de encima y nunca saca de la app con algo abierto (`hooks/useMobileBackStack.ts`).
- Teclado: se ve lo que escribes y el botón de enviar, con Gboard y con SwiftKey, y al girar.
- Edición sin dinero: recorre todas las pantallas y busca palabras de dinero en los cinco idiomas.

**Cierre:** cada hallazgo con reproducción, arreglo y prueba que falla sin él.

### F6 · Velocidad y memoria

Método de `perf/README.md`: hipótesis antes, n ≥ 15 por brazo, `scripts/perf/stats.mjs`. Se mide en un teléfono de gama baja (3 o 4 GB de RAM), no en un ordenador.

| Qué | Tope propuesto (fijarlo tras la primera medida) | Cómo |
|---|---|---|
| Abrir la app en frío hasta ver la lista de chats | 2,5 s | vídeo a 60 fps, 15 veces |
| Volver a la app en caliente | 0,7 s | `adb shell am start -W` y vídeo |
| Tocar un chat y verlo pintado | 150 ms | Event Timing, p95 |
| Teclear en un chat de 5.000 mensajes | INP 100 ms, p95 | `scripts/perf/baseline.mjs` |
| Deslizar 500 chats | menos de 1 % de fotogramas perdidos | traza de Chrome |
| Memoria tras 30 minutos | sin crecer más de un 10 % | tres instantáneas |
| JavaScript inicial de `/chat` | no pasar de `perf/budgets.json` (130.774 bytes en Brotli) | `scripts/perf/bundle-budget.mjs --check` |

El sospechoso principal es `LedgerChatV2.tsx`: 13.780 líneas en un componente. Mide con `countRender()` qué se redibuja al teclear y al llegar un mensaje, y saca fuera lo que no haga falta, un trozo por PR.

**Cierre:** la tabla con antes y después, en el mismo teléfono.

### F7 · Batería y datos

`adb shell dumpsys batterystats --reset`, una noche con la app cerrada, y otra con Cerca encendido. Una hora de chat y 30 minutos de llamada. Datos con `dumpsys netstats`. Sin conexión, la app no reintenta sin parar.

**Cierre:** porcentaje por hora en cada caso, al lado de las otras apps en el mismo teléfono.

### F8 · Google Play

1. Abre otra vez cada enlace de `docs/play/README.md` §9: cambian. Anota la fecha.
2. Android vitals: cierres percibidos por debajo del 1,09 % y bloqueos (ANR) por debajo del 0,47 %, y 8 % en cada modelo de teléfono.
3. 15-2-2027, código y memoria: el requisito de código es para apps con más de 10 MB de DEX, y el paquete nuestro, con todo, no llega a 2 MB. El de memoria se mira en Play Console.
4. Abril de 2027, volver a entrar solo (A-07): pregunta a Google si toca a una app que abre una web. No se guarda ninguna clave en la copia de Google sin un diseño aprobado.
5. Los formularios dicen lo que hace el código **de la versión que se sube**. Cerca pide vídeo y declaración propia.
6. La ficha no promete nada que `lib/landing/claims.ts` no permita.

**Cierre:** cada formulario con su respuesta y el archivo que la demuestra.

### F9 · Publicar

1. Todo lo anterior fusionado y en verde. `appVersionCode` nuevo.
2. El operador lanza **Android app** desde `main` y aprueba `google-play`. Claude no toca claves ni contraseñas.
3. Prueba interna, hoja del teléfono, prueba cerrada, producción por países.
4. Vitals cada día durante la primera semana. Plan de vuelta atrás: la web se revierte sola; el paquete, con otro de número mayor.

## 6. La comparación

En **un mismo teléfono**, el mismo día, con la misma red, 15 repeticiones, mediana y peor caso. Rellena solo lo medido.

| Prueba | Ledger Chat | WhatsApp | Signal | Telegram | Discord |
|---|---|---|---|---|---|
| Tamaño instalado, con una semana de uso | | | | | |
| Abrir en frío hasta ver los chats | | | | | |
| De enviar a llegar, los dos con la app abierta | | | | | |
| De enviar a sonar el aviso, app cerrada | | | | | |
| Avisos perdidos de 50, app cerrada | | | | | |
| Foto de 5 MB, de enviar a verse | | | | | |
| Batería por hora, cerrada | | | | | |
| Llamada de 10 minutos con un 5 % de pérdida: cortes | | | | | |
| Datos que pide para crear la cuenta | | | | | |
| Funciona sin internet, cerca | | | | | |

Cuenta también el tamaño y la memoria de Chrome cuando sea lo que mueve la app, y dilo.

Ganaremos antes en las dos últimas filas, que son decisiones nuestras. En arranque y avisos con la app cerrada las otras juegan con ventaja por ser nativas: ahí el objetivo es que una persona no note la diferencia.

## 7. Cuándo hace falta código nativo — **decisión del operador**

Si F1 cierra bien y las llamadas siguen sin sonar como un teléfono, la salida es un trozo nativo dentro de la misma app, sin rehacerla: un servicio de mensajería de Firebase que recibe el aviso vacío y enseña la llamada con `CallStyle` a pantalla completa. Antes de decidir, escribe en una página: qué ve Google, qué permisos nuevos pide y qué formularios, qué pasa en teléfonos sin servicios de Google, cuánto cuesta mantenerlo y qué dice la ficha de privacidad.

No propongas rehacer la app entera en nativo sin los números de la parte 6 delante.

## 8. El informe de cada fase

Un `docs/audit/VERIFICATION_<fecha>_ANDROID_F<n>.md` con: qué se probó y el comando, resultado, fallos con su causa, qué cambió, qué quedó peor, y **sin verificar**. Actualiza la tabla de la parte 4 en el mismo PR.
